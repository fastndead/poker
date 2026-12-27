const { test, expect } = require('@playwright/test')

async function join(page, room, name) {
  await page.addInitScript((name) => {
    localStorage.setItem('userName', JSON.stringify(name))
  }, name)
  await page.goto(`/room/${room}`)
  await expect(page.getByRole('button', { name: 'Vote M', exact: true })).toBeVisible()
}

async function openSettings(page) {
  await page.getByRole('button', { name: /^(settings|room settings)$/i }).click()
  await expect(page.getByRole('dialog', { name: 'Room settings' })).toBeVisible()
}

test('desktop settings sync the deck and clear votes in another browser', async ({ browser }) => {
  const alice = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const bob = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const first = await alice.newPage()
  const second = await bob.newPage()
  const errors = []
  first.on('pageerror', (error) => errors.push(error.message))
  second.on('pageerror', (error) => errors.push(error.message))
  try {
    await join(first, 'UI01', 'Alice')
    await join(second, 'UI01', 'Bob')
    await first.getByRole('button', { name: 'Vote M', exact: true }).click()
    await second.getByRole('button', { name: 'Vote S', exact: true }).click()
    await first.getByRole('button', { name: 'Show results', exact: true }).click()
    await expect(second.getByRole('button', { name: 'Next round' })).toBeVisible()
    await openSettings(first)
    await first.getByRole('radio', { name: /Fibonacci/ }).check()
    await first.getByRole('button', { name: 'Apply settings' }).click()
    await expect(first.getByRole('dialog')).not.toBeVisible()
    for (const page of [first, second]) {
      await expect(page.getByRole('button', { name: 'Vote 13', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Vote M', exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Next round' })).toHaveCount(0)
      await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0)
    }
    await second.reload()
    await expect(second.getByRole('button', { name: 'Vote 13', exact: true })).toBeVisible()
    await openSettings(second)
    await expect(second.getByRole('radio', { name: /Fibonacci/ })).toBeChecked()
    await second.keyboard.press('Escape')
    await expect(second.getByRole('dialog')).not.toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await alice.close()
    await bob.close()
  }
})

test('mobile settings scroll, cancel and apply each preset without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await join(page, 'UI02', 'Mobile')
  await openSettings(page)
  await page.getByRole('radio', { name: /Sequential/ }).check()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Vote M', exact: true })).toBeVisible()
  for (const [name, card] of [
    [/Fibonacci/, '13'],
    [/Powers of two/, '64'],
    [/Sequential/, '4'],
    [/T-shirt sizes/, 'XXL'],
  ]) {
    await openSettings(page)
    await page.getByRole('radio', { name }).check()
    await page.getByRole('button', { name: 'Apply settings' }).click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
    const vote = page.getByRole('button', { name: `Vote ${card}`, exact: true })
    await expect(vote).toBeVisible()
    await vote.focus()
    await page.keyboard.press('Enter')
    await expect(vote).toHaveAttribute('aria-pressed', 'true')
    const bounds = await vote.boundingBox()
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(375)
  }
})
