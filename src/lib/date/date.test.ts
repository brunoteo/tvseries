import { describe, it, expect } from 'vitest'
import { addDays, formatRelativeDate, hasAired, resolveTimeZone, todayIn } from './date'

describe('todayIn', () => {
  it('returns the calendar day of the given time zone, not of UTC', () => {
    const lateEvening = new Date('2026-07-01T22:30:00Z')
    expect(todayIn('UTC', lateEvening)).toBe('2026-07-01')
    expect(todayIn('Europe/Rome', lateEvening)).toBe('2026-07-02')
  })
})

describe('resolveTimeZone', () => {
  it('keeps a valid time zone', () => {
    expect(resolveTimeZone('Europe/Rome')).toBe('Europe/Rome')
  })

  it('falls back to UTC when missing or invalid', () => {
    expect(resolveTimeZone(undefined)).toBe('UTC')
    expect(resolveTimeZone('Not/AZone')).toBe('UTC')
  })
})

describe('addDays', () => {
  it('crosses month boundaries in both directions', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('hasAired', () => {
  it('is true on the air date and after, false before or when unknown', () => {
    expect(hasAired('2026-12-03', '2026-12-03')).toBe(true)
    expect(hasAired('2026-12-02', '2026-12-03')).toBe(true)
    expect(hasAired('2026-12-04', '2026-12-03')).toBe(false)
    expect(hasAired(null, '2026-12-03')).toBe(false)
  })
})

describe('formatRelativeDate', () => {
  const today = '2026-12-03' // a Thursday

  it('names the days around today', () => {
    expect(formatRelativeDate('2026-12-03', today)).toBe('Today')
    expect(formatRelativeDate('2026-12-04', today)).toBe('Tomorrow')
    expect(formatRelativeDate('2026-12-02', today)).toBe('Yesterday')
  })

  it('uses the weekday for the coming week and a count for the past one', () => {
    expect(formatRelativeDate('2026-12-07', today)).toBe('Monday')
    expect(formatRelativeDate('2026-11-29', today)).toBe('4 days ago')
  })

  it('uses the date further away, with the year only when it differs', () => {
    expect(formatRelativeDate('2026-12-20', today)).toBe('20 Dec')
    expect(formatRelativeDate('2022-02-17', today)).toBe('17 Feb 2022')
  })
})
