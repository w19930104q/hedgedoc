/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { describe, expect, it } from '@jest/globals';
import {
  FieldNameNoteNotificationDelivery,
  FieldNameNoteNotificationEvent,
  FieldNameNoteSubscription,
  NoteNotificationDelivery,
  NoteNotificationEvent,
  NoteSubscription,
  NoteSubscriptionChannel,
} from '@hedgedoc/database';
import { Mock } from 'ts-mockery';

import {
  buildNotificationDeliveryRow,
  mergeEventsIntoDelivery,
} from './notification-delivery-batch';

describe('notification delivery batching', () => {
  const subscription = Mock.of<NoteSubscription>({
    [FieldNameNoteSubscription.id]: 5,
    [FieldNameNoteSubscription.noteId]: 42,
    [FieldNameNoteSubscription.channel]: NoteSubscriptionChannel.WEBHOOK,
    [FieldNameNoteSubscription.destination]: 'https://example.test/hook',
  });

  const firstEvent = Mock.of<NoteNotificationEvent>({
    [FieldNameNoteNotificationEvent.id]: 11,
    [FieldNameNoteNotificationEvent.noteId]: 42,
    [FieldNameNoteNotificationEvent.modifierIds]: JSON.stringify([7]),
    [FieldNameNoteNotificationEvent.modifiedAt]: '2026-12-10 10:00:00.000',
  });
  const secondEvent = Mock.of<NoteNotificationEvent>({
    [FieldNameNoteNotificationEvent.id]: 12,
    [FieldNameNoteNotificationEvent.noteId]: 42,
    [FieldNameNoteNotificationEvent.modifierIds]: JSON.stringify([7, 8]),
    [FieldNameNoteNotificationEvent.modifiedAt]: '2026-12-10 10:01:00.000',
  });

  it('builds a metadata-only delivery row without note content', () => {
    const row = buildNotificationDeliveryRow(
      subscription,
      [firstEvent, secondEvent],
      new Map([[42, 'note-alias']]),
      '2026-12-10 10:06:00.000',
      '2026-12-10 10:01:00.000',
    );

    expect(JSON.stringify(row)).not.toContain('content');
    expect(row[FieldNameNoteNotificationDelivery.eventIds]).toBe(JSON.stringify([11, 12]));
    expect(row[FieldNameNoteNotificationDelivery.modifierIds]).toBe(JSON.stringify([7, 8]));
    expect(row[FieldNameNoteNotificationDelivery.modifiedAt]).toBe('2026-12-10 10:01:00.000');
    expect(row[FieldNameNoteNotificationDelivery.noteAlias]).toBe('note-alias');
  });

  it('merges later events into an existing pending delivery', () => {
    const existing = Mock.of<NoteNotificationDelivery>({
      [FieldNameNoteNotificationDelivery.eventIds]: JSON.stringify([11]),
      [FieldNameNoteNotificationDelivery.modifierIds]: JSON.stringify([7]),
      [FieldNameNoteNotificationDelivery.modifiedAt]: '2026-12-10 10:00:00.000',
    });

    const update = mergeEventsIntoDelivery(existing, [secondEvent], '2026-12-10 10:01:05.000');

    expect(update[FieldNameNoteNotificationDelivery.eventIds]).toBe(JSON.stringify([11, 12]));
    expect(update[FieldNameNoteNotificationDelivery.modifierIds]).toBe(JSON.stringify([7, 8]));
    expect(update[FieldNameNoteNotificationDelivery.modifiedAt]).toBe('2026-12-10 10:01:00.000');
  });
});
