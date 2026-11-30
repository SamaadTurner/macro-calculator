import { loadForm, loadPlans } from './storage'
import { loadLog } from './log/entries'

// The "What's new" banner. To announce the next update, change the id (any new value shows the
// banner again to everyone who dismissed this one), the dates and the items.

export interface WhatsNewItem {
  title: string
  text: string
  /** A tab to open, like '#log'. */
  link?: { href: string; label: string }
}

export interface Release {
  id: string
  /** Last day the banner is shown (YYYY-MM-DD). After that it is old news. */
  showUntil: string
  summary: string
  items: WhatsNewItem[]
}

export const WHATS_NEW: Release = {
  id: '2026-11-30',
  showUntil: '2027-01-31',
  summary: 'Barcode scanning, a daily log, a weekly check-in and more.',
  items: [
    {
      title: 'Scan food',
      text: 'The Scan food button on every tab opens the camera on the whole screen. Line up a barcode and the food comes up with the serving size from its label.',
    },
    {
      title: 'Daily log',
      text: 'Log your weight and food each day, or search foods by name. The chart shows your trend weight, so one heavy morning does not throw you off.',
      link: { href: '#log', label: 'Open Log' },
    },
    {
      title: 'Weekly check-in',
      text: 'Once you have a few weeks logged, it works out your real maintenance calories from your weight and food and suggests new targets.',
      link: { href: '#checkin', label: 'Open Check-in' },
    },
    {
      title: 'Bring your history',
      text: 'Import daily totals from another app’s CSV export on the Log tab.',
    },
    {
      title: 'Install it',
      text: 'Add the app to your home screen. It works without a connection, and the scanner only needs one to look up the food.',
    },
    {
      title: 'Breaks and reminders',
      text: 'Plan a maintenance break, and add a weekly check-in reminder to your calendar.',
    },
  ],
}

const SEEN_KEY = 'macroCalculator.whatsNew.v1'

/** Shown to people who used the app before this update, until they dismiss it or it goes out of date. */
export function shouldShowWhatsNew(release: Release, seenId: string | null, today: string, returningVisitor: boolean): boolean {
  if (today > release.showUntil) return false
  if (seenId === release.id) return false
  return returningVisitor
}

export function loadSeenId(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

export function markSeen(id: string): void {
  try {
    localStorage.setItem(SEEN_KEY, id)
  } catch {
    // Blocked storage: the banner comes back next visit, which is harmless
  }
}

/** Anything saved before means this person has used the app; to a new visitor everything is new. */
export function hasUsedAppBefore(): boolean {
  return loadForm() !== null || loadLog().length > 0 || loadPlans().length > 0
}
