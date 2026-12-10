/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { z } from 'zod'
import { NoteExploreEntrySchema } from './note-explore-entry.dto.js'

export const NoteFavoriteEntrySchema = NoteExploreEntrySchema.extend({
  favoritedAt: z.string().datetime().describe('The time when the current user favorited the note'),
}).describe('DTO for a note entry in the personal favorite list')

export type NoteFavoriteEntryInterface = z.infer<typeof NoteFavoriteEntrySchema>
