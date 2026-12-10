/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { useMemo } from 'react'
import { useApplicationState } from './use-application-state'

/**
 * Hook to check if a specific note is in the current user's favorite list.
 *
 * @param noteAlias The primary alias of the note
 * @returns true if the note is favorited, false otherwise
 */
export const useIsNoteFavorite = (noteAlias: string | undefined): boolean => {
  const favoriteNotes = useApplicationState((state) => state.favorites)

  return useMemo(() => {
    if (!noteAlias) {
      return false
    }
    return favoriteNotes[noteAlias] !== undefined
  }, [noteAlias, favoriteNotes])
}
