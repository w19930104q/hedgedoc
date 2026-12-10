/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import notificationConfig, { NotificationConfig } from '../config/notification.config';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import { NoteNotificationPayload } from './notification-payload';

@Injectable()
export class EmailNotificationSender {
  private transporter: Transporter | null = null;

  constructor(
    private readonly logger: ConsoleLoggerService,
    @Inject(notificationConfig.KEY)
    private readonly config: NotificationConfig,
  ) {
    this.logger.setContext(EmailNotificationSender.name);
  }

  async send(destination: string, payload: NoteNotificationPayload): Promise<void> {
    if (this.config.smtpUrl === '' || this.config.fromAddress === '') {
      throw new Error('Email notifications require HD_SMTP_URL and HD_NOTIFICATION_FROM_ADDRESS');
    }
    const transporter = this.getTransporter();
    await transporter.sendMail({
      from: this.config.fromAddress,
      to: destination,
      subject: `HedgeDoc note changed: ${payload.noteAlias ?? payload.noteId}`,
      text: [
        'A subscribed HedgeDoc note was changed.',
        `Note ID: ${payload.noteId}`,
        `Note alias: ${payload.noteAlias ?? ''}`,
        `Modified at: ${payload.modifiedAt}`,
        `Modifiers: ${payload.modifiers.map((modifier) => modifier.displayName).join(', ')}`,
      ].join('\n'),
    });
  }

  private getTransporter(): Transporter {
    if (this.transporter === null) {
      this.transporter = nodemailer.createTransport(this.config.smtpUrl);
    }
    return this.transporter;
  }
}
