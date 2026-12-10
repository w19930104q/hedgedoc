/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { NoteSubscriptionChannel } from './note-subscription.js'

export enum NoteNotificationDeliveryStatus {
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
}

/**
 * A queued or completed notification delivery for one subscription.
 */
export interface NoteNotificationDelivery {
  [FieldNameNoteNotificationDelivery.id]: number
  [FieldNameNoteNotificationDelivery.subscriptionId]: number | null
  [FieldNameNoteNotificationDelivery.noteId]: number
  [FieldNameNoteNotificationDelivery.noteAlias]: string | null
  [FieldNameNoteNotificationDelivery.channel]: NoteSubscriptionChannel
  [FieldNameNoteNotificationDelivery.destination]: string
  [FieldNameNoteNotificationDelivery.modifiedAt]: string
  [FieldNameNoteNotificationDelivery.modifierIds]: string
  [FieldNameNoteNotificationDelivery.eventIds]: string
  [FieldNameNoteNotificationDelivery.status]: NoteNotificationDeliveryStatus
  [FieldNameNoteNotificationDelivery.attemptCount]: number
  [FieldNameNoteNotificationDelivery.lastAttemptAt]: string | null
  [FieldNameNoteNotificationDelivery.nextAttemptAt]: string
  [FieldNameNoteNotificationDelivery.lastError]: string | null
  [FieldNameNoteNotificationDelivery.createdAt]: string
  [FieldNameNoteNotificationDelivery.updatedAt]: string
}

export enum FieldNameNoteNotificationDelivery {
  id = 'id',
  subscriptionId = 'subscription_id',
  noteId = 'note_id',
  noteAlias = 'note_alias',
  channel = 'channel',
  destination = 'destination',
  modifiedAt = 'modified_at',
  modifierIds = 'modifier_ids',
  eventIds = 'event_ids',
  status = 'status',
  attemptCount = 'attempt_count',
  lastAttemptAt = 'last_attempt_at',
  nextAttemptAt = 'next_attempt_at',
  lastError = 'last_error',
  createdAt = 'created_at',
  updatedAt = 'updated_at',
}

export const TableNoteNotificationDelivery = 'note_notification_delivery'

export type TypeInsertNoteNotificationDelivery = Omit<
  NoteNotificationDelivery,
  | FieldNameNoteNotificationDelivery.id
  | FieldNameNoteNotificationDelivery.updatedAt
  | FieldNameNoteNotificationDelivery.lastAttemptAt
  | FieldNameNoteNotificationDelivery.lastError
>

export type TypeUpdateNoteNotificationDelivery = Partial<
  Omit<NoteNotificationDelivery, FieldNameNoteNotificationDelivery.id>
>
