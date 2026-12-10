/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  FieldNameNoteNotificationDelivery,
  FieldNameUser,
  NoteSubscriptionChannel,
  NoteNotificationDelivery,
  NoteNotificationDeliveryStatus,
  TableUser,
} from '@hedgedoc/database';
import { Provider } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Mock } from 'ts-mockery';

import { mockKnexDb } from '../database/mock/provider';
import appConfigMock from '../config/mock/app.config.mock';
import { LoggerModule } from '../logger/logger.module';
import { EmailNotificationSender } from './email-notification.sender';
import { NoteNotificationDeliveryService } from './note-notification-delivery.service';
import { NoteNotificationEventService } from './note-notification-event.service';
import { NoteNotificationProcessor } from './note-notification.processor';
import { NoteSubscriptionService } from './note-subscription.service';
import { WebhookNotificationSender } from './webhook-notification.sender';

describe('NoteNotificationProcessor', () => {
  let processor: NoteNotificationProcessor;
  let eventService: NoteNotificationEventService;
  let subscriptionService: NoteSubscriptionService;
  let deliveryService: NoteNotificationDeliveryService;
  let emailSender: EmailNotificationSender;
  let webhookSender: WebhookNotificationSender;
  let knexProvider: Provider;

  const delivery = Mock.of<NoteNotificationDelivery>({
    [FieldNameNoteNotificationDelivery.id]: 1,
    [FieldNameNoteNotificationDelivery.noteId]: 42,
    [FieldNameNoteNotificationDelivery.noteAlias]: 'note-alias',
    [FieldNameNoteNotificationDelivery.channel]: NoteSubscriptionChannel.WEBHOOK,
    [FieldNameNoteNotificationDelivery.destination]: 'https://example.test/hook',
    [FieldNameNoteNotificationDelivery.modifiedAt]: '2026-12-10 10:20:30.000',
    [FieldNameNoteNotificationDelivery.modifierIds]: JSON.stringify([7]),
    [FieldNameNoteNotificationDelivery.status]: NoteNotificationDeliveryStatus.PENDING,
    [FieldNameNoteNotificationDelivery.attemptCount]: 0,
  });

  beforeEach(async () => {
    let tracker;
    [tracker, knexProvider] = mockKnexDb();
    tracker.on.select(new RegExp(`select .* from "${TableUser}"`)).response([
      {
        [FieldNameUser.id]: 7,
        [FieldNameUser.displayName]: 'Alice',
        [FieldNameUser.username]: 'alice',
        [FieldNameUser.guestUuid]: null,
      },
    ]);

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        LoggerModule,
        ConfigModule.forRoot({
          isGlobal: true,
          load: [appConfigMock],
        }),
      ],
      providers: [
        NoteNotificationProcessor,
        knexProvider,
        {
          provide: NoteNotificationEventService,
          useValue: {
            getUnprocessed: jest.fn(),
            markProcessed: jest.fn(),
          },
        },
        {
          provide: NoteSubscriptionService,
          useValue: {
            getSubscriptionsForNotes: jest.fn(),
          },
        },
        {
          provide: NoteNotificationDeliveryService,
          useValue: {
            queueEventsForSubscriptions: jest.fn(),
            getDueDeliveries: jest.fn(async () => [delivery]),
            markSent: jest.fn(),
            markFailure: jest.fn(),
          },
        },
        { provide: EmailNotificationSender, useValue: {} },
        {
          provide: WebhookNotificationSender,
          useValue: { send: jest.fn() },
        },
      ],
    }).compile();

    processor = module.get(NoteNotificationProcessor);
    eventService = module.get(NoteNotificationEventService);
    subscriptionService = module.get(NoteSubscriptionService);
    deliveryService = module.get(NoteNotificationDeliveryService);
    emailSender = module.get(EmailNotificationSender);
    webhookSender = module.get(WebhookNotificationSender);
  });

  it('sends metadata-only webhook notifications and marks successful delivery', async () => {
    jest.spyOn(eventService, 'getUnprocessed').mockResolvedValue([]);

    await processor.processPendingNotifications();

    expect(webhookSender.send).toHaveBeenCalledWith(
      'https://example.test/hook',
      expect.objectContaining({
        noteId: 42,
        noteAlias: 'note-alias',
        modifiedAt: '2026-12-10T10:20:30.000Z',
        modifiers: [
          {
            userId: 7,
            displayName: 'Alice',
            username: 'alice',
          },
        ],
      }),
    );
    const payload = jest.mocked(webhookSender.send).mock.calls[0]?.[1];
    expect(JSON.stringify(payload)).not.toContain('content');
    expect(deliveryService.markSent).toHaveBeenCalledWith(1);
    expect(deliveryService.markFailure).not.toHaveBeenCalled();
  });

  it('records a failed delivery for retry without throwing', async () => {
    jest.spyOn(eventService, 'getUnprocessed').mockResolvedValue([]);
    jest.spyOn(webhookSender, 'send').mockRejectedValue(new Error('connection refused'));

    await expect(processor.processPendingNotifications()).resolves.toBeUndefined();

    expect(deliveryService.markFailure).toHaveBeenCalledWith(1, 0, 'connection refused');
    expect(deliveryService.markSent).not.toHaveBeenCalled();
  });

  it('queues pending events for current note subscriptions', async () => {
    const event = {
      id: 11,
      note_id: 42,
      revision_uuid: '0196a6e7-9669-7ef3-9c10-520734c61593',
      modifier_ids: JSON.stringify([7]),
      modified_at: '2026-12-10 10:20:30.000',
      processed_at: null,
      created_at: '2026-12-10 10:20:30.000',
    } as never;
    jest.spyOn(eventService, 'getUnprocessed').mockResolvedValue([event]);
    jest.spyOn(subscriptionService, 'getSubscriptionsForNotes').mockResolvedValue([]);
    jest.spyOn(deliveryService, 'queueEventsForSubscriptions').mockResolvedValue();
    jest.spyOn(eventService, 'markProcessed').mockResolvedValue();
    jest.spyOn(deliveryService, 'getDueDeliveries').mockResolvedValue([]);

    await processor.processPendingNotifications();

    expect(deliveryService.queueEventsForSubscriptions).toHaveBeenCalledWith([event], []);
    expect(eventService.markProcessed).toHaveBeenCalledWith([11], expect.any(String));
    expect(emailSender).toBeDefined();
  });
});
