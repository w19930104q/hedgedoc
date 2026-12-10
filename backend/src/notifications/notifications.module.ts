/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Module } from '@nestjs/common';

import { EmailNotificationSender } from './email-notification.sender';
import { NoteNotificationDeliveryService } from './note-notification-delivery.service';
import { NoteNotificationEventService } from './note-notification-event.service';
import { NoteNotificationProcessor } from './note-notification.processor';
import { NoteSubscriptionService } from './note-subscription.service';
import { WebhookNotificationSender } from './webhook-notification.sender';

@Module({
  providers: [
    NoteSubscriptionService,
    NoteNotificationEventService,
    NoteNotificationDeliveryService,
    NoteNotificationProcessor,
    EmailNotificationSender,
    WebhookNotificationSender,
  ],
  exports: [NoteSubscriptionService, NoteNotificationEventService],
})
export class NotificationsModule {}
