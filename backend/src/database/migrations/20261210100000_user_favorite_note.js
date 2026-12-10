/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* oxlint-disable */
const {
  FieldNameNote,
  FieldNameUser,
  FieldNameUserFavoriteNote,
  TableNote,
  TableUser,
  TableUserFavoriteNote,
} = require('@hedgedoc/database');

const up = async function (knex) {
  // Create user_favorite_note table
  await knex.schema.createTable(TableUserFavoriteNote, (table) => {
    table
      .integer(FieldNameUserFavoriteNote.userId)
      .unsigned()
      .notNullable()
      .references(FieldNameUser.id)
      .inTable(TableUser)
      .onDelete('CASCADE');
    table
      .integer(FieldNameUserFavoriteNote.noteId)
      .unsigned()
      .notNullable()
      .references(FieldNameNote.id)
      .inTable(TableNote)
      .onDelete('CASCADE');
    table
      .timestamp(FieldNameUserFavoriteNote.favoritedAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();

    table.primary([FieldNameUserFavoriteNote.userId, FieldNameUserFavoriteNote.noteId]);
    table.index(
      [FieldNameUserFavoriteNote.userId, FieldNameUserFavoriteNote.favoritedAt],
      'idx_user_favorite_note_user_id_favorited_at',
    );
    table.index([FieldNameUserFavoriteNote.noteId], 'idx_user_favorite_note_note_id');
  });
};

const down = async function (knex) {
  await knex.schema.dropTableIfExists(TableUserFavoriteNote);
};

module.exports = {
  up,
  down,
};
