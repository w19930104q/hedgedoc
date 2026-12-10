/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { store } from '..'
import { favoritesActionsCreator } from './slice'
import { getFavoriteNotes, setFavoriteState } from '../../api/favorites'
import { Logger } from '../../utils/logger'

const logger = new Logger('FavoritesMethods')

/**
 * Tracks the latest update initiated for each note. Responses from older concurrent
 * toggle requests are ignored so a late response cannot overwrite the final action.
 */
const latestRequestSequenceByAlias = new Map<string, number>()

/**
 * Loads the favorite notes from the backend and replaces the Redux favorite state.
 */
export const loadFavoriteNotes = async (): Promise<void> => {
  try {
    const favoriteNotes = await getFavoriteNotes()
    store.dispatch(favoritesActionsCreator.setFavorites(favoriteNotes))
  } catch (error) {
    logger.error('Failed to load favorite notes', error)
    throw error
  }
}

/**
 * Adds a note to the favorite list in the backend and Redux store.
 *
 * @param primaryAlias The primary alias of the note to favorite
 */
export const favoriteNote = async (primaryAlias: string): Promise<void> => {
  const requestSequence = nextRequestSequence(primaryAlias)
  try {
    const entry = await setFavoriteState(primaryAlias, true)
    if (!isLatestRequest(primaryAlias, requestSequence)) {
      return
    }
    if (!entry) {
      throw new Error('Backend could not find favorited note')
    }
    store.dispatch(favoritesActionsCreator.addFavorite(entry))
  } catch (error) {
    if (isLatestRequest(primaryAlias, requestSequence)) {
      logger.error('Failed to favorite note', error)
    }
    throw error
  }
}

/**
 * Removes a note from the favorite list in the backend and Redux store.
 *
 * @param primaryAlias The primary alias of the note to unfavorite
 */
export const unfavoriteNote = async (primaryAlias: string): Promise<void> => {
  const requestSequence = nextRequestSequence(primaryAlias)
  try {
    await setFavoriteState(primaryAlias, false)
    if (!isLatestRequest(primaryAlias, requestSequence)) {
      return
    }
    store.dispatch(favoritesActionsCreator.removeFavorite(primaryAlias))
  } catch (error) {
    if (isLatestRequest(primaryAlias, requestSequence)) {
      logger.error('Failed to unfavorite note', error)
    }
    throw error
  }
}

/**
 * Sets the favorite status of a note both in the backend and in the Redux store.
 *
 * @param primaryAlias The primary alias of the note to favorite or unfavorite
 * @param isFavorite Whether the note should be favorited or unfavorited
 */
export const setNoteFavoriteStatus = async (
  primaryAlias: string,
  isFavorite: boolean
): Promise<void> => {
  if (isFavorite) {
    await favoriteNote(primaryAlias)
  } else {
    await unfavoriteNote(primaryAlias)
  }
}

function nextRequestSequence(primaryAlias: string): number {
  const nextSequence = (latestRequestSequenceByAlias.get(primaryAlias) ?? 0) + 1
  latestRequestSequenceByAlias.set(primaryAlias, nextSequence)
  return nextSequence
}

function isLatestRequest(primaryAlias: string, requestSequence: number): boolean {
  return latestRequestSequenceByAlias.get(primaryAlias) === requestSequence
}
