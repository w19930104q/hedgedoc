/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Body, Controller, Delete, Get, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';

import {
  CreateNoteSubscriptionDto,
  NoteSubscriptionDto,
} from '../../../dtos/note-subscription.dto';
import { ConsoleLoggerService } from '../../../logger/console-logger.service';
import { NoteSubscriptionService } from '../../../notifications/note-subscription.service';
import { PermissionLevel } from '@hedgedoc/commons';
import { PermissionsGuard } from '../../../permissions/permissions.guard';
import { RequirePermission } from '../../../permissions/require-permission.decorator';
import { OpenApi } from '../../utils/decorators/openapi.decorator';
import { RequestNoteId } from '../../utils/decorators/request-note-id.decorator';
import { RequestUserId } from '../../utils/decorators/request-user-id.decorator';
import { ApiTokenGuard } from '../../utils/guards/api-token.guard';
import { GetNoteIdInterceptor } from '../../utils/interceptors/get-note-id.interceptor';

@UseGuards(ApiTokenGuard, PermissionsGuard)
@OpenApi(401, 403, 429)
@ApiTags('note subscriptions')
@ApiSecurity('token')
@Controller()
export class NoteSubscriptionsController {
  constructor(
    private readonly logger: ConsoleLoggerService,
    private readonly subscriptionService: NoteSubscriptionService,
  ) {
    this.logger.setContext(NoteSubscriptionsController.name);
  }

  @Get('me/subscriptions')
  @OpenApi(200)
  async list(@RequestUserId() userId: number): Promise<NoteSubscriptionDto[]> {
    return await this.subscriptionService.listForUser(userId);
  }

  @Post('notes/:noteAlias/subscriptions')
  @UseInterceptors(GetNoteIdInterceptor)
  @RequirePermission(PermissionLevel.READ)
  @OpenApi(201, 404, 409)
  async create(
    @RequestUserId() userId: number,
    @RequestNoteId() noteId: number,
    @Body() body: CreateNoteSubscriptionDto,
  ): Promise<NoteSubscriptionDto> {
    return await this.subscriptionService.subscribe(userId, noteId, body.channel, body.destination);
  }

  @Delete('notes/:noteAlias/subscriptions')
  @UseInterceptors(GetNoteIdInterceptor)
  @RequirePermission(PermissionLevel.READ)
  @OpenApi(204, 404)
  async remove(
    @RequestUserId() userId: number,
    @RequestNoteId() noteId: number,
    @Body() body: CreateNoteSubscriptionDto,
  ): Promise<void> {
    await this.subscriptionService.unsubscribe(userId, noteId, body.channel, body.destination);
  }
}
