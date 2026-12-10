/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* oxlint-disable */
const {
  DefaultGroupUserRole,
  FieldNameGroupUser,
  FieldNameNote,
  FieldNameTeam,
  NoteSpaceType,
  TableGroupUser,
  TableNote,
  TableTeam,
  TableUser,
  TableGroup,
  FieldNameUser,
  FieldNameGroup,
} = require('@hedgedoc/database');

const up = async function (knex) {
  // Team membership roles are stored on the existing group-user relation.
  await knex.schema.alterTable(TableGroupUser, (table) => {
    table.string(FieldNameGroupUser.role).notNullable().defaultTo(DefaultGroupUserRole);
  });

  // A team is a metadata record attached to the group that owns its membership.
  await knex.schema.createTable(TableTeam, (table) => {
    table.increments(FieldNameTeam.id).primary();
    table
      .integer(FieldNameTeam.groupId)
      .unsigned()
      .notNullable()
      .unique()
      .references(FieldNameGroup.id)
      .inTable(TableGroup)
      .onDelete('CASCADE');
    table
      .integer(FieldNameTeam.createdBy)
      .unsigned()
      .notNullable()
      .references(FieldNameUser.id)
      .inTable(TableUser)
      .onDelete('CASCADE');
    table.timestamp(FieldNameTeam.createdAt, { useTz: false, precision: 3 }).notNullable();
    table.index([FieldNameTeam.groupId], 'idx_team_group_id');
    table.index([FieldNameTeam.createdBy], 'idx_team_created_by');
  });

  // Notes keep their historical owner for audit/metadata, but team notes are authorized
  // through the role of the current user in the note's team.
  await knex.schema.alterTable(TableNote, (table) => {
    table.string(FieldNameNote.spaceType).notNullable().defaultTo(NoteSpaceType.PERSONAL);
    table
      .integer(FieldNameNote.teamId)
      .unsigned()
      .nullable()
      .references(FieldNameTeam.id)
      .inTable(TableTeam)
      .onDelete('SET NULL');
    table.index([FieldNameNote.teamId], 'idx_note_team_id');
    table.index([FieldNameNote.spaceType], 'idx_note_space_type');
  });
};

const down = async function (knex) {
  await knex.schema.alterTable(TableNote, (table) => {
    table.dropIndex([FieldNameNote.teamId], 'idx_note_team_id');
    table.dropIndex([FieldNameNote.spaceType], 'idx_note_space_type');
    table.dropColumn(FieldNameNote.teamId);
    table.dropColumn(FieldNameNote.spaceType);
  });
  await knex.schema.dropTableIfExists(TableTeam);
  await knex.schema.alterTable(TableGroupUser, (table) => {
    table.dropColumn(FieldNameGroupUser.role);
  });
};

module.exports = {
  up,
  down,
};
