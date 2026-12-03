'use client'

import { CheckIcon } from './icons'

/** A 48px checkbox: the circle is the visible part, the whole label is the target. */
export function WatchedToggle({
  label,
  watched,
  onChange,
}: {
  label: string
  watched: boolean
  onChange: (watched: boolean) => void
}) {
  return (
    <label className="pressable flex size-12 shrink-0 items-center justify-center rounded-full">
      <input
        type="checkbox"
        aria-label={label}
        checked={watched}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      <span
        className={`flex size-7 items-center justify-center rounded-full border-2 ${
          watched ? 'border-gold bg-gold text-ink' : 'border-white/40 text-transparent'
        }`}
      >
        <CheckIcon size={15} strokeWidth={3} />
      </span>
    </label>
  )
}
