/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Module } from '@nestjs/common';

import { ExploreModule } from '../explore/explore.module';
import { NoteModule } from '../notes/note.module';
import { FavoritesService } from './favorites.service';

@Module({
  imports: [ExploreModule, NoteModule],
  providers: [FavoritesService],
  exports: [FavoritesService],
})
export class FavoritesModule {}
