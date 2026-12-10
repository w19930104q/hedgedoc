/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc Authors (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import {
  FieldNameNoteSubscription,
  NoteSubscription,
  NoteSubscriptionChannel,
  TableNoteSubscription,
} from '@hedgedoc/database';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Knex } from 'knex';
import { InjectConnection } from 'nest-knexjs';

import { NoteSubscriptionDto } from '../dtos/note-subscription.dto';
import { ConsoleLoggerService } from '../logger/console-logger.service';
import {
  dateTimeToDB,
  dateTimeToISOString,
  dbToDateTime,
  getCurrentDateTime,
} from '../utils/datetime';

@Injectable()
export class NoteSubscriptionService {
  constructor(
    private readonly logger: ConsoleLoggerService,
    @InjectConnection()
    private readonly knex: Knex,
  ) {
    this.logger.setContext(NoteSubscriptionService.name);
  }

  async subscribe(
    userId: number,
    noteId: number,
    channel: NoteSubscriptionChannel,
    destination: string,
  ): Promise<NoteSubscriptionDto> {
    const normalizedDestination = destination.trim();
    const createdAt = getCurrentDateTime();
    try {
      const insertedIds = await this.knex(TableNoteSubscription).insert(
        {
          [FieldNameNoteSubscription.noteId]: noteId,
          [FieldNameNoteSubscription.userId]: userId,
          [FieldNameNoteSubscription.channel]: channel,
          [FieldNameNoteSubscription.destination]: normalizedDestination,
          [FieldNameNoteSubscription.destinationHash]: this.hashDestination(normalizedDestination),
          [FieldNameNoteSubscription.createdAt]: dateTimeToDB(createdAt),
        },
        [FieldNameNoteSubscription.id],
      );
      const insertedId = typeof insertedIds[0] === 'number' ? insertedIds[0] : insertedIds[0]?.id;
      if (insertedId === undefined) {
        throw new Error('Subscription was not created');
      }
      return await this.getSubscriptionById(insertedId);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('This subscription already exists.');
      }
      throw error;
    }
  }

  async unsubscribe(
    userId: number,
    noteId: number,
    channel: NoteSubscriptionChannel,
    destination: string,
  ): Promise<void> {
    const deletedCount = await this.knex(TableNoteSubscription)
      .where(FieldNameNoteSubscription.userId, userId)
      .andWhere(FieldNameNoteSubscription.noteId, noteId)
      .andWhere(FieldNameNoteSubscription.channel, channel)
      .andWhere(FieldNameNoteSubscription.destinationHash, this.hashDestination(destination.trim()))
      .delete();
    if (deletedCount === 0) {
      throw new NotFoundException('Subscription not found.');
    }
  }

  async listForUser(userId: number): Promise<NoteSubscriptionDto[]> {
    const subscriptions = await this.knex(TableNoteSubscription)
      .select()
      .where(FieldNameNoteSubscription.userId, userId)
      .orderBy(FieldNameNoteSubscription.id, 'desc');
    return subscriptions.map((subscription) => this.toDto(subscription));
  }

  async getSubscriptionsForNote(noteId: number): Promise<NoteSubscription[]> {
    return await this.knex(TableNoteSubscription)
      .select()
      .where(FieldNameNoteSubscription.noteId, noteId);
  }

  async getSubscriptionsForNotes(noteIds: number[]): Promise<NoteSubscription[]> {
    if (noteIds.length === 0) {
      return [];
    }
    return await this.knex(TableNoteSubscription)
      .select()
      .whereIn(FieldNameNoteSubscription.noteId, noteIds);
  }

  async getSubscriptionById(id: number): Promise<NoteSubscriptionDto> {
    const subscription = await this.knex(TableNoteSubscription)
      .select()
      .where(FieldNameNoteSubscription.id, id)
      .first();
    if (subscription === undefined) {
      throw new NotFoundException('Subscription not found.');
    }
    return this.toDto(subscription);
  }

  private toDto(subscription: NoteSubscription): NoteSubscriptionDto {
    return NoteSubscriptionDto.create({
      id: subscription[FieldNameNoteSubscription.id],
      noteId: subscription[FieldNameNoteSubscription.noteId],
      channel: subscription[FieldNameNoteSubscription.channel],
      destination: subscription[FieldNameNoteSubscription.destination],
      createdAt: dateTimeToISOString(
        dbToDateTime(subscription[FieldNameNoteSubscription.createdAt]),
      ),
    });
  }

  private hashDestination(destination: string): string {
    return createHash('sha256').update(destination).digest('hex');
  }

  private isUniqueConstraintError(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false;
    }
    const message = error.message.toLowerCase();
    return (
      message.includes('unique') || message.includes('duplicate') || message.includes('constraint')
    );
  }
}
