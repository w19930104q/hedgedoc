/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameNoteNotificationEvent,
  FieldNameNoteSubscription,
  FieldNameAlias,
  TableAlias,
  NoteNotificationEvent,
  FieldNameNoteNotificationDelivery,
  NoteNotificationDelivery,
  NoteNotificationDeliveryStatus,
  NoteSubscription,
  TableNoteNotificationDelivery,
} from '@hedgedoc/database';
import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';

import notificationConfig, { NotificationConfig } from '../config/notification.config';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import { dateTimeToDB, getCurrentDateTime } from '../utils/datetime';
import {
  buildNotificationDeliveryRow,
  mergeEventsIntoDelivery,
} from './notification-delivery-batch';

@Injectable()
export class NoteNotificationDeliveryService {
  constructor(
    private readonly logger: ConsoleLoggerService,
    @InjectConnection()
    private readonly knex: Knex,
    @Inject(notificationConfig.KEY)
    private readonly config: NotificationConfig,
  ) {
    this.logger.setContext(NoteNotificationDeliveryService.name);
  }

  async queueEventsForSubscriptions(
    events: NoteNotificationEvent[],
    subscriptions: NoteSubscription[],
  ): Promise<void> {
    if (events.length === 0 || subscriptions.length === 0) {
      return;
    }
    const now = getCurrentDateTime();
    const nextAttemptAt = dateTimeToDB(now.plus({ seconds: this.config.aggregationWindowSeconds }));
    const eventsByNote = new Map<number, NoteNotificationEvent[]>();
    for (const event of events) {
      const noteId = event[FieldNameNoteNotificationEvent.noteId];
      eventsByNote.set(noteId, [...(eventsByNote.get(noteId) ?? []), event]);
    }
    const subscriptionAliases = await this.knex(TableAlias)
      .select(FieldNameAlias.noteId, FieldNameAlias.alias, FieldNameAlias.isPrimary)
      .whereIn(FieldNameAlias.noteId, [
        ...new Set(subscriptions.map((item) => item[FieldNameNoteSubscription.noteId])),
      ]);
    const primaryAliasByNote = new Map(
      subscriptionAliases
        .filter((alias) => alias[FieldNameAlias.isPrimary] === true)
        .map((alias) => [alias[FieldNameAlias.noteId], alias[FieldNameAlias.alias]]),
    );
    await this.knex.transaction(async (transaction) => {
      const existingDeliveries = await transaction(TableNoteNotificationDelivery)
        .select()
        .whereIn(
          FieldNameNoteNotificationDelivery.subscriptionId,
          subscriptions.map((item) => item[FieldNameNoteSubscription.id]),
        )
        .whereIn(FieldNameNoteNotificationDelivery.noteId, [...eventsByNote.keys()])
        .andWhere(FieldNameNoteNotificationDelivery.status, NoteNotificationDeliveryStatus.PENDING)
        .forUpdate();
      const existingDeliveryByKey = new Map(
        existingDeliveries.map((delivery) => [
          `${delivery[FieldNameNoteNotificationDelivery.subscriptionId]}:${
            delivery[FieldNameNoteNotificationDelivery.noteId]
          }`,
          delivery,
        ]),
      );
      type DeliveryUpdate =
        | { id: number; update: Partial<NoteNotificationDelivery> }
        | { insert: NoteNotificationDelivery };
      const updates: (DeliveryUpdate | null)[] = subscriptions.map((subscription) => {
        const noteEvents = eventsByNote.get(subscription[FieldNameNoteSubscription.noteId]);
        if (!noteEvents || noteEvents.length === 0) {
          return null;
        }
        const existingDelivery = existingDeliveryByKey.get(
          `${subscription[FieldNameNoteSubscription.id]}:${
            subscription[FieldNameNoteSubscription.noteId]
          }`,
        );
        if (existingDelivery) {
          return {
            id: existingDelivery[FieldNameNoteNotificationDelivery.id],
            update: mergeEventsIntoDelivery(existingDelivery, noteEvents, dateTimeToDB(now)),
          };
        }
        return {
          insert: buildNotificationDeliveryRow(
            subscription,
            noteEvents,
            primaryAliasByNote,
            nextAttemptAt,
            dateTimeToDB(now),
          ),
        };
      });
      for (const item of updates) {
        if (item !== null && 'update' in item) {
          await transaction(TableNoteNotificationDelivery)
            .where(FieldNameNoteNotificationDelivery.id, item.id)
            .update(item.update);
        }
      }
      const insertRows = updates
        .filter(
          (item): item is { insert: NoteNotificationDelivery } => item !== null && 'insert' in item,
        )
        .map((item) => item.insert);
      if (insertRows.length > 0) {
        await transaction(TableNoteNotificationDelivery).insert(insertRows);
      }
    });
  }

  async getDueDeliveries(limit: number): Promise<NoteNotificationDelivery[]> {
    return await this.knex(TableNoteNotificationDelivery)
      .select()
      .where(FieldNameNoteNotificationDelivery.status, NoteNotificationDeliveryStatus.PENDING)
      .andWhere(
        FieldNameNoteNotificationDelivery.nextAttemptAt,
        '<=',
        dateTimeToDB(getCurrentDateTime()),
      )
      .orderBy(FieldNameNoteNotificationDelivery.id)
      .limit(limit);
  }

  async markSent(id: number): Promise<void> {
    const now = dateTimeToDB(getCurrentDateTime());
    await this.knex(TableNoteNotificationDelivery)
      .where(FieldNameNoteNotificationDelivery.id, id)
      .update({
        [FieldNameNoteNotificationDelivery.status]: NoteNotificationDeliveryStatus.SENT,
        [FieldNameNoteNotificationDelivery.attemptCount]: this.knex.raw(
          `${FieldNameNoteNotificationDelivery.attemptCount} + 1`,
        ) as unknown as number,
        [FieldNameNoteNotificationDelivery.lastAttemptAt]: now,
        [FieldNameNoteNotificationDelivery.lastError]: null,
        [FieldNameNoteNotificationDelivery.updatedAt]: now,
      });
  }

  async markFailure(id: number, attemptCount: number, error: string): Promise<void> {
    const now = getCurrentDateTime();
    const nextAttemptNumber = attemptCount + 1;
    const failed = nextAttemptNumber >= this.config.maxAttempts;
    await this.knex(TableNoteNotificationDelivery)
      .where(FieldNameNoteNotificationDelivery.id, id)
      .update({
        [FieldNameNoteNotificationDelivery.status]: failed
          ? NoteNotificationDeliveryStatus.FAILED
          : NoteNotificationDeliveryStatus.PENDING,
        [FieldNameNoteNotificationDelivery.attemptCount]: nextAttemptNumber,
        [FieldNameNoteNotificationDelivery.lastAttemptAt]: dateTimeToDB(now),
        [FieldNameNoteNotificationDelivery.nextAttemptAt]: dateTimeToDB(
          now.plus({
            seconds: this.config.retryBaseDelaySeconds * 2 ** (nextAttemptNumber - 1),
          }),
        ),
        [FieldNameNoteNotificationDelivery.lastError]: error.slice(0, 2000),
        [FieldNameNoteNotificationDelivery.updatedAt]: dateTimeToDB(now),
      });
  }
}
