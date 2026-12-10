/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* oxlint-disable */
const {
  FieldNameNote,
  FieldNameNoteNotificationDelivery,
  FieldNameNoteNotificationEvent,
  FieldNameNoteSubscription,
  FieldNameRevision,
  FieldNameUser,
  NoteNotificationDeliveryStatus,
  NoteSubscriptionChannel,
  TableNote,
  TableNoteNotificationDelivery,
  TableNoteNotificationEvent,
  TableNoteSubscription,
  TableRevision,
  TableUser,
} = require('@hedgedoc/database');

const up = async function (knex) {
  await knex.schema.createTable(TableNoteSubscription, (table) => {
    table.increments(FieldNameNoteSubscription.id).primary();
    table
      .integer(FieldNameNoteSubscription.noteId)
      .unsigned()
      .notNullable()
      .references(FieldNameNote.id)
      .inTable(TableNote)
      .onDelete('CASCADE');
    table
      .integer(FieldNameNoteSubscription.userId)
      .unsigned()
      .notNullable()
      .references(FieldNameUser.id)
      .inTable(TableUser)
      .onDelete('CASCADE');
    table
      .string(FieldNameNoteSubscription.channel)
      .notNullable()
      .checkIn([NoteSubscriptionChannel.EMAIL, NoteSubscriptionChannel.WEBHOOK]);
    table.text(FieldNameNoteSubscription.destination).notNullable();
    table.string(FieldNameNoteSubscription.destinationHash, 64).notNullable();
    table
      .timestamp(FieldNameNoteSubscription.createdAt, { useTz: false, precision: 3 })
      .notNullable();
    table.unique(
      [
        FieldNameNoteSubscription.userId,
        FieldNameNoteSubscription.noteId,
        FieldNameNoteSubscription.channel,
        FieldNameNoteSubscription.destinationHash,
      ],
      {
        indexName: 'idx_note_subscription_unique_destination',
        useConstraint: true,
      },
    );
    table.index([FieldNameNoteSubscription.noteId], 'idx_note_subscription_note_id');
    table.index([FieldNameNoteSubscription.userId], 'idx_note_subscription_user_id');
  });

  await knex.schema.createTable(TableNoteNotificationEvent, (table) => {
    table.increments(FieldNameNoteNotificationEvent.id).primary();
    table
      .uuid(FieldNameNoteNotificationEvent.revisionUuid)
      .notNullable()
      .references(FieldNameRevision.uuid)
      .inTable(TableRevision)
      .onDelete('CASCADE');
    table
      .integer(FieldNameNoteNotificationEvent.noteId)
      .unsigned()
      .notNullable()
      .references(FieldNameNote.id)
      .inTable(TableNote)
      .onDelete('CASCADE');
    table.text(FieldNameNoteNotificationEvent.modifierIds).notNullable();
    table
      .timestamp(FieldNameNoteNotificationEvent.modifiedAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table
      .timestamp(FieldNameNoteNotificationEvent.processedAt, {
        useTz: false,
        precision: 3,
      })
      .nullable();
    table
      .timestamp(FieldNameNoteNotificationEvent.createdAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table.index(
      [FieldNameNoteNotificationEvent.processedAt, FieldNameNoteNotificationEvent.id],
      'idx_note_notification_event_processing',
    );
    table.index(
      [FieldNameNoteNotificationEvent.noteId, FieldNameNoteNotificationEvent.id],
      'idx_note_notification_event_note_id',
    );
  });

  await knex.schema.createTable(TableNoteNotificationDelivery, (table) => {
    table.increments(FieldNameNoteNotificationDelivery.id).primary();
    table
      .integer(FieldNameNoteNotificationDelivery.subscriptionId)
      .unsigned()
      .nullable()
      .references(FieldNameNoteSubscription.id)
      .inTable(TableNoteSubscription)
      .onDelete('SET NULL');
    table
      .integer(FieldNameNoteNotificationDelivery.noteId)
      .unsigned()
      .notNullable()
      .references(FieldNameNote.id)
      .inTable(TableNote)
      .onDelete('CASCADE');
    table.string(FieldNameNoteNotificationDelivery.noteAlias).nullable();
    table
      .string(FieldNameNoteNotificationDelivery.channel)
      .notNullable()
      .checkIn([NoteSubscriptionChannel.EMAIL, NoteSubscriptionChannel.WEBHOOK]);
    table.text(FieldNameNoteNotificationDelivery.destination).notNullable();
    table
      .timestamp(FieldNameNoteNotificationDelivery.modifiedAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table.text(FieldNameNoteNotificationDelivery.modifierIds).notNullable();
    table.text(FieldNameNoteNotificationDelivery.eventIds).notNullable();
    table
      .string(FieldNameNoteNotificationDelivery.status)
      .notNullable()
      .checkIn([
        NoteNotificationDeliveryStatus.PENDING,
        NoteNotificationDeliveryStatus.SENT,
        NoteNotificationDeliveryStatus.FAILED,
      ]);
    table.integer(FieldNameNoteNotificationDelivery.attemptCount).unsigned().notNullable();
    table
      .timestamp(FieldNameNoteNotificationDelivery.lastAttemptAt, {
        useTz: false,
        precision: 3,
      })
      .nullable();
    table
      .timestamp(FieldNameNoteNotificationDelivery.nextAttemptAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table.text(FieldNameNoteNotificationDelivery.lastError).nullable();
    table
      .timestamp(FieldNameNoteNotificationDelivery.createdAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table
      .timestamp(FieldNameNoteNotificationDelivery.updatedAt, {
        useTz: false,
        precision: 3,
      })
      .notNullable();
    table.index(
      [
        FieldNameNoteNotificationDelivery.status,
        FieldNameNoteNotificationDelivery.nextAttemptAt,
        FieldNameNoteNotificationDelivery.id,
      ],
      'idx_note_notification_delivery_due',
    );
    table.index(
      [FieldNameNoteNotificationDelivery.subscriptionId, FieldNameNoteNotificationDelivery.id],
      'idx_note_notification_delivery_subscription_id',
    );
  });
};

const down = async function (knex) {
  await knex.schema.dropTableIfExists(TableNoteNotificationDelivery);
  await knex.schema.dropTableIfExists(TableNoteNotificationEvent);
  await knex.schema.dropTableIfExists(TableNoteSubscription);
};

module.exports = { up, down };
