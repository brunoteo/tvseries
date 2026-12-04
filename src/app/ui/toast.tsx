'use client'

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { attempt } from '../action-result'
import { undoWatch } from '../actions'
import { CloseIcon } from './icons'
import type { WatchChange } from '@/lib/library/watched-episodes'

const DISMISS_MS = 6000
export const SAVE_FAILED = 'Couldn’t save. Check your connection and try again.'

interface Toast {
  message: string
  undo?: WatchChange
}

const ToastContext = createContext<((toast: Toast) => void) | undefined>(undefined)

function announce(message: string, fallback: HTMLElement | null) {
  const target = document as Document & { ariaNotify?: (text: string) => void }
  if (target.ariaNotify) target.ariaNotify(message)
  else if (fallback) fallback.textContent = message
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const liveRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const hide = useCallback(() => {
    clearTimeout(timerRef.current)
    const element = popoverRef.current
    if (element?.matches(':popover-open')) element.hidePopover()
  }, [])

  const startTimer = useCallback(() => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      // Never pull the toast away from someone about to use it.
      if (popoverRef.current?.contains(document.activeElement)) return
      hide()
    }, DISMISS_MS)
  }, [hide])

  const show = useCallback((next: Toast) => setToast(next), [])

  useEffect(() => {
    const element = popoverRef.current
    if (!toast || !element?.isConnected) return
    // Re-opening moves it to the top of the top layer, above any open sheet.
    if (element.matches(':popover-open')) element.hidePopover()
    element.showPopover()
    announce(toast.undo ? `${toast.message} Actions available` : toast.message, liveRef.current)
    startTimer()
    return () => clearTimeout(timerRef.current)
  }, [toast, startTimer])

  function handleUndo(change: WatchChange) {
    hide()
    startTransition(async () => {
      const result = await attempt(() => undoWatch(change))
      setToast({ message: result.ok ? 'Undone.' : SAVE_FAILED })
    })
  }

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div ref={liveRef} role="status" className="sr-only" />
      <div role="region" aria-label="Notifications">
        <div ref={popoverRef} popover="manual" className="toast" onBlur={startTimer}>
          <div className="flex min-h-13 items-center gap-1 pr-1 pl-4">
            <p className="min-w-0 flex-1 py-3 text-sm">{toast?.message}</p>
            {toast?.undo ? (
              <button
                type="button"
                onClick={() => handleUndo(toast.undo!)}
                className="min-h-11 shrink-0 px-3 text-sm font-semibold text-gold"
              >
                Undo
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Close notification"
              onClick={hide}
              className="flex size-11 shrink-0 items-center justify-center text-muted"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): (toast: Toast) => void {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within a ToastProvider')
  return context
}
