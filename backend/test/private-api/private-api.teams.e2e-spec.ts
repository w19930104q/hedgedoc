/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { PermissionLevel } from '@hedgedoc/commons';
import request from 'supertest';

import { PRIVATE_API_PREFIX } from '../../src/app.module';
import { createDefaultMockNoteConfig } from '../../src/config/mock/note.config.mock';
import { NoteConfig } from '../../src/config/note.config';
import {
  noteAlias1,
  noteAlias2,
  password3,
  TestSetup,
  TestSetupBuilder,
  username1,
  username2,
  username3,
} from '../test-setup';
import { extendAgentWithCsrf, setupAgent } from './utils/setup-agent';

describe('Team spaces', () => {
  let testSetup: TestSetup;
  let noteConfigMock: NoteConfig;

  let agentGuest: request.SuperAgentTest;
  let agentUser1: request.SuperAgentTest;
  let agentUser2: request.SuperAgentTest;
  let agentUser3: request.SuperAgentTest;

  const teamSlug = 'platform-team';
  const teamDisplayName = 'Platform Team';

  beforeEach(async () => {
    noteConfigMock = createDefaultMockNoteConfig();

    testSetup = await TestSetupBuilder.create({ noteConfigMock }).withUsers().withNotes().build();

    // The fixture creates standard default ACLs first. Close personal-space defaults before
    // the scenario so moving a team document back does not re-grant all logged-in users.
    noteConfigMock.permissions.default.everyone = PermissionLevel.DENY;
    noteConfigMock.permissions.default.loggedIn = PermissionLevel.DENY;

    await testSetup.init();

    const agents = await setupAgent(testSetup);
    agentGuest = agents[1];
    agentUser1 = agents[2];
    agentUser2 = agents[3];

    const originalAgentUser3 = request.agent(testSetup.app.getHttpServer());
    agentUser3 = await extendAgentWithCsrf(originalAgentUser3);
    await agentUser3
      .post(`${PRIVATE_API_PREFIX}/auth/local/login`)
      .send({ username: username3, password: password3 })
      .expect(201);
  });

  afterEach(async () => {
    await testSetup.cleanup();
  });

  it('creates a team, enforces roles, moves notes and applies membership changes immediately', async () => {
    const createTeamResponse = await agentUser1
      .post(`${PRIVATE_API_PREFIX}/teams`)
      .send({ name: teamSlug, displayName: teamDisplayName })
      .expect(201);

    const teamId = createTeamResponse.body.id as number;
    expect(createTeamResponse.body).toMatchObject({
      id: teamId,
      name: teamSlug,
      displayName: teamDisplayName,
      role: 'admin',
      memberCount: 1,
    });
    expect(createTeamResponse.body.members).toEqual([
      {
        userId: testSetup.userIds[0],
        username: username1,
        displayName: 'Test User 1',
        role: 'admin',
      },
    ]);

    const listTeamsResponse = await agentUser1.get(`${PRIVATE_API_PREFIX}/teams`).expect(200);
    expect(listTeamsResponse.body).toHaveLength(1);
    expect(listTeamsResponse.body[0]).toMatchObject({
      id: teamId,
      name: teamSlug,
      displayName: teamDisplayName,
      role: 'admin',
      memberCount: 1,
    });

    await agentUser2.get(`${PRIVATE_API_PREFIX}/teams/${teamId}`).expect(403);
    await agentGuest.get(`${PRIVATE_API_PREFIX}/teams/${teamId}`).expect(403);

    const addViewerResponse = await agentUser1
      .post(`${PRIVATE_API_PREFIX}/teams/${teamId}/members`)
      .send({ username: username2, role: 'viewer' })
      .expect(200);
    expect(addViewerResponse.body.memberCount).toBe(2);
    expect(addViewerResponse.body.members).toContainEqual({
      userId: testSetup.userIds[1],
      username: username2,
      displayName: 'Test User 2',
      role: 'viewer',
    });

    await agentUser1
      .post(`${PRIVATE_API_PREFIX}/teams/${teamId}/members`)
      .send({ username: username3, role: 'editor' })
      .expect(200);

    const note1Id = testSetup.ownedNoteIds[0];
    const moveNote1Response = await agentUser1
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/space`)
      .send({ space: 'team', teamId })
      .expect(200);
    expect(moveNote1Response.body.space).toBe('team');
    expect(moveNote1Response.body.teamId).toBe(teamId);

    await agentUser2.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata`).expect(200);
    await agentUser2.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}`).expect(200);
    await agentUser3.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata`).expect(200);
    await agentGuest.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata`).expect(403);

    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[1], note1Id),
    ).toBe(PermissionLevel.READ);
    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[2], note1Id),
    ).toBe(PermissionLevel.WRITE);

    const teamNotesResponse = await agentUser2
      .get(`${PRIVATE_API_PREFIX}/explore/teams/${teamId}`)
      .expect(200);
    expect(
      teamNotesResponse.body.map((note: { primaryAlias: string }) => note.primaryAlias),
    ).toEqual([noteAlias1]);

    // Read-only and editor roles do not get administrative permission endpoints.
    await agentUser2
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata/permissions/visibility`)
      .send({ publiclyVisible: true })
      .expect(403);
    await agentUser3
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata/permissions/visibility`)
      .send({ publiclyVisible: true })
      .expect(403);

    // A viewer cannot add their own personal document to the shared team list.
    await agentUser2
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias2}/space`)
      .send({ space: 'team', teamId })
      .expect(403);

    // Promoting the member takes effect on the next authorization check.
    await agentUser1
      .put(`${PRIVATE_API_PREFIX}/teams/${teamId}/members/${username2}/role`)
      .send({ role: 'editor' })
      .expect(200);
    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[1], note1Id),
    ).toBe(PermissionLevel.WRITE);

    const moveNote2Response = await agentUser2
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias2}/space`)
      .send({ space: 'team', teamId })
      .expect(200);
    expect(moveNote2Response.body.space).toBe('team');
    expect(moveNote2Response.body.teamId).toBe(teamId);

    const teamNotesAfterMoveResponse = await agentUser3
      .get(`${PRIVATE_API_PREFIX}/explore/teams/${teamId}`)
      .expect(200);
    expect(
      teamNotesAfterMoveResponse.body.map((note: { primaryAlias: string }) => note.primaryAlias),
    ).toEqual(expect.arrayContaining([noteAlias1, noteAlias2]));

    // Demoting and removing a member is immediately reflected by the permission service and API.
    await agentUser1
      .put(`${PRIVATE_API_PREFIX}/teams/${teamId}/members/${username2}/role`)
      .send({ role: 'viewer' })
      .expect(200);
    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[1], note1Id),
    ).toBe(PermissionLevel.READ);

    await agentUser1
      .delete(`${PRIVATE_API_PREFIX}/teams/${teamId}/members/${username2}`)
      .expect(204);
    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[1], note1Id),
    ).toBe(PermissionLevel.DENY);
    await agentUser2.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata`).expect(403);
    await agentUser2.get(`${PRIVATE_API_PREFIX}/explore/teams/${teamId}`).expect(403);

    // Editors cannot manage membership.
    await agentUser3
      .post(`${PRIVATE_API_PREFIX}/teams/${teamId}/members`)
      .send({ username: username1, role: 'viewer' })
      .expect(403);

    // The last administrator cannot be removed or demoted.
    await agentUser1
      .delete(`${PRIVATE_API_PREFIX}/teams/${teamId}/members/${username1}`)
      .expect(400);
    await agentUser1
      .put(`${PRIVATE_API_PREFIX}/teams/${teamId}/members/${username1}/role`)
      .send({ role: 'viewer' })
      .expect(400);

    // Moving a document back to personal space removes team authorization.
    const moveBackResponse = await agentUser1
      .put(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/space`)
      .send({ space: 'personal' })
      .expect(200);
    expect(moveBackResponse.body).toMatchObject({ space: 'personal', teamId: null });
    expect(
      await testSetup.permissionsService.determinePermission(testSetup.userIds[2], note1Id),
    ).toBe(PermissionLevel.DENY);
    await agentUser3.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias1}/metadata`).expect(403);
    await agentUser3.get(`${PRIVATE_API_PREFIX}/notes/${noteAlias2}/metadata`).expect(200);

    const finalTeamNotesResponse = await agentUser3
      .get(`${PRIVATE_API_PREFIX}/explore/teams/${teamId}`)
      .expect(200);
    expect(
      finalTeamNotesResponse.body.map((note: { primaryAlias: string }) => note.primaryAlias),
    ).toEqual([noteAlias2]);
  });

  it('rejects duplicate team slugs', async () => {
    await agentUser1
      .post(`${PRIVATE_API_PREFIX}/teams`)
      .send({ name: teamSlug, displayName: teamDisplayName })
      .expect(201);
    await agentUser1
      .post(`${PRIVATE_API_PREFIX}/teams`)
      .send({ name: teamSlug, displayName: 'Another Name' })
      .expect(409);
  });
});
