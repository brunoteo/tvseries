'use client'

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import { getShowRefreshList, revalidateLibraryViews } from './actions'
import { refreshShowFromTmdb } from './show/[tmdbId]/actions'
import { runWithConcurrency } from '@/lib/concurrency/run-with-concurrency'

const REFRESH_CONCURRENCY = 5

export interface RefreshAllError {
  name: string
  message: string
}

interface RefreshAllState {
  status: 'idle' | 'running' | 'done'
  total: number
  completed: number
  errors: RefreshAllError[]
}

interface RefreshAllContextValue extends RefreshAllState {
  startRefreshAll: () => void
  dismiss: () => void
}

const initialState: RefreshAllState = {
  status: 'idle',
  total: 0,
  completed: 0,
  errors: [],
}

const RefreshAllContext = createContext<RefreshAllContextValue | undefined>(
  undefined,
)

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Refresh failed'
}

export function RefreshAllProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RefreshAllState>(initialState)

  const startRefreshAll = useCallback(() => {
    setState({ status: 'running', total: 0, completed: 0, errors: [] })

    void (async () => {
      let shows
      try {
        shows = await getShowRefreshList()
      } catch (error) {
        setState({
          status: 'done',
          total: 0,
          completed: 0,
          errors: [{ name: 'Library', message: errorMessage(error) }],
        })
        return
      }

      setState((s) => ({ ...s, total: shows.length }))

      await runWithConcurrency(shows, REFRESH_CONCURRENCY, async (show) => {
        try {
          await refreshShowFromTmdb(show.id, show.tmdbId)
        } catch (error) {
          setState((s) => ({
            ...s,
            errors: [...s.errors, { name: show.name, message: errorMessage(error) }],
          }))
        } finally {
          setState((s) => ({ ...s, completed: s.completed + 1 }))
        }
      })

      await revalidateLibraryViews()
      setState((s) => ({ ...s, status: 'done' }))
    })()
  }, [])

  const dismiss = useCallback(() => {
    setState(initialState)
  }, [])

  return (
    <RefreshAllContext.Provider value={{ ...state, startRefreshAll, dismiss }}>
      {children}
    </RefreshAllContext.Provider>
  )
}

export function useRefreshAll(): RefreshAllContextValue {
  const context = useContext(RefreshAllContext)
  if (!context) {
    throw new Error('useRefreshAll must be used within a RefreshAllProvider')
  }
  return context
}
