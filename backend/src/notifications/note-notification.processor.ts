/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameNoteNotificationDelivery,
  FieldNameNoteNotificationEvent,
  FieldNameUser,
  NoteSubscriptionChannel,
  TableUser,
} from '@hedgedoc/database';
import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ConsoleLoggerService } from '../logger/console-logger.service';
import {
  dateTimeToDB,
  dateTimeToISOString,
  dbToDateTime,
  getCurrentDateTime,
} from '../utils/datetime';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';
import { EmailNotificationSender } from './email-notification.sender';
import { NoteNotificationDeliveryService } from './note-notification-delivery.service';
import { NoteNotificationEventService } from './note-notification-event.service';
import { NoteSubscriptionService } from './note-subscription.service';
import { NoteNotificationPayload } from './notification-payload';
import { parseNumberArray } from './notification-delivery-batch';
import { WebhookNotificationSender } from './webhook-notification.sender';

const EVENT_BATCH_SIZE = 500;
const DELIVERY_BATCH_SIZE = 100;

@Injectable()
export class NoteNotificationProcessor {
  private isProcessing = false;

  constructor(
    private readonly logger: ConsoleLoggerService,
    private readonly eventService: NoteNotificationEventService,
    private readonly subscriptionService: NoteSubscriptionService,
    private readonly deliveryService: NoteNotificationDeliveryService,
    private readonly emailSender: EmailNotificationSender,
    private readonly webhookSender: WebhookNotificationSender,
    @InjectConnection()
    private readonly knex: Knex,
  ) {
    this.logger.setContext(NoteNotificationProcessor.name);
  }

  @Cron(CronExpression.EVERY_10_SECONDS)
  async processPendingNotifications(): Promise<void> {
    if (this.isProcessing) {
      return;
    }
    this.isProcessing = true;
    try {
      await this.queuePendingEvents();
      await this.sendDueDeliveries();
    } catch (error) {
      this.logger.error(`Notification processing failed: ${this.formatError(error)}`);
    } finally {
      this.isProcessing = false;
    }
  }

  private async queuePendingEvents(): Promise<void> {
    const events = await this.eventService.getUnprocessed(EVENT_BATCH_SIZE);
    if (events.length === 0) {
      return;
    }
    const noteIds = [
      ...new Set(events.map((event) => event[FieldNameNoteNotificationEvent.noteId])),
    ];
    const subscriptions = await this.subscriptionService.getSubscriptionsForNotes(noteIds);
    await this.deliveryService.queueEventsForSubscriptions(events, subscriptions);
    await this.eventService.markProcessed(
      events.map((event) => event[FieldNameNoteNotificationEvent.id]),
      dateTimeToDB(getCurrentDateTime()),
    );
  }

  private async sendDueDeliveries(): Promise<void> {
    const deliveries = await this.deliveryService.getDueDeliveries(DELIVERY_BATCH_SIZE);
    for (const delivery of deliveries) {
      try {
        const payload = await this.buildPayload(delivery);
        if (delivery[FieldNameNoteNotificationDelivery.channel] === NoteSubscriptionChannel.EMAIL) {
          await this.emailSender.send(
            delivery[FieldNameNoteNotificationDelivery.destination],
            payload,
          );
        } else {
          await this.webhookSender.send(
            delivery[FieldNameNoteNotificationDelivery.destination],
            payload,
          );
        }
        await this.deliveryService.markSent(delivery[FieldNameNoteNotificationDelivery.id]);
      } catch (error) {
        await this.deliveryService.markFailure(
          delivery[FieldNameNoteNotificationDelivery.id],
          delivery[FieldNameNoteNotificationDelivery.attemptCount],
          this.formatError(error),
        );
      }
    }
  }

  private async buildPayload(delivery: {
    [FieldNameNoteNotificationDelivery.noteId]: number;
    [FieldNameNoteNotificationDelivery.noteAlias]: string | null;
    [FieldNameNoteNotificationDelivery.modifiedAt]: string;
    [FieldNameNoteNotificationDelivery.modifierIds]: string;
    [FieldNameNoteNotificationDelivery.channel]: NoteSubscriptionChannel;
  }): Promise<NoteNotificationPayload> {
    const modifierIds = parseNumberArray(delivery[FieldNameNoteNotificationDelivery.modifierIds]);
    const users =
      modifierIds.length === 0
        ? []
        : await this.knex(TableUser)
            .select(
              FieldNameUser.id,
              FieldNameUser.displayName,
              FieldNameUser.username,
              FieldNameUser.guestUuid,
            )
            .whereIn(FieldNameUser.id, modifierIds);
    return {
      channel: delivery[FieldNameNoteNotificationDelivery.channel],
      noteId: delivery[FieldNameNoteNotificationDelivery.noteId],
      noteAlias: delivery[FieldNameNoteNotificationDelivery.noteAlias],
      modifiedAt: dateTimeToISOString(
        dbToDateTime(delivery[FieldNameNoteNotificationDelivery.modifiedAt]),
      ),
      modifiers: modifierIds.map((userId) => {
        const user = users.find((candidate) => candidate[FieldNameUser.id] === userId);
        return {
          userId,
          displayName: user?.[FieldNameUser.displayName] ?? `User ${userId}`,
          username:
            user?.[FieldNameUser.username] ??
            (user?.[FieldNameUser.guestUuid] ? `guest:${user[FieldNameUser.guestUuid]}` : null),
        };
      }),
    };
  }

  private formatError(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return String(error);
  }
}
