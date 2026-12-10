/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Container } from 'react-bootstrap'
import { Trans } from 'react-i18next'
import Link from 'next/link'

import { useApplicationState } from '../../hooks/common/use-application-state'
import { loadFavoriteNotes } from '../../redux/favorites/methods'
import { loadPinnedNotes } from '../../redux/pinned-notes/methods'
import { useUiNotifications } from '../notifications/ui-notification-boundary'
import { WaitSpinner } from '../common/wait-spinner/wait-spinner'
import { NoteListEntry } from '../explore-page/explore-notes-section/notes-list/note-entry'

/**
 * Renders the personal favorite notes list. The backend returns entries ordered by
 * favorite time, and the client keeps the same order when Redux state is updated.
 */
export const FavoritesPage: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true)
  const { showErrorNotificationBuilder } = useUiNotifications()
  const favoriteNotes = useApplicationState((state) => state.favorites)
  const pinnedNotes = useApplicationState((state) => state.pinnedNotes)

  const reloadFavoriteNotes = useCallback(() => {
    return loadFavoriteNotes().catch(showErrorNotificationBuilder('favorites.loadingError'))
  }, [showErrorNotificationBuilder])

  useEffect(() => {
    let isActive = true
    loadFavoriteNotes()
      .catch(showErrorNotificationBuilder('favorites.loadingError'))
      .finally(() => {
        if (isActive) {
          setIsLoading(false)
        }
      })
    loadPinnedNotes().catch(showErrorNotificationBuilder('explore.pinnedNotes.loadingError'))
    return () => {
      isActive = false
    }
  }, [showErrorNotificationBuilder])

  const sortedFavoriteNotes = useMemo(() => {
    return Object.values(favoriteNotes).sort((first, second) => {
      return new Date(second.favoritedAt).getTime() - new Date(first.favoritedAt).getTime()
    })
  }, [favoriteNotes])

  return (
    <Container className='py-4'>
      <h1 className='mb-4'>
        <Trans i18nKey='favorites.title' />
      </h1>
      {isLoading ? (
        <WaitSpinner />
      ) : sortedFavoriteNotes.length === 0 ? (
        <div className='text-secondary mb-4'>
          <p>
            <Trans i18nKey='favorites.empty.line1' />
            <br />
            <Trans i18nKey='favorites.empty.line2' />
          </p>
          <Link href='/explore/my' className='btn btn-primary'>
            <Trans i18nKey='favorites.empty.browse' />
          </Link>
        </div>
      ) : (
        <div>
          {sortedFavoriteNotes.map((note) => (
            <NoteListEntry
              {...note}
              key={note.primaryAlias}
              isPinned={pinnedNotes[note.primaryAlias] !== undefined}
              isFavorite={true}
              showFavoriteTime={true}
              updateExplorePage={reloadFavoriteNotes}
            />
          ))}
        </div>
      )}
    </Container>
  )
}
