/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EventMap } from 'eventemitter2';

export enum TeamEvent {
  /**
   * Emitted when a team member is added, removed or has their role changed.
   * Payload:
   *  teamId: The affected team.
   *  userId: The affected user, when only one membership changed.
   */
  MEMBERSHIP_CHANGE = 'team.membership_change',
}

export interface TeamMembershipChangePayload {
  teamId: number;
  userId?: number;
}

export interface TeamEventMap extends EventMap {
  [TeamEvent.MEMBERSHIP_CHANGE]: (payload: TeamMembershipChangePayload) => void;
}
