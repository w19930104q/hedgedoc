/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module';
import { TeamsService } from './teams.service';

@Module({
  imports: [UsersModule],
  providers: [TeamsService],
  exports: [TeamsService],
})
export class TeamsModule {}
