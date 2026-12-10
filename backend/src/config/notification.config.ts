/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { registerAs } from '@nestjs/config';
import z from 'zod';

import { parseOptionalNumber, printConfigErrorAndExit } from './utils';
import { buildErrorMessage, extractDescriptionFromZodIssue } from './zod-error-message';

const schema = z.object({
  aggregationWindowSeconds: z
    .number()
    .int()
    .positive()
    .max(3600)
    .default(300)
    .describe('HD_NOTIFICATION_AGGREGATION_WINDOW_SECONDS'),
  maxAttempts: z
    .number()
    .int()
    .positive()
    .max(20)
    .default(5)
    .describe('HD_NOTIFICATION_MAX_ATTEMPTS'),
  retryBaseDelaySeconds: z
    .number()
    .int()
    .positive()
    .max(3600)
    .default(30)
    .describe('HD_NOTIFICATION_RETRY_BASE_DELAY_SECONDS'),
  requestTimeoutMs: z
    .number()
    .int()
    .positive()
    .max(60000)
    .default(5000)
    .describe('HD_NOTIFICATION_REQUEST_TIMEOUT_MS'),
  smtpUrl: z.url().or(z.literal('')).default('').describe('HD_SMTP_URL'),
  fromAddress: z.email().or(z.literal('')).default('').describe('HD_NOTIFICATION_FROM_ADDRESS'),
});

export type NotificationConfig = z.infer<typeof schema>;

export default registerAs('notificationConfig', () => {
  const notificationConfig = schema.safeParse({
    aggregationWindowSeconds: parseOptionalNumber(
      process.env.HD_NOTIFICATION_AGGREGATION_WINDOW_SECONDS,
    ),
    maxAttempts: parseOptionalNumber(process.env.HD_NOTIFICATION_MAX_ATTEMPTS),
    retryBaseDelaySeconds: parseOptionalNumber(
      process.env.HD_NOTIFICATION_RETRY_BASE_DELAY_SECONDS,
    ),
    requestTimeoutMs: parseOptionalNumber(process.env.HD_NOTIFICATION_REQUEST_TIMEOUT_MS),
    smtpUrl: process.env.HD_SMTP_URL ?? '',
    fromAddress: process.env.HD_NOTIFICATION_FROM_ADDRESS ?? '',
  });
  if (notificationConfig.error) {
    const errorMessages = notificationConfig.error.issues.map((issue) =>
      extractDescriptionFromZodIssue(issue, 'HD_NOTIFICATION'),
    );
    return printConfigErrorAndExit(buildErrorMessage(errorMessages));
  }
  return notificationConfig.data;
});
