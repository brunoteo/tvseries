'use client'

import { useState } from 'react'

const COLLAPSE_AFTER_CHARS = 140

export function Overview({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const collapsible = text.length > COLLAPSE_AFTER_CHARS

  return (
    <div>
      <p
        className={`text-base leading-relaxed text-body ${
          collapsible && !expanded ? 'line-clamp-3' : ''
        }`}
      >
        {text}
      </p>
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="-ml-2 min-h-11 px-2 text-sm text-gold"
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      ) : null}
    </div>
  )
}
