'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { CloseIcon } from './icons'

function isOutside(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Safari has no closedby="any": close on a press that starts and ends outside.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
    let pressedOutside = false
    const down = (event: PointerEvent) => {
      pressedOutside = isOutside(event, dialog)
    }
    const up = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event, dialog)) dialog.close()
    }
    dialog.addEventListener('pointerdown', down)
    dialog.addEventListener('pointerup', up)
    return () => {
      dialog.removeEventListener('pointerdown', down)
      dialog.removeEventListener('pointerup', up)
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      {...{ closedby: 'any' }}
    >
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 id={titleId} className="font-serif text-2xl leading-tight">
          {title}
        </h1>
        <button
          type="button"
          aria-label="Close"
          onClick={() => ref.current?.close()}
          className="pressable -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-secondary"
        >
          <CloseIcon />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function SheetAction({
  icon,
  children,
  onClick,
  danger = false,
  disabled = false,
  type = 'button',
}: {
  icon: ReactNode
  children: ReactNode
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-13 w-full items-center gap-3.5 text-left text-base disabled:opacity-50 ${
        danger ? 'text-danger' : 'text-primary'
      }`}
    >
      {icon}
      {children}
    </button>
  )
}
