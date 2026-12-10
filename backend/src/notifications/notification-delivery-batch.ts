/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameNoteNotificationDelivery,
  FieldNameNoteNotificationEvent,
  FieldNameNoteSubscription,
  NoteNotificationDelivery,
  NoteNotificationDeliveryStatus,
  NoteNotificationEvent,
  NoteSubscription,
} from '@hedgedoc/database';

export function parseNumberArray(value: string): number[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is number => typeof item === 'number')
      : [];
  } catch {
    return [];
  }
}

export function buildNotificationDeliveryRow(
  subscription: NoteSubscription,
  events: NoteNotificationEvent[],
  primaryAliasByNote: Map<number, string>,
  nextAttemptAt: string,
  now: string,
): NoteNotificationDelivery {
  const latestEvent = events.at(-1);
  if (!latestEvent) {
    throw new Error('Cannot build a notification delivery without notification events');
  }
  return {
    [FieldNameNoteNotificationDelivery.id]: 0,
    [FieldNameNoteNotificationDelivery.subscriptionId]: subscription[FieldNameNoteSubscription.id],
    [FieldNameNoteNotificationDelivery.noteId]: subscription[FieldNameNoteSubscription.noteId],
    [FieldNameNoteNotificationDelivery.noteAlias]:
      primaryAliasByNote.get(subscription[FieldNameNoteSubscription.noteId]) ?? null,
    [FieldNameNoteNotificationDelivery.channel]: subscription[FieldNameNoteSubscription.channel],
    [FieldNameNoteNotificationDelivery.destination]:
      subscription[FieldNameNoteSubscription.destination],
    [FieldNameNoteNotificationDelivery.modifiedAt]:
      latestEvent[FieldNameNoteNotificationEvent.modifiedAt],
    [FieldNameNoteNotificationDelivery.modifierIds]: JSON.stringify([
      ...new Set(
        events.flatMap((event) =>
          parseNumberArray(event[FieldNameNoteNotificationEvent.modifierIds]),
        ),
      ),
    ]),
    [FieldNameNoteNotificationDelivery.eventIds]: JSON.stringify(
      events.map((event) => event[FieldNameNoteNotificationEvent.id]),
    ),
    [FieldNameNoteNotificationDelivery.status]: NoteNotificationDeliveryStatus.PENDING,
    [FieldNameNoteNotificationDelivery.attemptCount]: 0,
    [FieldNameNoteNotificationDelivery.lastAttemptAt]: null,
    [FieldNameNoteNotificationDelivery.nextAttemptAt]: nextAttemptAt,
    [FieldNameNoteNotificationDelivery.lastError]: null,
    [FieldNameNoteNotificationDelivery.createdAt]: now,
    [FieldNameNoteNotificationDelivery.updatedAt]: now,
  };
}

export function mergeEventsIntoDelivery(
  delivery: NoteNotificationDelivery,
  events: NoteNotificationEvent[],
  updatedAt: string,
): Partial<NoteNotificationDelivery> {
  const eventIds = [
    ...parseNumberArray(delivery[FieldNameNoteNotificationDelivery.eventIds]),
    ...events.map((event) => event[FieldNameNoteNotificationEvent.id]),
  ];
  const modifierIds = [
    ...parseNumberArray(delivery[FieldNameNoteNotificationDelivery.modifierIds]),
    ...events.flatMap((event) =>
      parseNumberArray(event[FieldNameNoteNotificationEvent.modifierIds]),
    ),
  ];
  const latestModifiedAt = events
    .map((event) => event[FieldNameNoteNotificationEvent.modifiedAt])
    .sort()
    .at(-1);
  return {
    [FieldNameNoteNotificationDelivery.eventIds]: JSON.stringify([...new Set(eventIds)]),
    [FieldNameNoteNotificationDelivery.modifierIds]: JSON.stringify([...new Set(modifierIds)]),
    [FieldNameNoteNotificationDelivery.modifiedAt]:
      latestModifiedAt ?? delivery[FieldNameNoteNotificationDelivery.modifiedAt],
    [FieldNameNoteNotificationDelivery.updatedAt]: updatedAt,
  };
}
