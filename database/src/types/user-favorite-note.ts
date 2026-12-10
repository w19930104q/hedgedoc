/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * A user-favorite-note object represents a {@link Note} that a {@link User} has added
 * to their personal favorite list. Favorites are private to the user and do not affect
 * any other user or the note itself.
 */
export interface UserFavoriteNote {
  /** The id of the {@link User} */
  user_id: number

  /** The id of the {@link Note} */
  note_id: number

  /** Timestamp when the note was added to the favorite list */
  favorited_at: string
}

export enum FieldNameUserFavoriteNote {
  userId = 'user_id',
  noteId = 'note_id',
  favoritedAt = 'favorited_at',
}

export const TableUserFavoriteNote = 'user_favorite_note'
