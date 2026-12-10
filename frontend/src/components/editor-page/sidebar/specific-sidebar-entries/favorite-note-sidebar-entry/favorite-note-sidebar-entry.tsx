/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React, { useCallback, useState } from 'react'
import { Star as IconStar, StarFill as IconStarFill } from 'react-bootstrap-icons'
import { Trans, useTranslation } from 'react-i18next'

import { useApplicationState } from '../../../../../hooks/common/use-application-state'
import { useIsNoteFavorite } from '../../../../../hooks/common/use-is-note-favorite'
import { cypressId } from '../../../../../utils/cypress-attribute'
import { WaitSpinner } from '../../../../common/wait-spinner/wait-spinner'
import { useUiNotifications } from '../../../../notifications/ui-notification-boundary'
import { setNoteFavoriteStatus } from '../../../../../redux/favorites/methods'
import { SidebarButton } from '../../sidebar-button/sidebar-button'
import type { SpecificSidebarEntryProps } from '../../types'

/**
 * Sidebar entry button that adds the current note to or removes it from the
 * current user's personal favorite list.
 *
 * @param className CSS classes to add to the sidebar button
 * @param hide true when the sidebar button should be hidden, false otherwise
 */
export const FavoriteNoteSidebarEntry: React.FC<SpecificSidebarEntryProps> = ({
  className,
  hide
}) => {
  useTranslation()
  const [loading, setLoading] = useState(false)
  const { showErrorNotificationBuilder } = useUiNotifications()
  const noteAlias = useApplicationState((state) => state.noteDetails?.primaryAlias)
  const isFavorite = useIsNoteFavorite(noteAlias)

  const onFavoriteClicked = useCallback(() => {
    if (!noteAlias || loading) {
      return
    }
    setLoading(true)
    setNoteFavoriteStatus(noteAlias, !isFavorite)
      .catch(
        showErrorNotificationBuilder(`favorites.${isFavorite ? 'removeError' : 'addError'}`, {
          name: noteAlias
        })
      )
      .finally(() => setLoading(false))
  }, [noteAlias, isFavorite, loading, showErrorNotificationBuilder])

  if (loading) {
    return (
      <SidebarButton {...cypressId('sidebar.favorite.button')}>
        <WaitSpinner />
        <Trans i18nKey={'common.loading'} />
      </SidebarButton>
    )
  }

  return (
    <SidebarButton
      icon={isFavorite ? IconStarFill : IconStar}
      hide={hide}
      onClick={onFavoriteClicked}
      className={className}
      {...cypressId('sidebar.favorite.button')}>
      <Trans i18nKey={`favorites.${isFavorite ? 'isFavorite' : 'isNotFavorite'}`} />
    </SidebarButton>
  )
}
