/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type {
  AddTeamMemberInterface,
  CreateTeamInterface,
  MoveNoteSpaceInterface,
  NoteExploreEntryInterface,
  NoteMetadataInterface,
  TeamDetailInterface,
  TeamSummaryInterface,
  UpdateTeamMemberRoleInterface
} from '@hedgedoc/commons'

import { DeleteApiRequestBuilder } from '../common/api-request-builder/delete-api-request-builder'
import { GetApiRequestBuilder } from '../common/api-request-builder/get-api-request-builder'
import { PostApiRequestBuilder } from '../common/api-request-builder/post-api-request-builder'
import { PutApiRequestBuilder } from '../common/api-request-builder/put-api-request-builder'

export const getTeams = async (): Promise<TeamSummaryInterface[]> => {
  const response = await new GetApiRequestBuilder<TeamSummaryInterface[]>('teams').sendRequest()
  return response.asParsedJsonObject()
}

export const createTeam = async (body: CreateTeamInterface): Promise<TeamDetailInterface> => {
  const response = await new PostApiRequestBuilder<TeamDetailInterface, CreateTeamInterface>('teams')
    .withJsonBody(body)
    .sendRequest()
  return response.asParsedJsonObject()
}

export const getTeam = async (teamId: number): Promise<TeamDetailInterface> => {
  const response = await new GetApiRequestBuilder<TeamDetailInterface>(`teams/${teamId}`).sendRequest()
  return response.asParsedJsonObject()
}

export const getTeamNotes = async (teamId: number): Promise<NoteExploreEntryInterface[]> => {
  const response = await new GetApiRequestBuilder<NoteExploreEntryInterface[]>(
    `explore/teams/${teamId}?page=1`
  ).sendRequest()
  return response.asParsedJsonObject()
}

export const addTeamMember = async (teamId: number, body: AddTeamMemberInterface): Promise<TeamDetailInterface> => {
  const response = await new PostApiRequestBuilder<TeamDetailInterface, AddTeamMemberInterface>(
    `teams/${teamId}/members`
  )
    .withJsonBody(body)
    .sendRequest()
  return response.asParsedJsonObject()
}

export const updateTeamMemberRole = async (
  teamId: number,
  username: string,
  body: UpdateTeamMemberRoleInterface
): Promise<TeamDetailInterface> => {
  const response = await new PutApiRequestBuilder<TeamDetailInterface, UpdateTeamMemberRoleInterface>(
    `teams/${teamId}/members/${encodeURIComponent(username)}/role`
  )
    .withJsonBody(body)
    .sendRequest()
  return response.asParsedJsonObject()
}

export const removeTeamMember = async (teamId: number, username: string): Promise<void> => {
  await new DeleteApiRequestBuilder<void>(`teams/${teamId}/members/${encodeURIComponent(username)}`).sendRequest()
}

export const leaveTeam = async (teamId: number): Promise<void> => {
  await new PostApiRequestBuilder<void, never>(`teams/${teamId}/leave`).sendRequest()
}

export const moveNoteSpace = async (
  noteAlias: string,
  body: MoveNoteSpaceInterface
): Promise<NoteMetadataInterface> => {
  const response = await new PutApiRequestBuilder<NoteMetadataInterface, MoveNoteSpaceInterface>(
    `notes/${encodeURIComponent(noteAlias)}/space`
  )
    .withJsonBody(body)
    .sendRequest()
  return response.asParsedJsonObject()
}
