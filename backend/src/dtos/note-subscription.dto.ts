/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { NoteSubscriptionChannel } from '@hedgedoc/database';
import { createZodDto } from 'nestjs-zod';
import z from 'zod';

export const NoteSubscriptionSchema = z.object({
  id: z.number().int().positive(),
  noteId: z.number().int().positive(),
  channel: z.enum([NoteSubscriptionChannel.EMAIL, NoteSubscriptionChannel.WEBHOOK]),
  destination: z.string().min(1).max(2048),
  createdAt: z.iso.datetime(),
});

export const CreateNoteSubscriptionSchema = z
  .object({
    channel: z.enum([NoteSubscriptionChannel.EMAIL, NoteSubscriptionChannel.WEBHOOK]),
    destination: z.string().min(1).max(2048),
  })
  .superRefine((data, context) => {
    if (
      data.channel === NoteSubscriptionChannel.EMAIL &&
      !z.email().safeParse(data.destination).success
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'A valid email address is required for email subscriptions',
      });
    }
    if (data.channel === NoteSubscriptionChannel.WEBHOOK) {
      try {
        const url = new URL(data.destination);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          throw new Error('invalid protocol');
        }
      } catch {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destination'],
          message: 'A valid HTTP or HTTPS webhook URL is required',
        });
      }
    }
  });

export class NoteSubscriptionDto extends createZodDto(NoteSubscriptionSchema) {}
export class CreateNoteSubscriptionDto extends createZodDto(CreateNoteSubscriptionSchema) {}
