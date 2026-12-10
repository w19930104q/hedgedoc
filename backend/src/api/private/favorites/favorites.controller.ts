/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { NoteFavoriteEntrySchema } from '@hedgedoc/commons';
import { Body, Controller, Delete, Get, Param, Post, Put, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';

import { SessionGuard } from '../../../auth/session.guard';
import { NoteFavoriteEntryDto } from '../../../dtos/note-favorite-entry.dto';
import { NoteFavoriteStatusDto } from '../../../dtos/note-favorite-status.dto';
import { FavoritesService } from '../../../favorites/favorites.service';
import { OpenApi } from '../../utils/decorators/openapi.decorator';
import { RequestUserId } from '../../utils/decorators/request-user-id.decorator';

@UseGuards(SessionGuard)
@OpenApi(401, 403, 429)
@ApiTags('favorites')
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  @OpenApi({ code: 200, isArray: true, schema: NoteFavoriteEntrySchema })
  getMyFavorites(@RequestUserId() userId: number): Promise<NoteFavoriteEntryDto[]> {
    return this.favoritesService.getFavoriteNotes(userId);
  }

  @Put(':noteAlias')
  @OpenApi(200, 400, 403, 404)
  async setFavoriteStatus(
    @RequestUserId() userId: number,
    @Param('noteAlias') noteAlias: string,
    @Body() noteFavoriteStatusDto: NoteFavoriteStatusDto,
    @Res() res: FastifyReply,
  ): Promise<NoteFavoriteEntryDto | null> {
    const entry = await this.favoritesService.setStatusByAlias(
      userId,
      noteAlias,
      noteFavoriteStatusDto.isFavorite,
    );

    // Send the response manually so `null` can be serialized for unfavorite operations.
    // https://github.com/nestjs/nest/issues/10415
    res.header('Content-Type', 'application/json; charset=utf-8');
    if (entry === null) {
      res.send('null');
      return null;
    }
    res.send(JSON.stringify(entry));
    return entry;
  }

  @Post(':noteAlias')
  @OpenApi(201, 400, 403, 404)
  addFavorite(
    @RequestUserId() userId: number,
    @Param('noteAlias') noteAlias: string,
  ): Promise<NoteFavoriteEntryDto> {
    return this.favoritesService.addByAlias(userId, noteAlias);
  }

  @Delete(':noteAlias')
  @OpenApi(204, 403, 404)
  async removeFavorite(
    @RequestUserId() userId: number,
    @Param('noteAlias') noteAlias: string,
  ): Promise<void> {
    await this.favoritesService.removeByAlias(userId, noteAlias);
  }
}
