/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { NoteSubscriptionChannel } from '@hedgedoc/database';
import { Inject, Injectable } from '@nestjs/common';

import notificationConfig, { NotificationConfig } from '../config/notification.config';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import { NoteNotificationPayload } from './notification-payload';

@Injectable()
export class WebhookNotificationSender {
  constructor(
    private readonly logger: ConsoleLoggerService,
    @Inject(notificationConfig.KEY)
    private readonly config: NotificationConfig,
  ) {
    this.logger.setContext(WebhookNotificationSender.name);
  }

  async send(destination: string, payload: NoteNotificationPayload): Promise<void> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs);
    try {
      const response = await fetch(destination, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'HedgeDoc-Note-Notification/1.0',
        },
        body: JSON.stringify({ ...payload, channel: NoteSubscriptionChannel.WEBHOOK }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Webhook returned HTTP ${response.status} ${response.statusText}`);
      }
    } finally {
      clearTimeout(timeout);
    }
  }
}
