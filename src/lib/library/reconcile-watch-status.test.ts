import { describe, it, expect } from 'vitest'
import {
  reconcileAfterWatchChange,
  reconcileAfterRefresh,
} from './reconcile-watch-status'

describe('reconcileAfterWatchChange', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterWatchChange('dropped', 'Ended', { watched: 3, total: 3 }),
    ).toBeNull()
    expect(
      reconcileAfterWatchChange('dropped', 'Returning Series', {
        watched: 0,
        total: 3,
      }),
    ).toBeNull()
  })

  it('moves plan_to_watch to watching once an episode is watched', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 1,
        total: 10,
      }),
    ).toBe('watching')
  })

  it('leaves plan_to_watch alone when nothing is watched yet', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves watching alone while not all episodes are watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves to completed when all watched and status is Ended', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('moves to completed when all watched and status is Canceled', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Canceled', {
        watched: 10,
        total: 10,
      }),
    ).toBe('completed')
  })

  it('does not move to completed when all watched but status is Returning Series', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })

  it('never treats a 0-total show as all-watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 0, total: 0 }),
    ).toBeNull()
  })

  it('reverts completed to watching when progress drops below 100%', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', { watched: 9, total: 10 }),
    ).toBe('watching')
  })

  it('leaves completed alone when it is still all-watched', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })
})

describe('reconcileAfterRefresh', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterRefresh('dropped', 'Returning Series', {
        watched: 5,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves completed to plan_to_watch when new unwatched episodes appear', () => {
    expect(
      reconcileAfterRefresh('completed', 'Returning Series', {
        watched: 10,
        total: 12,
      }),
    ).toBe('plan_to_watch')
  })

  it('moves to completed when all watched and status is now terminal', () => {
    expect(
      reconcileAfterRefresh('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('leaves watching and plan_to_watch alone otherwise', () => {
    expect(
      reconcileAfterRefresh('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
    expect(
      reconcileAfterRefresh('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves completed alone when still all-watched', () => {
    expect(
      reconcileAfterRefresh('completed', 'Ended', { watched: 10, total: 10 }),
    ).toBeNull()
  })
})
