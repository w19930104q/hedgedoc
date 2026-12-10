/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  AddTeamMemberSchema,
  CreateTeamSchema,
  TeamDetailSchema,
  TeamSummarySchema,
  UpdateTeamMemberRoleSchema,
} from '@hedgedoc/commons';
import { createZodDto } from 'nestjs-zod';

export class CreateTeamDto extends createZodDto(CreateTeamSchema) {}

export class TeamSummaryDto extends createZodDto(TeamSummarySchema) {}

export class TeamDetailDto extends createZodDto(TeamDetailSchema) {}

export class AddTeamMemberDto extends createZodDto(AddTeamMemberSchema) {}

export class UpdateTeamMemberRoleDto extends createZodDto(UpdateTeamMemberRoleSchema) {}
