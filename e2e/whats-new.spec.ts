import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The "What's new" banner for people who used the app before this update.
test.use({ serviceWorkers: 'block' })

const TODAY = new Date(2026, 11, 1, 9, 0)
const banner = (page: Page) => page.getByRole('region', { name: 'What’s new' })

/** Someone who saved a plan before the update. */
async function returningVisitor(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('test.seeded')) return
    localStorage.setItem('test.seeded', '1')
    localStorage.setItem(
      'macroCalculator.plans.v2',
      JSON.stringify([{ id: '1', savedAt: '2026-11-20T10:00:00Z', goal: 'Lose fat', calories: 2000, protein: 150, carbs: 200, fats: 60 }]),
    )
  })
}

test('a returning visitor sees what is new, can open a tab from it, and Got it hides it for good', async ({ page }) => {
  await returningVisitor(page)
  await page.clock.setFixedTime(TODAY)
  await page.goto('./#plan')
  await expect(banner(page)).toContainText('Barcode scanning, a daily log, a weekly check-in and more.')

  await banner(page).getByRole('button', { name: 'See what’s new' }).click()
  await expect(banner(page).getByRole('listitem')).toHaveCount(6)
  await expect(banner(page)).toContainText('opens the camera on the whole screen')
  await banner(page).getByRole('link', { name: 'Open Check-in' }).click()
  await expect(page).toHaveURL(/#checkin$/)
  // Still there on the other tab until it is dismissed
  await expect(banner(page)).toBeVisible()

  await banner(page).getByRole('button', { name: 'Got it' }).click()
  await expect(banner(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Check-in', exact: true })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
})

test('a first-time visitor does not see it, now or on the next visit', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  await page.goto('./')
  await expect(page.getByRole('link', { name: 'Plan', exact: true })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Plan', exact: true })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
})

test('it is gone after its last day', async ({ page }) => {
  await returningVisitor(page)
  await page.clock.setFixedTime(new Date(2027, 1, 1, 9, 0))
  await page.goto('./#plan')
  await expect(page.getByRole('link', { name: 'Plan', exact: true })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the banner passes axe in ${scheme} mode, open`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await returningVisitor(page)
    await page.clock.setFixedTime(TODAY)
    await page.goto('./#plan')
    await banner(page).getByRole('button', { name: 'See what’s new' }).click()
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished)))
    const results = await new AxeBuilder({ page }).include('.whats-new').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}
