'use client'
/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type { TeamSummaryInterface } from '@hedgedoc/commons'
import { NoteSpaceType, TeamRole } from '@hedgedoc/commons'
import React, { useState } from 'react'
import { Alert, Button, Dropdown, Form, Modal, Spinner } from 'react-bootstrap'
import { BoxArrowRight as IconMove } from 'react-bootstrap-icons'

import { getTeams, moveNoteSpace } from '../../../../api/teams'
import { UiIcon } from '../../../common/icons/ui-icon'

export interface MoveNoteMenuEntryProps {
  noteAlias: string
  isOwner: boolean
  onMoved?: () => void
}

const PERSONAL_DESTINATION = 'personal'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The document could not be moved.'
}

/**
 * Renders a menu entry and modal for moving a note between the user's personal space and a team.
 */
export const MoveNoteMenuEntry: React.FC<MoveNoteMenuEntryProps> = ({ noteAlias, isOwner, onMoved }) => {
  const [showModal, setShowModal] = useState(false)
  const [teams, setTeams] = useState<TeamSummaryInterface[]>([])
  const [destination, setDestination] = useState<string>(PERSONAL_DESTINATION)
  const [loadingTeams, setLoadingTeams] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadTeams = async (): Promise<void> => {
    setLoadingTeams(true)
    setError(null)
    try {
      setTeams(await getTeams())
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setLoadingTeams(false)
    }
  }

  const openModal = (): void => {
    setError(null)
    setShowModal(true)
    if (teams.length === 0) {
      void loadTeams()
    }
  }

  const closeModal = (): void => {
    if (!pending) {
      setShowModal(false)
    }
  }

  const handleMove = async (): Promise<void> => {
    setPending(true)
    setError(null)
    try {
      if (destination === PERSONAL_DESTINATION) {
        await moveNoteSpace(noteAlias, { space: NoteSpaceType.PERSONAL })
      } else {
        const teamId = Number(destination.replace('team:', ''))
        await moveNoteSpace(noteAlias, { space: NoteSpaceType.TEAM, teamId })
      }
      setShowModal(false)
      onMoved?.()
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Dropdown.Item
        onClick={() => {
          openModal()
        }}
        disabled={!isOwner}>
        <UiIcon icon={IconMove} className={'mx-2'} />
        Move to space
      </Dropdown.Item>
      <Modal show={showModal} onHide={closeModal} centered>
        <Modal.Header closeButton>
          <Modal.Title>Move document</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error !== null && <Alert variant={'danger'}>{error}</Alert>}
          <Form.Group>
            <Form.Label>Destination space</Form.Label>
            <Form.Select
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              disabled={pending || loadingTeams}>
              <option value={PERSONAL_DESTINATION}>Personal space</option>
              {teams.map((team) => (
                <option key={team.id} value={`team:${team.id}`} disabled={team.role === TeamRole.VIEWER}>
                  {team.displayName} ({team.role})
                </option>
              ))}
            </Form.Select>
            <Form.Text className={'text-muted'}>
              Moving to a team removes the document&apos;s old sharing rules and applies the team role permissions
              immediately.
            </Form.Text>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant={'secondary'} onClick={closeModal} disabled={pending}>
            Cancel
          </Button>
          <Button variant={'primary'} onClick={() => void handleMove()} disabled={pending || loadingTeams}>
            {pending ? <Spinner animation={'border'} size={'sm'} /> : 'Move'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  )
}
