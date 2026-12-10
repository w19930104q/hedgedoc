/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { z } from 'zod'

import { NoteSpaceType, TeamRole } from './team-role.enum.js'

export const TeamRoleSchema = z.nativeEnum(TeamRole)

export const NoteSpaceTypeSchema = z.nativeEnum(NoteSpaceType)

export const CreateTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/, 'Team name must be a lowercase slug'),
    displayName: z.string().trim().min(1).max(128),
  })
  .describe('Request to create a team space')

export type CreateTeamInterface = z.infer<typeof CreateTeamSchema>

export const TeamMemberSchema = z
  .object({
    userId: z.number().int().positive(),
    username: z.string().nullable(),
    displayName: z.string(),
    role: TeamRoleSchema,
  })
  .describe('A member of a team and their role')

export type TeamMemberInterface = z.infer<typeof TeamMemberSchema>

export const TeamSummarySchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string(),
    displayName: z.string(),
    role: TeamRoleSchema.describe("The requesting user's role in the team"),
    memberCount: z.number().int().nonnegative(),
    createdAt: z.string().datetime({ offset: false }),
  })
  .describe('Summary of a team space')

export type TeamSummaryInterface = z.infer<typeof TeamSummarySchema>

export const TeamDetailSchema = TeamSummarySchema.extend({
  members: z.array(TeamMemberSchema),
}).describe('Detailed team space including its members')

export type TeamDetailInterface = z.infer<typeof TeamDetailSchema>

export const AddTeamMemberSchema = z
  .object({
    username: z.string().min(1).max(255),
    role: TeamRoleSchema.default(TeamRole.VIEWER),
  })
  .describe('Request to add a registered user to a team')

export type AddTeamMemberInterface = z.infer<typeof AddTeamMemberSchema>

export const UpdateTeamMemberRoleSchema = z
  .object({
    role: TeamRoleSchema,
  })
  .describe("Request to change a team member's role")

export type UpdateTeamMemberRoleInterface = z.infer<typeof UpdateTeamMemberRoleSchema>

export const MoveNoteToPersonalSpaceSchema = z
  .object({
    space: z.literal(NoteSpaceType.PERSONAL),
  })
  .describe("Move a note to the requesting user's personal space")

export const MoveNoteToTeamSpaceSchema = z
  .object({
    space: z.literal(NoteSpaceType.TEAM),
    teamId: z.number().int().positive(),
  })
  .describe('Move a note into a team space')

export const MoveNoteSpaceSchema = z
  .discriminatedUnion('space', [MoveNoteToPersonalSpaceSchema, MoveNoteToTeamSpaceSchema])
  .describe('Request to move a note between personal and team spaces')

export type MoveNoteSpaceInterface = z.infer<typeof MoveNoteSpaceSchema>
