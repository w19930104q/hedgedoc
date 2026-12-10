/*
 * SPDX-FileCopyrightText: 2026 The HedgeDoc developers (see AUTHORS file)
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type { PayloadAction } from '@reduxjs/toolkit'
import { createSlice } from '@reduxjs/toolkit'
import type { NoteFavoriteEntryInterface } from '@hedgedoc/commons'
import { initialState } from './initial-state'

const favoritesSlice = createSlice({
  name: 'favorites',
  initialState,
  reducers: {
    setFavorites: (_state, action: PayloadAction<NoteFavoriteEntryInterface[]>) => {
      return Object.fromEntries(action.payload.map((note) => [note.primaryAlias, note]))
    },
    addFavorite: (state, action: PayloadAction<NoteFavoriteEntryInterface>) => {
      state[action.payload.primaryAlias] = action.payload
    },
    removeFavorite: (state, action: PayloadAction<string>) => {
      delete state[action.payload]
    }
  }
})

export const favoritesActionsCreator = favoritesSlice.actions
export const favoritesReducer = favoritesSlice.reducer
