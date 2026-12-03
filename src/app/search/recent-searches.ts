'use client'

import { useSyncExternalStore } from 'react'

const KEY = 'recent-searches'
const MAX = 6
const EMPTY: string[] = []

let cached: string[] | undefined
const listeners = new Set<() => void>()

function read(): string[] {
  if (cached) return cached
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    cached = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, MAX)
      : EMPTY
  } catch {
    cached = EMPTY
  }
  return cached
}

function write(next: string[]) {
  cached = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage can be full or blocked: the list still works until the page closes.
  }
  listeners.forEach((listener) => listener())
}

export function rememberSearch(query: string) {
  const trimmed = query.trim()
  if (!trimmed) return
  const others = read().filter((item) => item.toLowerCase() !== trimmed.toLowerCase())
  write([trimmed, ...others].slice(0, MAX))
}

export function clearSearches() {
  write(EMPTY)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useRecentSearches(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY)
}
