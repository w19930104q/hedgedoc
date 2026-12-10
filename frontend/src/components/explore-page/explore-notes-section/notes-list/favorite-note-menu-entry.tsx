/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React, { useCallback } from 'react'
import { Star as IconStar, StarFill as IconStarFill } from 'react-bootstrap-icons'
import { Dropdown } from 'react-bootstrap'
import { Trans } from 'react-i18next'

import { UiIcon } from '../../../common/icons/ui-icon'
import { useUiNotifications } from '../../../notifications/ui-notification-boundary'
import { setNoteFavoriteStatus } from '../../../../redux/favorites/methods'

export interface FavoriteNoteMenuEntryProps {
  noteAlias: string
  isFavorite: boolean
}

/**
 * Renders a dropdown item that adds the note to or removes it from the
 * current user's personal favorite list.
 *
 * @param noteAlias The primary alias of the note
 * @param isFavorite Whether the note is currently in the favorite list
 */
export const FavoriteNoteMenuEntry: React.FC<FavoriteNoteMenuEntryProps> = ({
  noteAlias,
  isFavorite
}) => {
  const { showErrorNotificationBuilder } = useUiNotifications()

  const onClickFavorite = useCallback(() => {
    setNoteFavoriteStatus(noteAlias, !isFavorite).catch(
      showErrorNotificationBuilder(`favorites.${isFavorite ? 'removeError' : 'addError'}`, {
        name: noteAlias
      })
    )
  }, [noteAlias, isFavorite, showErrorNotificationBuilder])

  return (
    <Dropdown.Item onClick={onClickFavorite}>
      <UiIcon icon={isFavorite ? IconStarFill : IconStar} className='mx-2' />
      <Trans i18nKey={`favorites.${isFavorite ? 'remove' : 'add'}`} />
    </Dropdown.Item>
  )
}
