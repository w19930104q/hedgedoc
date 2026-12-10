/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Injectable } from '@nestjs/common';

import type { NoteFavoriteEntryDto } from '../dtos/note-favorite-entry.dto';
import { ExploreService } from '../explore/explore.service';
import { NoteService } from '../notes/note.service';

/**
 * Coordinates personal favorite operations.
 *
 * A per-user/note queue serializes concurrent favorite and unfavorite requests for the
 * same document. Each operation reaches the database only after the previous operation
 * has finished, so the persisted state follows the order in which the service calls
 * were made and the last operation wins.
 */
@Injectable()
export class FavoritesService {
  private readonly operationQueues = new Map<string, Promise<void>>();

  constructor(
    private readonly exploreService: ExploreService,
    private readonly noteService: NoteService,
  ) {}

  /**
   * Returns the current user's favorite notes ordered by favorite time.
   *
   * @param userId The ID of the user whose favorites should be returned
   */
  public getFavoriteNotes(userId: number): Promise<NoteFavoriteEntryDto[]> {
    return this.exploreService.getMyFavoriteNoteExploreEntries(userId);
  }

  /**
   * Sets the favorite state of a note for a user.
   *
   * @param userId The ID of the user changing the favorite state
   * @param noteAlias The primary alias of the note
   * @param isFavorite True to favorite the note, false to remove it from the list
   */
  public async setStatusByAlias(
    userId: number,
    noteAlias: string,
    isFavorite: boolean,
  ): Promise<NoteFavoriteEntryDto | null> {
    const queueKey = `${userId}:${noteAlias.toLowerCase()}`;
    return await this.enqueue(queueKey, async () => {
      const noteId = await this.noteService.getNoteIdByAlias(noteAlias);
      return await this.exploreService.setNoteFavoriteStatus(userId, noteId, isFavorite);
    });
  }

  /**
   * Adds a note to the user's favorite list.
   */
  public addByAlias(userId: number, noteAlias: string): Promise<NoteFavoriteEntryDto> {
    return this.setStatusByAlias(userId, noteAlias, true) as Promise<NoteFavoriteEntryDto>;
  }

  /**
   * Removes a note from the user's favorite list.
   */
  public removeByAlias(userId: number, noteAlias: string): Promise<null> {
    return this.setStatusByAlias(userId, noteAlias, false) as Promise<null>;
  }

  private enqueue<T>(queueKey: string, operation: () => Promise<T>): Promise<T> {
    const previousQueueTail = this.operationQueues.get(queueKey) ?? Promise.resolve();
    const currentOperation = previousQueueTail.then(operation);
    const queueTail = currentOperation.then(
      () => undefined,
      () => undefined,
    );
    this.operationQueues.set(queueKey, queueTail);

    void queueTail.finally(() => {
      if (this.operationQueues.get(queueKey) === queueTail) {
        this.operationQueues.delete(queueKey);
      }
    });

    return currentOperation;
  }
}
