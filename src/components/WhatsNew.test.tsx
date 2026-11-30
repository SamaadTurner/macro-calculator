import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WhatsNew } from './WhatsNew'
import type { Release } from '../whatsNew'
import { shouldShowWhatsNew } from '../whatsNew'

const release: Release = {
  id: 'test-release',
  showUntil: '2026-12-31',
  summary: 'Two new things.',
  items: [
    { title: 'Scan food', text: 'Full screen camera.' },
    { title: 'Daily log', text: 'Weight and food.', link: { href: '#log', label: 'Open Log' } },
  ],
}

describe('when the banner shows', () => {
  it('shows to returning visitors who have not dismissed it', () => {
    expect(shouldShowWhatsNew(release, null, '2026-12-01', true)).toBe(true)
    expect(shouldShowWhatsNew(release, 'an-older-release', '2026-12-01', true)).toBe(true)
  })

  it('does not show once dismissed, to new visitors, or after its last day', () => {
    expect(shouldShowWhatsNew(release, 'test-release', '2026-12-01', true)).toBe(false)
    expect(shouldShowWhatsNew(release, null, '2026-12-01', false)).toBe(false)
    expect(shouldShowWhatsNew(release, null, '2026-12-31', true)).toBe(true)
    expect(shouldShowWhatsNew(release, null, '2027-01-01', true)).toBe(false)
  })
})

describe('What’s new banner', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const returningVisitor = () => localStorage.setItem('macroCalculator.plans.v2', JSON.stringify([{ id: '1', savedAt: '2026-11-20T10:00:00Z', goal: 'cut', calories: 2000, protein: 150, carbs: 200, fats: 60 }]))

  it('starts small, opens the list, and stays away after Got it', async () => {
    returningVisitor()
    const { unmount } = render(<WhatsNew release={release} />)
    expect(screen.getByRole('heading', { name: 'What’s new' })).toBeInTheDocument()
    expect(screen.getByText('Two new things.')).toBeInTheDocument()
    expect(screen.queryByText('Full screen camera.')).not.toBeInTheDocument()

    const toggle = screen.getByRole('button', { name: 'See what’s new' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Full screen camera.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Log' })).toHaveAttribute('href', '#log')

    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('heading', { name: 'What’s new' })).not.toBeInTheDocument()
    unmount()

    // Coming back later
    render(<WhatsNew release={release} />)
    expect(screen.queryByRole('heading', { name: 'What’s new' })).not.toBeInTheDocument()
  })

  it('a new visitor never sees this release, even on the next visit', () => {
    const { unmount } = render(<WhatsNew release={release} />)
    expect(screen.queryByRole('heading', { name: 'What’s new' })).not.toBeInTheDocument()
    unmount()
    returningVisitor()
    render(<WhatsNew release={release} />)
    expect(screen.queryByRole('heading', { name: 'What’s new' })).not.toBeInTheDocument()
  })

  it('a later release shows again to someone who dismissed an earlier one', () => {
    returningVisitor()
    localStorage.setItem('macroCalculator.whatsNew.v1', 'an-older-release')
    render(<WhatsNew release={release} />)
    expect(screen.getByRole('heading', { name: 'What’s new' })).toBeInTheDocument()
  })
})
