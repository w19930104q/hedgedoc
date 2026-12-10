/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * A persisted note change that still needs to be delivered to subscribers.
 */
export interface NoteNotificationEvent {
  [FieldNameNoteNotificationEvent.id]: number
  [FieldNameNoteNotificationEvent.revisionUuid]: string
  [FieldNameNoteNotificationEvent.noteId]: number
  [FieldNameNoteNotificationEvent.modifierIds]: string
  [FieldNameNoteNotificationEvent.modifiedAt]: string
  [FieldNameNoteNotificationEvent.processedAt]: string | null
  [FieldNameNoteNotificationEvent.createdAt]: string
}

export enum FieldNameNoteNotificationEvent {
  id = 'id',
  revisionUuid = 'revision_uuid',
  noteId = 'note_id',
  modifierIds = 'modifier_ids',
  modifiedAt = 'modified_at',
  processedAt = 'processed_at',
  createdAt = 'created_at',
}

export const TableNoteNotificationEvent = 'note_notification_event'

export type TypeInsertNoteNotificationEvent = Omit<
  NoteNotificationEvent,
  FieldNameNoteNotificationEvent.id | FieldNameNoteNotificationEvent.processedAt
>
