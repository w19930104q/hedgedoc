/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { StarFill as IconStarFill } from 'react-bootstrap-icons'
import { Trans } from 'react-i18next'

import { UiIcon } from '../../common/icons/ui-icon'
import styles from './mode-link.module.css'

/**
 * Renders the link to the current user's personal favorite list.
 */
export const FavoritesLink: React.FC = () => {
  const path = usePathname()
  const isActive = path === '/favorites'

  const content = (
    <>
      <UiIcon icon={IconStarFill} className='me-1' />
      <Trans i18nKey='favorites.title' />
    </>
  )

  if (isActive) {
    return <span className={`${styles.link} ${styles.active}`}>{content}</span>
  }

  return (
    <Link href='/favorites' className={styles.link}>
      {content}
    </Link>
  )
}
