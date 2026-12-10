/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameNoteNotificationEvent,
  NoteNotificationEvent,
  TableNoteNotificationEvent,
} from '@hedgedoc/database';
import { Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';

import { ConsoleLoggerService } from '../logger/console-logger.service';
import { dateTimeToDB, getCurrentDateTime } from '../utils/datetime';

@Injectable()
export class NoteNotificationEventService {
  constructor(
    private readonly logger: ConsoleLoggerService,
    @InjectConnection()
    private readonly knex: Knex,
  ) {
    this.logger.setContext(NoteNotificationEventService.name);
  }

  async recordRevisionEvent(
    noteId: number,
    revisionUuid: string,
    modifierIds: number[],
    transaction: Knex,
  ): Promise<void> {
    const now = getCurrentDateTime();
    await transaction(TableNoteNotificationEvent).insert({
      [FieldNameNoteNotificationEvent.revisionUuid]: revisionUuid,
      [FieldNameNoteNotificationEvent.noteId]: noteId,
      [FieldNameNoteNotificationEvent.modifierIds]: JSON.stringify([...new Set(modifierIds)]),
      [FieldNameNoteNotificationEvent.modifiedAt]: dateTimeToDB(now),
      [FieldNameNoteNotificationEvent.createdAt]: dateTimeToDB(now),
    });
  }

  async getUnprocessed(limit: number): Promise<NoteNotificationEvent[]> {
    return await this.knex(TableNoteNotificationEvent)
      .select()
      .whereNull(FieldNameNoteNotificationEvent.processedAt)
      .orderBy(FieldNameNoteNotificationEvent.id)
      .limit(limit);
  }

  async markProcessed(ids: number[], processedAt: string): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.knex(TableNoteNotificationEvent)
      .whereIn(FieldNameNoteNotificationEvent.id, ids)
      .update(FieldNameNoteNotificationEvent.processedAt, processedAt);
  }
}
