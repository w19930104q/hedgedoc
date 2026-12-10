/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { NoteSubscriptionChannel } from '@hedgedoc/database';

export interface NotificationModifier {
  userId: number;
  displayName: string;
  username: string | null;
}

export interface NoteNotificationPayload {
  channel: NoteSubscriptionChannel;
  noteId: number;
  noteAlias: string | null;
  modifiedAt: string;
  modifiers: NotificationModifier[];
}
