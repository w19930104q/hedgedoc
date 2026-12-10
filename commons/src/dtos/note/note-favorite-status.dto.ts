/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { z } from 'zod'

export const NoteFavoriteStatusSchema = z
  .object({
    isFavorite: z
      .boolean()
      .describe('Whether the note should be added to or removed from the personal favorite list'),
  })
  .describe('DTO for setting the favorite status of a note')

export type NoteFavoriteStatusInterface = z.infer<typeof NoteFavoriteStatusSchema>
