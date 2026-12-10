/*
 * SPDX-FileCopyrightText: 2025 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { MoveNoteSpaceInterface, PermissionLevel } from '@hedgedoc/commons';
import {
  FieldNameAlias,
  FieldNameNote,
  FieldNameNoteGroupPermission,
  FieldNameNoteUserPermission,
  FieldNameRevision,
  FieldNameVisitedNote,
  Note,
  NoteSpaceType,
  TeamRole,
  TableAlias,
  TableNote,
  TableNoteGroupPermission,
  TableNoteUserPermission,
  TableVisitedNote,
} from '@hedgedoc/database';
import { SpecialGroup } from '@hedgedoc/database';
import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';

import { AliasService } from '../alias/alias.service';
import noteConfiguration, { NoteConfig } from '../config/note.config';
import { NoteMetadataDto } from '../dtos/note-metadata.dto';
import { NoteDto } from '../dtos/note.dto';
import {
  ForbiddenIdError,
  GenericDBError,
  MaximumDocumentLengthExceededError,
  NotInDBError,
  PermissionError,
} from '../errors/errors';
import { NoteEvent, NoteEventMap } from '../events';
import { GroupsService } from '../groups/groups.service';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import { PermissionService } from '../permissions/permission.service';
import { RealtimeNoteStore } from '../realtime/realtime-note/realtime-note-store';
import { RevisionsService } from '../revisions/revisions.service';
import { TeamsService } from '../teams/teams.service';
import {
  dateTimeToDB,
  dateTimeToISOString,
  dbToDateTime,
  getCurrentDateTime,
} from '../utils/datetime';

@Injectable()
export class NoteService {
  constructor(
    @InjectConnection()
    private readonly knex: Knex,

    private readonly logger: ConsoleLoggerService,
    @Inject(GroupsService) private groupsService: GroupsService,
    private revisionsService: RevisionsService,
    @Inject(noteConfiguration.KEY)
    private noteConfig: NoteConfig,
    @Inject(AliasService)
    private aliasService: AliasService,
    @Inject(forwardRef(() => PermissionService))
    private permissionService: PermissionService,
    private teamsService: TeamsService,
    private realtimeNoteStore: RealtimeNoteStore,
    private eventEmitter: EventEmitter2<NoteEventMap>,
  ) {
    this.logger.setContext(NoteService.name);
  }

  /**
   * Get all notes owned by a user
   *
   * @param userId The id of the user who owns the notes
   * @returns Array of notes owned by the user
   */
  async getUserNoteIds(userId: number): Promise<number[]> {
    const result = await this.knex(TableNote)
      .select(FieldNameNote.id)
      .where(FieldNameNote.ownerId, userId);
    return result.map((row) => row[FieldNameNote.id]);
  }

  /**
   * Creates a new note
   *
   * @param noteContent The content of the new note, in most cases an empty string
   * @param givenAlias An optional alias the note should have
   * @param ownerUserId The owner of the note
   * @returns The id of the newly created note
   * @throws AlreadyInDBError if a note with the requested id or aliases already exists
   * @throws ForbiddenIdError if the requested id or aliases is forbidden
   * @throws MaximumDocumentLengthExceededError if the noteContent is longer than the maxDocumentLength
   * @throws GenericDBError if the database returned a non-expected value
   */
  async createNote(noteContent: string, ownerUserId: number, givenAlias?: string): Promise<number> {
    // Ensures that a new note doesn't violate application constraints
    if (noteContent.length > this.noteConfig.maxLength) {
      throw new MaximumDocumentLengthExceededError();
    }
    return await this.knex.transaction(async (transaction) => {
      // Create note itself in the database
      const createdAt = dateTimeToDB(getCurrentDateTime());
      const createdNotes: Pick<Note, FieldNameNote.id>[] | number[] = await transaction(
        TableNote,
      ).insert(
        {
          [FieldNameNote.ownerId]: ownerUserId,
          [FieldNameNote.version]: 2,
          [FieldNameNote.createdAt]: createdAt,
          [FieldNameNote.publiclyVisible]: this.noteConfig.permissions.default.publiclyVisible,
        },
        [FieldNameNote.id],
      );

      if (createdNotes.length !== 1) {
        throw new GenericDBError(
          'The note could not be created in the database',
          this.logger.getContext(),
          'createNote',
        );
      }

      const noteId =
        typeof createdNotes[0] === 'number' ? createdNotes[0] : createdNotes[0][FieldNameNote.id];

      this.logger.debug(`Creating new note '${noteId}' for '${ownerUserId}' at '${createdAt}'`);

      if (givenAlias !== undefined) {
        await this.aliasService.ensureAliasIsAvailable(givenAlias, transaction);
      }
      const newAlias =
        givenAlias === undefined ? this.aliasService.generateRandomAlias() : givenAlias;
      await this.aliasService.addAlias(noteId, newAlias, transaction);

      await this.revisionsService.createRevision(noteId, noteContent, true, transaction);

      await this.applyDefaultPersonalPermissions(noteId, transaction);

      return noteId;
    });
  }

  /**
   * Moves a note between the caller's personal space and a team space.
   *
   * The controller's FULL permission check ensures the caller owns a personal note or is a team
   * administrator of the source team. Moving into a team additionally requires editor or admin
   * role in the destination team. All document-level ACLs are removed so the destination space
   * rules become the single source of authorization.
   */
  async moveNoteSpace(
    userId: number,
    noteId: number,
    moveRequest: MoveNoteSpaceInterface,
  ): Promise<NoteMetadataDto> {
    await this.knex.transaction(async (transaction) => {
      const note = await transaction(TableNote)
        .select(FieldNameNote.ownerId, FieldNameNote.spaceType, FieldNameNote.teamId)
        .where(FieldNameNote.id, noteId)
        .first<
          | Pick<Note, FieldNameNote.ownerId | FieldNameNote.spaceType | FieldNameNote.teamId>
          | undefined
        >();
      if (note === undefined) {
        throw new NotInDBError(
          `There is no note with id ${noteId}`,
          this.logger.getContext(),
          'moveNoteSpace',
        );
      }

      const currentSpace = note[FieldNameNote.spaceType] ?? NoteSpaceType.PERSONAL;

      if (moveRequest.space === NoteSpaceType.TEAM) {
        const targetTeamId = moveRequest.teamId;
        const targetRole = await this.teamsService.getMembershipRole(
          userId,
          targetTeamId,
          transaction,
        );
        if (targetRole === null || targetRole === TeamRole.VIEWER) {
          throw new PermissionError(
            'You need editor or administrator role in the target team to move a document into it.',
            this.logger.getContext(),
            'moveNoteSpace',
          );
        }

        if (currentSpace === NoteSpaceType.TEAM && note[FieldNameNote.teamId] === targetTeamId) {
          return;
        }

        await transaction(TableNote)
          .where(FieldNameNote.id, noteId)
          .update({
            [FieldNameNote.spaceType]: NoteSpaceType.TEAM,
            [FieldNameNote.teamId]: targetTeamId,
            [FieldNameNote.publiclyVisible]: false,
          });
        await this.clearNoteAcls(noteId, transaction);
        return;
      }

      if (currentSpace === NoteSpaceType.PERSONAL) {
        return;
      }

      await transaction(TableNote)
        .where(FieldNameNote.id, noteId)
        .update({
          [FieldNameNote.spaceType]: NoteSpaceType.PERSONAL,
          [FieldNameNote.teamId]: null,
          [FieldNameNote.ownerId]: userId,
          [FieldNameNote.publiclyVisible]: this.noteConfig.permissions.default.publiclyVisible,
        });
      await this.clearNoteAcls(noteId, transaction);
      await this.applyDefaultPersonalPermissions(noteId, transaction);
    });

    this.eventEmitter.emit(NoteEvent.PERMISSION_CHANGE, noteId);
    return await this.toNoteMetadataDto(noteId);
  }

  private async clearNoteAcls(noteId: number, transaction: Knex): Promise<void> {
    await transaction(TableNoteUserPermission)
      .where(FieldNameNoteUserPermission.noteId, noteId)
      .delete();
    await transaction(TableNoteGroupPermission)
      .where(FieldNameNoteGroupPermission.noteId, noteId)
      .delete();
  }

  private async applyDefaultPersonalPermissions(noteId: number, transaction: Knex): Promise<void> {
    const everyoneDefaultAccessLevel = this.noteConfig.permissions.default.everyone;
    const loggedInUsersDefaultAccessLevel = this.noteConfig.permissions.default.loggedIn;

    if (everyoneDefaultAccessLevel !== PermissionLevel.DENY) {
      const everyoneAccessGroupId = await this.groupsService.getGroupIdByName(
        SpecialGroup.EVERYONE,
        transaction,
      );
      await this.permissionService.setGroupPermission(
        noteId,
        everyoneAccessGroupId,
        everyoneDefaultAccessLevel === PermissionLevel.WRITE,
        transaction,
      );
    }

    if (loggedInUsersDefaultAccessLevel !== PermissionLevel.DENY) {
      const loggedInUsersAccessGroupId = await this.groupsService.getGroupIdByName(
        SpecialGroup.LOGGED_IN,
        transaction,
      );
      await this.permissionService.setGroupPermission(
        noteId,
        loggedInUsersAccessGroupId,
        loggedInUsersDefaultAccessLevel === PermissionLevel.WRITE,
        transaction,
      );
    }
  }

  /**
   * Gets the current content of the note
   *
   * @param noteId the note to use
   * @param transaction The optional database transaction to use
   * @returns the content of the note
   * @throws NotInDBError the note is not found in the database
   */
  async getNoteContent(noteId: number, transaction?: Knex): Promise<string> {
    const realtimeContent = this.realtimeNoteStore
      .find(noteId)
      ?.getRealtimeDoc()
      .getCurrentContent();
    if (realtimeContent) {
      this.logger.debug(`Found realtime note for note '${noteId}'`);
      return realtimeContent;
    }

    const latestRevision = await this.revisionsService.getLatestRevision(noteId, transaction);
    return latestRevision.content;
  }

  /**
   * Gets a note's id by their aliases
   *
   * @param alias the alias
   * @param transaction The optional database transaction to use
   * @returns the note id
   * @throws NotInDBError if there is no note with this alias
   * @throws ForbiddenIdError if the requested note with the alias is forbidden
   */
  async getNoteIdByAlias(alias: string, transaction?: Knex): Promise<number> {
    const dbActor = transaction ?? this.knex;
    const isForbidden = this.aliasService.isAliasForbidden(alias);
    if (isForbidden) {
      throw new ForbiddenIdError(`The alias '${alias}' is forbidden by the administrator.`);
    }

    const note = await dbActor(TableAlias)
      .select<Pick<Note, FieldNameNote.id>>(`${TableNote}.${FieldNameNote.id}`)
      // @ts-ignore
      .whereEqualLowercase(FieldNameAlias.alias, alias)
      .join(TableNote, `${TableNote}.${FieldNameNote.id}`, `${TableAlias}.${FieldNameAlias.noteId}`)
      .first();

    if (note === undefined) {
      const message = `Could not find note '${alias}'`;
      this.logger.debug(message, 'getNoteIdByAlias');
      throw new NotInDBError(message);
    }
    this.logger.debug(`Found note '${alias}'`, 'getNoteIdByAlias');
    return note[FieldNameNote.id];
  }

  /**
   * Deletes a note
   *
   * @param noteId Id of the note to delete
   * @throws NotInDBError if there is no note with this id
   */
  async deleteNote(noteId: Note[FieldNameNote.id]): Promise<void> {
    this.eventEmitter.emit(NoteEvent.DELETION, noteId);
    const numberOfDeletedNotes = await this.knex(TableNote)
      .where(FieldNameNote.id, noteId)
      .delete();
    if (numberOfDeletedNotes === 0) {
      throw new NotInDBError(`There is no note with the given id to delete.`);
    }
  }

  /**
   * Updates the content of a note
   * The realtime connection is closed in beforehand to ensure that realtime editing does not interfere with the update
   *
   * @param noteId the note id
   * @param noteContent the new content
   * @throws NotInDBError if there is no note with this id or aliases
   */
  async updateNote(noteId: number, noteContent: string): Promise<void> {
    this.logger.debug(`Updating note content for note '${noteId}': ${noteContent}`, 'updateNote');
    this.eventEmitter.emit(NoteEvent.CLOSE_REALTIME, noteId);
    await this.revisionsService.createRevision(noteId, noteContent);
  }

  /**
   * Builds a NoteMetadataDto for a note
   * This method is a wrapper around the innerToNoteMetadataDto method to ensure a single transaction is used
   *
   * @param noteId The id of the note to get the metadata for
   * @param transaction The optional database transaction to use
   * @returns The built NoteMetadataDto
   */
  async toNoteMetadataDto(noteId: number, transaction?: Knex): Promise<NoteMetadataDto> {
    if (transaction === undefined) {
      return await this.knex.transaction(async (newTransaction) => {
        return await this.innerToNoteMetadataDto(noteId, newTransaction);
      });
    }
    return await this.innerToNoteMetadataDto(noteId, transaction);
  }

  /**
   * Builds a NoteMetadataDto for a note
   *
   * @param noteId The id of the note to get the metadata for
   * @param transaction The database transaction to use
   * @returns The built NoteMetadataDto
   * @throws NotInDBError if the note does not exist or has no primary alias
   */
  private async innerToNoteMetadataDto(
    noteId: number,
    transaction: Knex,
  ): Promise<NoteMetadataDto> {
    const aliases = await this.aliasService.getAllAliases(noteId, transaction);
    const noteAliases = this.aliasService.toNoteAliasesDto(aliases);
    const note = await transaction(TableNote)
      .select(
        FieldNameNote.createdAt,
        FieldNameNote.version,
        FieldNameNote.spaceType,
        FieldNameNote.teamId,
      )
      .where(FieldNameNote.id, noteId)
      .first();
    if (note === undefined) {
      throw new NotInDBError(
        `The note '${noteAliases.primaryAlias}' does not exist.`,
        this.logger.getContext(),
        'toNoteMetadataDto',
      );
    }
    const createdAtString = note[FieldNameNote.createdAt];
    const version = note[FieldNameNote.version];
    const createdAt = dateTimeToISOString(dbToDateTime(createdAtString));

    const latestRevision = await this.revisionsService.getLatestRevision(noteId, transaction);
    const tags = await this.revisionsService.getTagsByRevisionUuid(
      latestRevision[FieldNameRevision.uuid],
      transaction,
    );
    const permissions = await this.permissionService.getPermissionsDtoForNote(noteId, transaction);

    const updateUsers = await this.revisionsService.getRevisionUserInfo(
      latestRevision[FieldNameRevision.uuid],
      transaction,
    );
    this.logger.debug(`Retrieved ${updateUsers.users.length} users`, 'innerToNoteMetadataDto');
    updateUsers.users.sort(
      (a, b) => dbToDateTime(a.createdAt).toMillis() - dbToDateTime(b.createdAt).toMillis(),
    );

    const updatedAt = dateTimeToISOString(
      dbToDateTime(latestRevision[FieldNameRevision.createdAt]),
    );

    let lastUpdatedBy;
    let editedBy;
    if (updateUsers.users.length > 0) {
      const lastEdit = updateUsers.users[0];
      lastUpdatedBy = lastEdit.username;
      editedBy = updateUsers.users.map((user) => user.username);
    } else {
      lastUpdatedBy = permissions.owner;
      editedBy = permissions.owner ? [permissions.owner] : [];
    }

    this.logger.debug(`updatedAt ${updatedAt}`, 'innerToNoteMetadataDto');

    return NoteMetadataDto.create({
      // We're expanding a DTO here which is technically a class - in this case this is fine.
      // oxlint-disable-next-line typescript/no-misused-spread
      ...noteAliases,
      space: note[FieldNameNote.spaceType] ?? NoteSpaceType.PERSONAL,
      teamId: note[FieldNameNote.teamId] ?? null,
      title: latestRevision.title,
      description: latestRevision.description,
      tags,
      createdAt,
      editedBy,
      permissions,
      version,
      updatedAt,
      lastUpdatedBy,
    });
  }

  /**
   * Gets the note data for the note DTO
   *
   * @param noteId The id of the note to transform
   * @returns The built NoteDto
   */
  async toNoteDto(noteId: number): Promise<NoteDto> {
    return await this.knex.transaction(async (transaction) => {
      return NoteDto.create({
        content: await this.getNoteContent(noteId, transaction),
        metadata: await this.toNoteMetadataDto(noteId, transaction),
        editedByAtPosition: [],
      });
    });
  }

  /**
   * Marks a note as visited by a user
   *
   * @param noteId The id of the visited note
   * @param userId The id of the visiting user
   */
  async markNoteAsVisited(noteId: number, userId: number): Promise<void> {
    const now = dateTimeToDB(getCurrentDateTime());
    await this.knex(TableVisitedNote)
      .insert({
        [FieldNameVisitedNote.noteId]: noteId,
        [FieldNameVisitedNote.userId]: userId,
        [FieldNameVisitedNote.visitedAt]: now,
      })
      .onConflict([FieldNameVisitedNote.noteId, FieldNameVisitedNote.userId])
      .merge();
  }
}
