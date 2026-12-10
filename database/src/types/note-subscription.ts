/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export enum NoteSubscriptionChannel {
  EMAIL = 'email',
  WEBHOOK = 'webhook',
}

/**
 * A notification destination for changes to a note.
 */
export interface NoteSubscription {
  [FieldNameNoteSubscription.id]: number
  [FieldNameNoteSubscription.noteId]: number
  [FieldNameNoteSubscription.userId]: number
  [FieldNameNoteSubscription.channel]: NoteSubscriptionChannel
  [FieldNameNoteSubscription.destination]: string
  [FieldNameNoteSubscription.destinationHash]: string
  [FieldNameNoteSubscription.createdAt]: string
}

export enum FieldNameNoteSubscription {
  id = 'id',
  noteId = 'note_id',
  userId = 'user_id',
  channel = 'channel',
  destination = 'destination',
  destinationHash = 'destination_hash',
  createdAt = 'created_at',
}

export const TableNoteSubscription = 'note_subscription'

export type TypeInsertNoteSubscription = Omit<NoteSubscription, FieldNameNoteSubscription.id>
