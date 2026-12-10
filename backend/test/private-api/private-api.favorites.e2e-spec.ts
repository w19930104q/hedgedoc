/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import request from 'supertest';

import { PRIVATE_API_PREFIX } from '../../src/app.module';
import { noteAlias1, noteAlias2, noteAlias4, TestSetup, TestSetupBuilder } from '../test-setup';
import { setupAgent } from './utils/setup-agent';

describe('Favorites', () => {
  let testSetup: TestSetup;
  let agentNotLoggedIn: request.SuperAgentTest;
  let agentUser1: request.SuperAgentTest;
  let agentUser2: request.SuperAgentTest;

  beforeEach(async () => {
    testSetup = await TestSetupBuilder.create().withUsers().withNotes().build();
    await testSetup.init();

    [agentNotLoggedIn, , agentUser1, agentUser2] = await setupAgent(testSetup);
  });

  afterEach(async () => {
    await testSetup.cleanup();
  });

  describe(`GET ${PRIVATE_API_PREFIX}/favorites`, () => {
    it('returns an empty list for a new user', async () => {
      const response = await agentUser1
        .get(`${PRIVATE_API_PREFIX}/favorites`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it('requires an active session', async () => {
      await agentNotLoggedIn.get(`${PRIVATE_API_PREFIX}/favorites`).expect(401);
    });
  });

  describe(`PUT ${PRIVATE_API_PREFIX}/favorites/:noteAlias`, () => {
    it('adds a note to the personal list and orders entries by favorite time', async () => {
      const firstFavorite = await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias2}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(firstFavorite.body.primaryAlias).toEqual(noteAlias2);
      expect(firstFavorite.body.favoritedAt).toEqual(expect.any(String));

      // Ensure the second favorite gets a later millisecond timestamp.
      await new Promise((resolve) => setTimeout(resolve, 15));

      await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(200);

      const response = await agentUser1
        .get(`${PRIVATE_API_PREFIX}/favorites`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body).toHaveLength(2);
      expect(response.body[0].primaryAlias).toEqual(noteAlias1);
      expect(response.body[1].primaryAlias).toEqual(noteAlias2);
      expect(new Date(response.body[0].favoritedAt).getTime()).toBeGreaterThan(
        new Date(response.body[1].favoritedAt).getTime(),
      );
    });

    it('keeps favorites personal to each user', async () => {
      await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias2}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(200);

      const user2Favorites = await agentUser2.get(`${PRIVATE_API_PREFIX}/favorites`).expect(200);
      expect(user2Favorites.body).toEqual([]);

      await agentUser2
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(200);

      const user1Favorites = await agentUser1.get(`${PRIVATE_API_PREFIX}/favorites`).expect(200);
      const user2FavoritesAfter = await agentUser2
        .get(`${PRIVATE_API_PREFIX}/favorites`)
        .expect(200);

      expect(
        user1Favorites.body.map((note: { primaryAlias: string }) => note.primaryAlias),
      ).toEqual([noteAlias2]);
      expect(
        user2FavoritesAfter.body.map((note: { primaryAlias: string }) => note.primaryAlias),
      ).toEqual([noteAlias1]);
    });

    it('removes a favorite when isFavorite is false', async () => {
      await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(200);

      const response = await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: false })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body).toBeNull();

      const favorites = await agentUser1.get(`${PRIVATE_API_PREFIX}/favorites`).expect(200);
      expect(favorites.body).toEqual([]);
    });

    it('returns 404 for an unknown note alias', async () => {
      await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/does-not-exist`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(404);
    });

    it('returns 403 for a forbidden alias', async () => {
      const forbiddenAlias = testSetup.configService.get('noteConfig').forbiddenAliases[0];
      await agentUser1
        .put(`${PRIVATE_API_PREFIX}/favorites/${forbiddenAlias}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(403);
    });

    it('returns 403 when the user has no read permission on the note', async () => {
      await agentUser2
        .put(`${PRIVATE_API_PREFIX}/favorites/${noteAlias4}`)
        .set('Content-Type', 'application/json')
        .send({ isFavorite: true })
        .expect(403);
    });
  });

  describe(`POST and DELETE ${PRIVATE_API_PREFIX}/favorites/:noteAlias`, () => {
    it('supports explicit add and remove routes', async () => {
      const addResponse = await agentUser1
        .post(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`)
        .expect('Content-Type', /json/)
        .expect(201);
      expect(addResponse.body.primaryAlias).toEqual(noteAlias1);

      await agentUser1.delete(`${PRIVATE_API_PREFIX}/favorites/${noteAlias1}`).expect(204);

      const favorites = await agentUser1.get(`${PRIVATE_API_PREFIX}/favorites`).expect(200);
      expect(favorites.body).toEqual([]);
    });
  });

  describe('concurrent operations on the same note', () => {
    it('makes the last invoked operation win for favorite followed by unfavorite', async () => {
      const userId = testSetup.userIds[0];
      const results = await Promise.all([
        testSetup.favoritesService.setStatusByAlias(userId, noteAlias1, true),
        testSetup.favoritesService.setStatusByAlias(userId, noteAlias1, false),
      ]);

      expect(results[0]?.primaryAlias).toEqual(noteAlias1);
      expect(results[1]).toBeNull();

      const favorites = await testSetup.favoritesService.getFavoriteNotes(userId);
      expect(favorites.map((note) => note.primaryAlias)).toEqual([]);
    });

    it('makes the last invoked operation win for unfavorite followed by favorite', async () => {
      const userId = testSetup.userIds[0];
      await Promise.all([
        testSetup.favoritesService.setStatusByAlias(userId, noteAlias1, false),
        testSetup.favoritesService.setStatusByAlias(userId, noteAlias1, true),
      ]);

      const favorites = await testSetup.favoritesService.getFavoriteNotes(userId);
      expect(favorites.map((note) => note.primaryAlias)).toEqual([noteAlias1]);
    });
  });
});
