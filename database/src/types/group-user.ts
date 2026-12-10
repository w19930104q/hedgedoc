/*
 * SPDX-FileCopyrightText: 2025 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { TeamRole } from './team.js'

/**
 * Maps {@link User}s to {@link Group}s
 */
export interface GroupUser {
  /** The id of the {@link Group} a {@link User} is part of */
  [FieldNameGroupUser.groupId]: number

  /** The id of the {@link User} */
  [FieldNameGroupUser.userId]: number

  /** The role of the user in a team-backed group. Ordinary groups use the default role. */
  [FieldNameGroupUser.role]: TeamRole
}

export enum FieldNameGroupUser {
  groupId = 'group_id',
  userId = 'user_id',
  role = 'role',
}

export const TableGroupUser = 'group_user'

export const DefaultGroupUserRole = TeamRole.VIEWER
