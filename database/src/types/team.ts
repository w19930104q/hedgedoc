/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * Roles inside a team space.
 *
 * `ADMIN` maps to full control, `EDITOR` to write access and `VIEWER` to read-only access.
 */
export enum TeamRole {
  ADMIN = 'admin',
  EDITOR = 'editor',
  VIEWER = 'viewer',
}

/**
 * The storage location of a note. Personal notes remain owned by one user, while team notes
 * inherit access from the membership roles of the owning team.
 */
export enum NoteSpaceType {
  PERSONAL = 'personal',
  TEAM = 'team',
}

/**
 * A team is a shared workspace backed by a normal {@link Group}. The group keeps the
 * membership relation and is also used by the existing permission queries.
 */
export interface Team {
  /** The unique id of the team space */
  [FieldNameTeam.id]: number

  /** The id of the group that represents the team's membership */
  [FieldNameTeam.groupId]: number

  /** The id of the user who created the team and becomes its first administrator */
  [FieldNameTeam.createdBy]: number

  /** Timestamp when the team was created */
  [FieldNameTeam.createdAt]: string
}

export enum FieldNameTeam {
  id = 'id',
  groupId = 'group_id',
  createdBy = 'created_by',
  createdAt = 'created_at',
}

export const TableTeam = 'team'

export type TypeInsertTeam = Omit<Team, FieldNameTeam.id>
