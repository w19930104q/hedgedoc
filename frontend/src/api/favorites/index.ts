/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type { NoteFavoriteEntryInterface, NoteFavoriteStatusInterface } from '@hedgedoc/commons'
import { GetApiRequestBuilder } from '../common/api-request-builder/get-api-request-builder'
import { PutApiRequestBuilder } from '../common/api-request-builder/put-api-request-builder'

/**
 * Fetches the current user's favorite notes, ordered by favorite time.
 *
 * @return A list of favorite notes.
 * @throws {Error} when the API request wasn't successful.
 */
export const getFavoriteNotes = async (): Promise<NoteFavoriteEntryInterface[]> => {
  const response = await new GetApiRequestBuilder<NoteFavoriteEntryInterface[]>(
    'favorites'
  ).sendRequest()
  return response.asParsedJsonObject()
}

/**
 * Sets the favorite state of a note.
 *
 * @param primaryAlias The primary alias of the note to update.
 * @param isFavorite The new favorite state.
 * @return The favorite note entry when the note is favorited, or null when it is unfavorited.
 * @throws {Error} when the API request wasn't successful.
 */
export const setFavoriteState = async (
  primaryAlias: string,
  isFavorite: boolean
): Promise<NoteFavoriteEntryInterface | null> => {
  const response = await new PutApiRequestBuilder<
    NoteFavoriteEntryInterface | null,
    NoteFavoriteStatusInterface
  >(`favorites/${primaryAlias}`)
    .withJsonBody({
      isFavorite
    })
    .sendRequest()
  return response.asParsedJsonObject()
}
