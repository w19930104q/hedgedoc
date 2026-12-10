/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { SessionGuard } from '../../../auth/session.guard';
import {
  AddTeamMemberDto,
  CreateTeamDto,
  TeamDetailDto,
  TeamSummaryDto,
  UpdateTeamMemberRoleDto,
} from '../../../dtos/team.dto';
import { ConsoleLoggerService } from '../../../logger/console-logger.service';
import { TeamsService } from '../../../teams/teams.service';
import { OpenApi } from '../../utils/decorators/openapi.decorator';
import { RequestUserId } from '../../utils/decorators/request-user-id.decorator';

@UseGuards(SessionGuard)
@OpenApi(401, 403, 429)
@ApiTags('teams')
@Controller('teams')
export class TeamsController {
  constructor(
    private readonly logger: ConsoleLoggerService,
    private readonly teamsService: TeamsService,
  ) {
    this.logger.setContext(TeamsController.name);
  }

  @Get()
  @OpenApi(200)
  async listTeams(@RequestUserId() userId: number): Promise<TeamSummaryDto[]> {
    return await this.teamsService.listTeamsForUser(userId);
  }

  @Post()
  @OpenApi(201, 400, 409)
  async createTeam(
    @RequestUserId() userId: number,
    @Body() createTeamDto: CreateTeamDto,
  ): Promise<TeamDetailDto> {
    return await this.teamsService.createTeam(userId, createTeamDto);
  }

  @Get(':teamId')
  @OpenApi(200, 403, 404)
  async getTeam(
    @RequestUserId() userId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
  ): Promise<TeamDetailDto> {
    return await this.teamsService.getTeamDetail(teamId, userId);
  }

  @Post(':teamId/members')
  @HttpCode(200)
  @OpenApi(200, 400, 403, 404, 409)
  async addMember(
    @RequestUserId() userId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
    @Body() addTeamMemberDto: AddTeamMemberDto,
  ): Promise<TeamDetailDto> {
    return await this.teamsService.addMember(teamId, userId, addTeamMemberDto);
  }

  @Put(':teamId/members/:username/role')
  @OpenApi(200, 400, 403, 404, 409)
  async updateMemberRole(
    @RequestUserId() userId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
    @Param('username') username: string,
    @Body() updateTeamMemberRoleDto: UpdateTeamMemberRoleDto,
  ): Promise<TeamDetailDto> {
    return await this.teamsService.updateMemberRole(
      teamId,
      userId,
      username,
      updateTeamMemberRoleDto,
    );
  }

  @Delete(':teamId/members/:username')
  @HttpCode(204)
  @OpenApi(204, 400, 403, 404, 409)
  async removeMember(
    @RequestUserId() userId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
    @Param('username') username: string,
  ): Promise<void> {
    await this.teamsService.removeMember(teamId, userId, username);
  }

  @Post(':teamId/leave')
  @HttpCode(204)
  @OpenApi(204, 400, 403, 404)
  async leaveTeam(
    @RequestUserId() userId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
  ): Promise<void> {
    await this.teamsService.leaveTeam(teamId, userId);
  }
}
