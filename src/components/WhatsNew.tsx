import { useEffect, useState } from 'react'
import type { Release } from '../whatsNew'
import { hasUsedAppBefore, loadSeenId, markSeen, shouldShowWhatsNew, WHATS_NEW } from '../whatsNew'
import { todayIso } from '../log/dates'
import { SparkleIcon } from './Icons'

interface WhatsNewProps {
  release?: Release
}

/**
 * A banner at the top of the page that tells returning users what changed. It stays small until
 * they open it, and goes away for good once they press Got it.
 */
export function WhatsNew({ release = WHATS_NEW }: WhatsNewProps) {
  // Worked out once, on the first render, before the app saves anything for a new visitor
  const [returning] = useState(hasUsedAppBefore)
  const [visible, setVisible] = useState(() => shouldShowWhatsNew(release, loadSeenId(), todayIso(), returning))
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    // A new visitor has nothing to catch up on, so this update counts as seen for them
    if (!returning) markSeen(release.id)
  }, [returning, release.id])

  if (!visible) return null

  function dismiss() {
    markSeen(release.id)
    setVisible(false)
  }

  return (
    <section className="whats-new" aria-labelledby="whats-new-title">
      <div className="whats-new-head">
        <span className="whats-new-icon">
          <SparkleIcon />
        </span>
        <div>
          <h2 id="whats-new-title" className="whats-new-title">
            What’s new
          </h2>
          <p className="whats-new-summary">{release.summary}</p>
        </div>
      </div>

      {expanded ? (
        <ul id="whats-new-list" className="whats-new-list">
          {release.items.map(item => (
            <li key={item.title}>
              <strong>{item.title}.</strong> {item.text}
              {item.link ? (
                <>
                  {' '}
                  <a href={item.link.href}>{item.link.label}</a>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="whats-new-actions">
        <button
          type="button"
          className="btn btn-secondary btn-small"
          aria-expanded={expanded}
          aria-controls={expanded ? 'whats-new-list' : undefined}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show less' : 'See what’s new'}
        </button>
        <button type="button" className="btn btn-primary btn-small" onClick={dismiss}>
          Got it
        </button>
      </div>
    </section>
  )
}
