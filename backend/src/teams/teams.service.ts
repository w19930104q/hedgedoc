/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameGroup,
  FieldNameGroupUser,
  FieldNameNote,
  FieldNameTeam,
  FieldNameUser,
  GroupUser,
  TeamRole,
  TableGroup,
  TableGroupUser,
  TableNote,
  TableTeam,
  TableUser,
} from '@hedgedoc/database';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';

import {
  AddTeamMemberInterface,
  CreateTeamInterface,
  TeamDetailInterface,
  TeamMemberInterface,
  TeamSummaryInterface,
  UpdateTeamMemberRoleInterface,
} from '@hedgedoc/commons';
import { TeamDetailDto, TeamSummaryDto } from '../dtos/team.dto';
import {
  AlreadyInDBError,
  NotInDBError,
  PermissionError,
  PermissionsUpdateInconsistentError,
} from '../errors/errors';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import { UsersService } from '../users/users.service';
import {
  dateTimeToDB,
  dateTimeToISOString,
  dbToDateTime,
  getCurrentDateTime,
} from '../utils/datetime';
import { TeamEvent, TeamMembershipChangePayload } from './teams.events';

interface TeamRow {
  [FieldNameTeam.id]: number;
  [FieldNameTeam.groupId]: number;
  [FieldNameGroup.name]: string;
  [FieldNameGroup.displayName]: string;
  [FieldNameTeam.createdAt]: string;
}

interface TeamSummaryRowWithRole extends TeamRow {
  [FieldNameGroupUser.role]: TeamRole | string;
}

interface TeamMemberRow {
  userId: number;
  username: string | null;
  displayName: string;
  role: TeamRole;
}

@Injectable()
export class TeamsService {
  constructor(
    private readonly logger: ConsoleLoggerService,

    @InjectConnection()
    private readonly knex: Knex,

    private readonly usersService: UsersService,

    private readonly eventEmitter: EventEmitter2,
  ) {
    this.logger.setContext(TeamsService.name);
  }

  /**
   * Creates a team and makes the creating user its first administrator.
   */
  async createTeam(userId: number, dto: CreateTeamInterface): Promise<TeamDetailInterface> {
    const createdAt = dateTimeToDB(getCurrentDateTime());
    const teamId = await this.knex.transaction(async (transaction) => {
      const existingGroup = await transaction(TableGroup)
        .select(FieldNameGroup.id)
        .where(FieldNameGroup.name, dto.name)
        .first();
      if (existingGroup !== undefined) {
        throw new AlreadyInDBError(`A team with the name '${dto.name}' already exists.`);
      }

      const insertedGroups = await transaction(TableGroup).insert(
        {
          [FieldNameGroup.name]: dto.name,
          [FieldNameGroup.displayName]: dto.displayName,
          [FieldNameGroup.isSpecial]: false,
        },
        [FieldNameGroup.id],
      );
      const groupId = this.extractInsertedId(insertedGroups, FieldNameGroup.id);

      const insertedTeams = await transaction(TableTeam).insert(
        {
          [FieldNameTeam.groupId]: groupId,
          [FieldNameTeam.createdBy]: userId,
          [FieldNameTeam.createdAt]: createdAt,
        },
        [FieldNameTeam.id],
      );
      const newTeamId = this.extractInsertedId(insertedTeams, FieldNameTeam.id);

      await transaction(TableGroupUser).insert({
        [FieldNameGroupUser.groupId]: groupId,
        [FieldNameGroupUser.userId]: userId,
        [FieldNameGroupUser.role]: TeamRole.ADMIN,
      } satisfies Partial<GroupUser>);

      return newTeamId;
    });

    this.logger.debug(`Created team ${teamId} by user ${userId}`, 'createTeam');
    return await this.getTeamDetail(teamId, userId);
  }

  /**
   * Lists all teams the given user is a member of.
   */
  async listTeamsForUser(userId: number): Promise<TeamSummaryInterface[]> {
    const rows = (await this.knex(TableTeam)
      .select([
        ...this.getTeamBaseSelect(),
        `${TableGroupUser}.${FieldNameGroupUser.role} as ${FieldNameGroupUser.role}`,
      ])
      .join(
        TableGroup,
        `${TableGroup}.${FieldNameGroup.id}`,
        `${TableTeam}.${FieldNameTeam.groupId}`,
      )
      .join(
        TableGroupUser,
        `${TableGroupUser}.${FieldNameGroupUser.groupId}`,
        `${TableTeam}.${FieldNameTeam.groupId}`,
      )
      .where(`${TableGroupUser}.${FieldNameGroupUser.userId}`, userId)
      .orderBy(
        `${TableGroup}.${FieldNameGroup.displayName}`,
        'asc',
      )) as unknown as TeamSummaryRowWithRole[];

    const groupIds = rows.map((row) => Number(row[FieldNameTeam.groupId]));
    const memberCounts =
      groupIds.length === 0
        ? []
        : ((await this.knex(TableGroupUser)
            .select(FieldNameGroupUser.groupId)
            .count('* as count')
            .whereIn(FieldNameGroupUser.groupId, groupIds)
            .groupBy(FieldNameGroupUser.groupId)) as unknown as Array<{
            [FieldNameGroupUser.groupId]: number;
            count: number | string;
          }>);
    const memberCountByGroupId = new Map(
      memberCounts.map((row) => [Number(row[FieldNameGroupUser.groupId]), Number(row.count)]),
    );

    return rows.map((row) =>
      TeamSummaryDto.create(
        this.toTeamSummary(
          row,
          this.toTeamRole(row[FieldNameGroupUser.role]),
          memberCountByGroupId.get(Number(row[FieldNameTeam.groupId])) ?? 0,
        ),
      ),
    );
  }

  /**
   * Returns the detailed team view for a member, including all members and roles.
   */
  async getTeamDetail(
    teamId: number,
    userId: number,
    transaction?: Knex,
  ): Promise<TeamDetailInterface> {
    const dbActor = transaction ?? this.knex;
    const team = await this.getTeamRow(teamId, dbActor);
    const role = await this.getMembershipRole(userId, teamId, dbActor);
    if (role === null) {
      throw new PermissionError(`User ${userId} is not a member of team ${teamId}.`);
    }

    const members = await this.getTeamMembers(team[FieldNameTeam.groupId], dbActor);
    return TeamDetailDto.create({
      ...this.toTeamSummary(team, role, members.length),
      members,
    });
  }

  /**
   * Returns the role of a user in a team or `null` when the user is not a member.
   */
  async getMembershipRole(
    userId: number,
    teamId: number,
    transaction?: Knex,
  ): Promise<TeamRole | null> {
    const dbActor = transaction ?? this.knex;
    const row = await dbActor(TableTeam)
      .join(
        TableGroupUser,
        `${TableGroupUser}.${FieldNameGroupUser.groupId}`,
        `${TableTeam}.${FieldNameTeam.groupId}`,
      )
      .select(`${TableGroupUser}.${FieldNameGroupUser.role} as role`)
      .where(`${TableTeam}.${FieldNameTeam.id}`, teamId)
      .andWhere(`${TableGroupUser}.${FieldNameGroupUser.userId}`, userId)
      .first<{ role: TeamRole | string } | undefined>();

    return row === undefined ? null : this.toTeamRole(row.role);
  }

  /**
   * Ensures that a user is a member of a team and returns their role.
   */
  async assertTeamMembership(userId: number, teamId: number): Promise<TeamRole> {
    const role = await this.getMembershipRole(userId, teamId);
    if (role === null) {
      throw new PermissionError(`User ${userId} cannot access team ${teamId}.`);
    }
    return role;
  }

  /**
   * Adds a registered user to a team. Team administrators only.
   */
  async addMember(
    teamId: number,
    actorUserId: number,
    dto: AddTeamMemberInterface,
  ): Promise<TeamDetailInterface> {
    await this.requireTeamAdmin(actorUserId, teamId);
    const team = await this.getTeamRow(teamId);
    const targetUserId = await this.usersService.getUserIdByUsername(dto.username);

    const existingMembership = await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: targetUserId,
      })
      .first();
    if (existingMembership !== undefined) {
      throw new AlreadyInDBError(`User '${dto.username}' is already a member of team ${teamId}.`);
    }

    await this.knex(TableGroupUser).insert({
      [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
      [FieldNameGroupUser.userId]: targetUserId,
      [FieldNameGroupUser.role]: dto.role,
    });

    this.emitMembershipChange({ teamId, userId: targetUserId });
    this.logger.debug(`Added user ${targetUserId} to team ${teamId} as ${dto.role}`, 'addMember');
    return await this.getTeamDetail(teamId, actorUserId);
  }

  /**
   * Changes the role of a team member. Team administrators only.
   */
  async updateMemberRole(
    teamId: number,
    actorUserId: number,
    username: string,
    dto: UpdateTeamMemberRoleInterface,
  ): Promise<TeamDetailInterface> {
    await this.requireTeamAdmin(actorUserId, teamId);
    const team = await this.getTeamRow(teamId);
    const targetUserId = await this.usersService.getUserIdByUsername(username);
    const membership = await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: targetUserId,
      })
      .first<GroupUser | undefined>();
    if (membership === undefined) {
      throw new NotInDBError(`User '${username}' is not a member of team ${teamId}.`);
    }

    if (
      this.toTeamRole(membership[FieldNameGroupUser.role]) === TeamRole.ADMIN &&
      dto.role !== TeamRole.ADMIN &&
      (await this.countAdmins(team[FieldNameTeam.groupId])) <= 1
    ) {
      throw new PermissionsUpdateInconsistentError('A team must have at least one administrator.');
    }

    const updatedCount = await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: targetUserId,
      })
      .update({ [FieldNameGroupUser.role]: dto.role });
    if (updatedCount === 0) {
      throw new NotInDBError(`User '${username}' is not a member of team ${teamId}.`);
    }

    this.emitMembershipChange({ teamId, userId: targetUserId });
    return await this.getTeamDetail(teamId, actorUserId);
  }

  /**
   * Removes a member from a team. Team administrators only.
   */
  async removeMember(teamId: number, actorUserId: number, username: string): Promise<void> {
    await this.requireTeamAdmin(actorUserId, teamId);
    const team = await this.getTeamRow(teamId);
    const targetUserId = await this.usersService.getUserIdByUsername(username);
    const membership = await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: targetUserId,
      })
      .first<GroupUser | undefined>();
    if (membership === undefined) {
      throw new NotInDBError(`User '${username}' is not a member of team ${teamId}.`);
    }

    if (
      this.toTeamRole(membership[FieldNameGroupUser.role]) === TeamRole.ADMIN &&
      (await this.countAdmins(team[FieldNameTeam.groupId])) <= 1
    ) {
      throw new PermissionsUpdateInconsistentError('A team must have at least one administrator.');
    }

    const deletedCount = await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: targetUserId,
      })
      .delete();
    if (deletedCount === 0) {
      throw new NotInDBError(`User '${username}' is not a member of team ${teamId}.`);
    }

    this.emitMembershipChange({ teamId, userId: targetUserId });
  }

  /**
   * Lets an authenticated user leave a team. The last administrator cannot leave.
   */
  async leaveTeam(teamId: number, userId: number): Promise<void> {
    const role = await this.assertTeamMembership(userId, teamId);
    const team = await this.getTeamRow(teamId);
    if (role === TeamRole.ADMIN && (await this.countAdmins(team[FieldNameTeam.groupId])) <= 1) {
      throw new PermissionsUpdateInconsistentError('A team must have at least one administrator.');
    }

    await this.knex(TableGroupUser)
      .where({
        [FieldNameGroupUser.groupId]: team[FieldNameTeam.groupId],
        [FieldNameGroupUser.userId]: userId,
      })
      .delete();

    this.emitMembershipChange({ teamId, userId });
  }

  /**
   * Returns all note ids currently stored in a team. Used to revoke live sessions immediately.
   */
  async getNoteIdsForTeam(teamId: number): Promise<number[]> {
    return await this.knex(TableNote)
      .pluck<number[]>(FieldNameNote.id)
      .where(FieldNameNote.teamId, teamId);
  }

  private async requireTeamAdmin(userId: number, teamId: number): Promise<void> {
    const role = await this.assertTeamMembership(userId, teamId);
    if (role !== TeamRole.ADMIN) {
      throw new PermissionError('Only team administrators can manage team members.');
    }
  }

  private async getTeamRow(teamId: number, dbActor: Knex = this.knex): Promise<TeamRow> {
    const row = await dbActor(TableTeam)
      .select(this.getTeamBaseSelect())
      .join(
        TableGroup,
        `${TableGroup}.${FieldNameGroup.id}`,
        `${TableTeam}.${FieldNameTeam.groupId}`,
      )
      .where(`${TableTeam}.${FieldNameTeam.id}`, teamId)
      .first<TeamRow | undefined>();
    if (row === undefined) {
      throw new NotInDBError(`Team with id '${teamId}' not found.`);
    }
    return row;
  }

  private async getTeamMembers(groupId: number, dbActor: Knex): Promise<TeamMemberInterface[]> {
    const rows = (await dbActor(TableGroupUser)
      .join(
        TableUser,
        `${TableUser}.${FieldNameUser.id}`,
        `${TableGroupUser}.${FieldNameGroupUser.userId}`,
      )
      .select({
        userId: `${TableUser}.${FieldNameUser.id}`,
        username: `${TableUser}.${FieldNameUser.username}`,
        displayName: `${TableUser}.${FieldNameUser.displayName}`,
        role: `${TableGroupUser}.${FieldNameGroupUser.role}`,
      })
      .where(`${TableGroupUser}.${FieldNameGroupUser.groupId}`, groupId)
      .orderBy([
        { column: `${TableUser}.${FieldNameUser.displayName}`, order: 'asc' },
        { column: `${TableUser}.${FieldNameUser.username}`, order: 'asc' },
      ])) as TeamMemberRow[];

    return rows.map((row) => ({
      userId: row.userId,
      username: row.username,
      displayName: row.displayName,
      role: this.toTeamRole(row.role),
    }));
  }

  private async countAdmins(groupId: number): Promise<number> {
    const result = await this.knex(TableGroupUser)
      .count('* as count')
      .where({
        [FieldNameGroupUser.groupId]: groupId,
        [FieldNameGroupUser.role]: TeamRole.ADMIN,
      })
      .first<{ count: number | string } | undefined>();
    return Number(result?.count ?? 0);
  }

  private getTeamBaseSelect(): string[] {
    return [
      `${TableTeam}.${FieldNameTeam.id} as ${FieldNameTeam.id}`,
      `${TableTeam}.${FieldNameTeam.groupId} as ${FieldNameTeam.groupId}`,
      `${TableGroup}.${FieldNameGroup.name} as ${FieldNameGroup.name}`,
      `${TableGroup}.${FieldNameGroup.displayName} as ${FieldNameGroup.displayName}`,
      `${TableTeam}.${FieldNameTeam.createdAt} as ${FieldNameTeam.createdAt}`,
    ];
  }

  private toTeamSummary(row: TeamRow, role: TeamRole, memberCount: number): TeamSummaryInterface {
    return {
      id: Number(row[FieldNameTeam.id]),
      name: row[FieldNameGroup.name],
      displayName: row[FieldNameGroup.displayName],
      role,
      memberCount,
      createdAt: dateTimeToISOString(dbToDateTime(row[FieldNameTeam.createdAt])),
    };
  }

  private toTeamRole(role: TeamRole | string | null | undefined): TeamRole {
    return Object.values(TeamRole).includes(role as TeamRole)
      ? (role as TeamRole)
      : TeamRole.VIEWER;
  }

  private extractInsertedId(
    inserted: number[] | Pick<Record<string, unknown>, string>[],
    field: string,
  ): number {
    const first = inserted[0];
    if (typeof first === 'number') {
      return first;
    }
    const id = first?.[field];
    if (typeof id === 'number') {
      return id;
    }
    if (typeof id === 'string') {
      return Number(id);
    }
    throw new Error('The database did not return the inserted id.');
  }

  private emitMembershipChange(payload: TeamMembershipChangePayload): void {
    this.eventEmitter.emit(TeamEvent.MEMBERSHIP_CHANGE, payload);
  }
}
