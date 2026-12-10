'use client'
/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type {
  NoteExploreEntryInterface,
  TeamDetailInterface,
  TeamMemberInterface,
  TeamSummaryInterface
} from '@hedgedoc/commons'
import { TeamRole } from '@hedgedoc/commons'
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap'
import Link from 'next/link'

import {
  addTeamMember,
  createTeam,
  getTeam,
  getTeamNotes,
  getTeams,
  leaveTeam,
  removeTeamMember,
  updateTeamMemberRole
} from '../../api/teams'

const roleLabels: Record<TeamRole, string> = {
  [TeamRole.ADMIN]: 'Administrator',
  [TeamRole.EDITOR]: 'Editor',
  [TeamRole.VIEWER]: 'Viewer'
}

const roleBadgeVariants: Record<TeamRole, 'danger' | 'primary' | 'secondary'> = {
  [TeamRole.ADMIN]: 'danger',
  [TeamRole.EDITOR]: 'primary',
  [TeamRole.VIEWER]: 'secondary'
}

interface TeamActionError {
  message: string
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return (error as TeamActionError)?.message ?? 'Unexpected error'
}

export const TeamSpacesSection: React.FC = () => {
  const [teams, setTeams] = useState<TeamSummaryInterface[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null)
  const [team, setTeam] = useState<TeamDetailInterface | null>(null)
  const [notes, setNotes] = useState<NoteExploreEntryInterface[]>([])
  const [loadingTeams, setLoadingTeams] = useState(true)
  const [loadingTeam, setLoadingTeam] = useState(false)
  const [actionPending, setActionPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamDisplayName, setNewTeamDisplayName] = useState('')
  const [memberUsername, setMemberUsername] = useState('')
  const [memberRole, setMemberRole] = useState<TeamRole>(TeamRole.VIEWER)

  const loadTeams = useCallback(async (selectTeamId?: number) => {
    const loadedTeams = await getTeams()
    setTeams(loadedTeams)
    if (selectTeamId !== undefined) {
      setSelectedTeamId(selectTeamId)
    }
    return loadedTeams
  }, [])

  const openTeam = useCallback(async (teamId: number) => {
    setSelectedTeamId(teamId)
    setLoadingTeam(true)
    setError(null)
    try {
      const [teamDetail, teamNotes] = await Promise.all([getTeam(teamId), getTeamNotes(teamId)])
      setTeam(teamDetail)
      setNotes(teamNotes)
    } catch (caughtError) {
      setTeam(null)
      setNotes([])
      setError(getErrorMessage(caughtError))
    } finally {
      setLoadingTeam(false)
    }
  }, [])

  useEffect(() => {
    // Initial team loading is an external API synchronization and must run once on mount.
    // oxlint-disable-next-line react/set-state-in-effect
    loadTeams()
      .then(async (loadedTeams) => {
        if (loadedTeams.length > 0) {
          await openTeam(loadedTeams[0].id)
        }
      })
      .catch((caughtError: unknown) => {
        setError(getErrorMessage(caughtError))
      })
      .finally(() => {
        setLoadingTeams(false)
      })
  }, [loadTeams, openTeam])

  const handleCreateTeam = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setActionPending(true)
    setError(null)
    try {
      const createdTeam = await createTeam({
        name: newTeamName.trim(),
        displayName: newTeamDisplayName.trim() || newTeamName.trim()
      })
      setNewTeamName('')
      setNewTeamDisplayName('')
      await loadTeams(createdTeam.id)
      await openTeam(createdTeam.id)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setActionPending(false)
    }
  }

  const handleAddMember = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (team === null || memberUsername.trim() === '') {
      return
    }
    setActionPending(true)
    setError(null)
    try {
      const updatedTeam = await addTeamMember(team.id, {
        username: memberUsername.trim(),
        role: memberRole
      })
      setTeam(updatedTeam)
      setMemberUsername('')
      setMemberRole(TeamRole.VIEWER)
      await loadTeams(team.id)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setActionPending(false)
    }
  }

  const handleRoleChange = async (member: TeamMemberInterface, role: TeamRole): Promise<void> => {
    if (team === null) {
      return
    }
    setActionPending(true)
    setError(null)
    try {
      const updatedTeam = await updateTeamMemberRole(team.id, member.username ?? member.userId.toString(), {
        role
      })
      setTeam(updatedTeam)
      await loadTeams(team.id)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setActionPending(false)
    }
  }

  const handleRemoveMember = async (member: TeamMemberInterface): Promise<void> => {
    if (team === null || !window.confirm(`Remove ${member.displayName} from ${team.displayName}?`)) {
      return
    }
    setActionPending(true)
    setError(null)
    try {
      await removeTeamMember(team.id, member.username ?? member.userId.toString())
      const updatedTeam = await getTeam(team.id)
      setTeam(updatedTeam)
      await loadTeams(team.id)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setActionPending(false)
    }
  }

  const handleLeaveTeam = async (): Promise<void> => {
    if (team === null || !window.confirm(`Leave ${team.displayName}?`)) {
      return
    }
    setActionPending(true)
    setError(null)
    try {
      await leaveTeam(team.id)
      setTeam(null)
      setNotes([])
      setSelectedTeamId(null)
      const loadedTeams = await loadTeams()
      if (loadedTeams.length > 0) {
        await openTeam(loadedTeams[0].id)
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setActionPending(false)
    }
  }

  const isAdmin = team?.role === TeamRole.ADMIN

  return (
    <div className={'py-3'}>
      <div className={'d-flex justify-content-between align-items-center mb-3'}>
        <div>
          <h1 className={'h3 mb-1'}>Team spaces</h1>
          <p className={'text-muted mb-0'}>
            Teams share one document list. Administrators manage membership, editors write, viewers read.
          </p>
        </div>
        <Link href={'/explore/my'} className={'btn btn-outline-secondary'}>
          My notes
        </Link>
      </div>

      {error !== null && (
        <Alert variant={'danger'} dismissible onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Row className={'g-4'}>
        <Col lg={4} xl={3}>
          <Card className={'mb-4'}>
            <Card.Header>
              <strong>Create team</strong>
            </Card.Header>
            <Card.Body>
              <Form onSubmit={handleCreateTeam}>
                <Form.Group className={'mb-2'} controlId={'team-slug'}>
                  <Form.Label>Team slug</Form.Label>
                  <Form.Control
                    value={newTeamName}
                    onChange={(event) => setNewTeamName(event.target.value)}
                    placeholder={'product-team'}
                    pattern={'[a-z0-9][a-z0-9_-]*[a-z0-9]'}
                    minLength={3}
                    maxLength={64}
                    required
                    disabled={actionPending}
                  />
                  <Form.Text className={'text-muted'}>Used in API URLs and as the unique team name.</Form.Text>
                </Form.Group>
                <Form.Group className={'mb-3'} controlId={'team-display-name'}>
                  <Form.Label>Display name</Form.Label>
                  <Form.Control
                    value={newTeamDisplayName}
                    onChange={(event) => setNewTeamDisplayName(event.target.value)}
                    placeholder={'Product Team'}
                    maxLength={128}
                    required
                    disabled={actionPending}
                  />
                </Form.Group>
                <Button type={'submit'} disabled={actionPending || loadingTeams}>
                  {actionPending ? <Spinner animation={'border'} size={'sm'} /> : 'Create team'}
                </Button>
              </Form>
            </Card.Body>
          </Card>

          <Card>
            <Card.Header>
              <strong>My teams</strong>
            </Card.Header>
            <ListGroup teams={teams} selectedTeamId={selectedTeamId} onSelect={openTeam} />
          </Card>
        </Col>

        <Col lg={8} xl={9}>
          {loadingTeam && team === null ? (
            <div className={'text-center py-5'}>
              <Spinner animation={'border'} role={'status'} />
            </div>
          ) : team === null ? (
            <Card>
              <Card.Body className={'text-center text-muted py-5'}>
                {loadingTeams ? 'Loading teams…' : 'Create or select a team to open its shared document list.'}
              </Card.Body>
            </Card>
          ) : (
            <div className={'d-flex flex-column gap-4'}>
              <Card>
                <Card.Header className={'d-flex justify-content-between align-items-center gap-2'}>
                  <div>
                    <div className={'d-flex align-items-center gap-2'}>
                      <strong className={'fs-5'}>{team.displayName}</strong>
                      <Badge bg={roleBadgeVariants[team.role]}>{roleLabels[team.role]}</Badge>
                    </div>
                    <small className={'text-muted'}>/{team.name}</small>
                  </div>
                  <Button variant={'outline-danger'} size={'sm'} onClick={handleLeaveTeam} disabled={actionPending}>
                    Leave team
                  </Button>
                </Card.Header>
                <Card.Body>
                  {isAdmin && (
                    <Form onSubmit={handleAddMember} className={'row g-2 mb-4'}>
                      <Form.Group className={'col-md-5'} controlId={'member-username'}>
                        <Form.Label className={'visually-hidden'}>Username</Form.Label>
                        <Form.Control
                          value={memberUsername}
                          onChange={(event) => setMemberUsername(event.target.value)}
                          placeholder={'Username'}
                          autoComplete={'off'}
                          required
                          disabled={actionPending}
                        />
                      </Form.Group>
                      <Form.Group className={'col-md-3'} controlId={'member-role'}>
                        <Form.Label className={'visually-hidden'}>Role</Form.Label>
                        <Form.Select
                          value={memberRole}
                          onChange={(event) => setMemberRole(event.target.value as TeamRole)}
                          disabled={actionPending}>
                          <option value={TeamRole.VIEWER}>{roleLabels[TeamRole.VIEWER]}</option>
                          <option value={TeamRole.EDITOR}>{roleLabels[TeamRole.EDITOR]}</option>
                          <option value={TeamRole.ADMIN}>{roleLabels[TeamRole.ADMIN]}</option>
                        </Form.Select>
                      </Form.Group>
                      <div className={'col-md-4 d-grid'}>
                        <Button type={'submit'} disabled={actionPending}>
                          Add member
                        </Button>
                      </div>
                    </Form>
                  )}

                  <Table responsive bordered hover className={'mb-0 align-middle'}>
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th style={{ width: 180 }}>Role</th>
                        {isAdmin && <th style={{ width: 110 }}>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {team.members.map((member) => (
                        <tr key={member.userId}>
                          <td>
                            <div>{member.displayName}</div>
                            <small className={'text-muted'}>{member.username ?? `User ${member.userId}`}</small>
                          </td>
                          <td>
                            {isAdmin ? (
                              <Form.Select
                                size={'sm'}
                                value={member.role}
                                disabled={actionPending}
                                onChange={(event) => void handleRoleChange(member, event.target.value as TeamRole)}>
                                {Object.values(TeamRole).map((role) => (
                                  <option key={role} value={role}>
                                    {roleLabels[role]}
                                  </option>
                                ))}
                              </Form.Select>
                            ) : (
                              <Badge bg={roleBadgeVariants[member.role]}>{roleLabels[member.role]}</Badge>
                            )}
                          </td>
                          {isAdmin && (
                            <td>
                              <Button
                                variant={'outline-danger'}
                                size={'sm'}
                                disabled={actionPending}
                                onClick={() => void handleRemoveMember(member)}>
                                Remove
                              </Button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>

              <Card>
                <Card.Header>
                  <strong>Shared documents ({notes.length})</strong>
                </Card.Header>
                <Card.Body className={'p-0'}>
                  {notes.length === 0 ? (
                    <p className={'text-muted p-3 mb-0'}>No documents have been moved into this team yet.</p>
                  ) : (
                    <ul className={'list-group list-group-flush'}>
                      {notes.map((note) => (
                        <li key={note.primaryAlias} className={'list-group-item d-flex justify-content-between gap-3'}>
                          <Link href={`/n/${note.primaryAlias}`} className={'text-decoration-none fw-semibold'}>
                            {note.title !== '' ? note.title : note.primaryAlias}
                          </Link>
                          <small className={'text-muted text-nowrap'}>{note.owner ?? 'Team'}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card.Body>
              </Card>
            </div>
          )}
        </Col>
      </Row>
    </div>
  )
}

interface ListGroupProps {
  teams: TeamSummaryInterface[]
  selectedTeamId: number | null
  onSelect: (teamId: number) => void
}

const ListGroup: React.FC<ListGroupProps> = ({ teams, selectedTeamId, onSelect }) => {
  if (teams.length === 0) {
    return <Card.Body className={'text-muted'}>No teams yet.</Card.Body>
  }
  return (
    <div className={'list-group list-group-flush'}>
      {teams.map((teamSummary) => (
        <button
          key={teamSummary.id}
          type={'button'}
          className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center ${
            selectedTeamId === teamSummary.id ? 'active' : ''
          }`}
          onClick={() => onSelect(teamSummary.id)}>
          <span className={'text-start'}>
            <span className={'d-block fw-semibold'}>{teamSummary.displayName}</span>
            <small className={selectedTeamId === teamSummary.id ? 'text-white-50' : 'text-muted'}>
              {teamSummary.memberCount} member{teamSummary.memberCount === 1 ? '' : 's'}
            </small>
          </span>
          <Badge
            bg={selectedTeamId === teamSummary.id ? 'light' : roleBadgeVariants[teamSummary.role]}
            text={selectedTeamId === teamSummary.id ? 'dark' : undefined}>
            {roleLabels[teamSummary.role]}
          </Badge>
        </button>
      ))}
    </div>
  )
}
