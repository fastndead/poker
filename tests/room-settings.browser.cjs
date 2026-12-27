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

async function expectCenteredIcon(button) {
  const offset = await button.evaluate((element) => {
    const button = element.getBoundingClientRect()
    const icon = element.querySelector('svg').getBoundingClientRect()
    return {
      x: button.x + button.width / 2 - icon.x - icon.width / 2,
      y: button.y + button.height / 2 - icon.y - icon.height / 2,
    }
  })
  expect(Math.abs(offset.x)).toBeLessThan(1)
  expect(Math.abs(offset.y)).toBeLessThan(1)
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
    await expect(first.getByRole('button', { name: 'Next round' })).toBeVisible()
    await expect(second.getByText('The host will start the next round.')).toBeVisible()
    await expect(second.getByRole('button', { name: 'Next round' })).toHaveCount(0)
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
    await expect(second.getByRole('radio', { name: /Fibonacci/ })).toBeDisabled()
    await expect(second.getByRole('button', { name: 'Apply settings' })).toHaveCount(0)
    await second.keyboard.press('Escape')
    await expect(second.getByRole('dialog')).not.toBeVisible()
    for (let attempt = 0; attempt < 3; attempt++) {
      await openSettings(second)
      await second.getByRole('button', { name: 'Close room settings' }).click()
      await expect(second.getByRole('dialog', { name: 'Room settings' })).not.toBeVisible()
    }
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
    const coffee = page.getByRole('button', { name: 'Vote coffee break', exact: true })
    await coffee.click()
    await expect(coffee).toHaveAttribute('aria-pressed', 'true')
    await expect(vote).toHaveAttribute('aria-pressed', 'false')
    await coffee.focus()
    await page.keyboard.press('Space')
    await expect(coffee).toHaveAttribute('aria-pressed', 'false')
  }
})

test('the host can pass controls to another player through settings', async ({ browser }) => {
  const alice = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const bob = await browser.newContext({ viewport: { width: 375, height: 812 } })
  try {
    const first = await alice.newPage()
    const second = await bob.newPage()
    await join(first, 'UI05', 'Alice')
    await join(second, 'UI05', 'Bob')
    await expect(first.getByText('You’re the host', { exact: true })).toBeVisible()
    await expect(second.getByText('Host: Alice', { exact: true })).toBeVisible()
    await first.getByRole('button', { name: 'Vote coffee break' }).click()
    await second.getByRole('button', { name: 'Vote coffee break' }).click()
    await expect(first.getByRole('button', { name: 'Show results', exact: true })).toBeVisible()
    await expect(second.getByRole('button', { name: 'Show results', exact: true })).toHaveCount(0)
    await openSettings(first)
    await first.getByLabel('Pass hosting to a teammate').selectOption({ label: 'Bob' })
    await first.getByRole('button', { name: 'Make host', exact: true }).click()
    await expect(first.getByRole('radio', { name: /T-shirt sizes/ })).toBeDisabled()
    await expect(first.getByRole('button', { name: 'Make host', exact: true })).toHaveCount(0)
    await first.getByRole('button', { name: 'Close room settings' }).click()
    await expect(first.getByText('Host: Bob', { exact: true })).toBeVisible()
    await expect(second.getByText('You’re the host', { exact: true })).toBeVisible()
    await expect(first.getByRole('button', { name: 'Show results', exact: true })).toHaveCount(0)
    await second.getByRole('button', { name: 'Show results', exact: true }).click()
    await expect(first.getByText('The host will start the next round.')).toBeVisible()
    await second.getByRole('button', { name: 'Next round', exact: true }).click()
    for (const page of [first, second]) {
      await expect(page.getByRole('button', { name: 'Vote coffee break' })).toHaveAttribute('aria-pressed', 'false')
    }
    await openSettings(second)
    await expect(second.getByRole('radio', { name: /T-shirt sizes/ })).toBeEnabled()
    await second.getByRole('button', { name: 'Close room settings' }).click()
    await second.goto('/')
    await expect(first.getByText('You’re the host', { exact: true })).toBeVisible()
  } finally {
    await alice.close()
    await bob.close()
  }
})

for (const [device, width, height] of [['desktop', 1440, 1000], ['mobile', 375, 812]]) {
  test(`${device} home and dialogs stay usable and close icons are centered`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.base-background > div').last()).toHaveCSS('opacity', '1')
    await page.waitForTimeout(1500)
    await expect(page.getByRole('heading', { name: 'A little planning, together.' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your name' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`home-${device}.png`), fullPage: true })
    await page.getByRole('button', { name: 'Join the room', exact: true }).click()
    const joinDialog = page.getByRole('dialog', { name: 'Pull up a chair' })
    await expect(joinDialog).toBeVisible()
    const close = joinDialog.getByRole('button', { name: 'Close dialog' })
    await expect(close).toBeVisible()
    await expectCenteredIcon(close)
    await close.click()
    await expect(joinDialog).not.toBeVisible()
    await page.getByRole('button', { name: 'Join the room', exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(joinDialog).not.toBeVisible()

    await page.goto(`/room/${device === 'desktop' ? 'UI03' : 'UI04'}`)
    const nameDialog = page.getByRole('dialog', { name: "What's your name?" })
    await expect(nameDialog).toBeVisible()
    await nameDialog.getByRole('textbox', { name: 'Your name' }).fill('Sam')
    await nameDialog.getByRole('button', { name: 'Submit' }).click()
    await expect(nameDialog).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Vote M', exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`room-${device}.png`), fullPage: true })
    await openSettings(page)
    const settings = page.getByRole('dialog', { name: 'Room settings' })
    await page.screenshot({ path: testInfo.outputPath(`settings-${device}.png`), fullPage: true })
    const settingsClose = settings.getByRole('button', { name: 'Close room settings' })
    await expectCenteredIcon(settingsClose)
    await settingsClose.click()
    await expect(settings).not.toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('decorative cards animate inside a full-size layer on tablet', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 1024 })
  await page.goto('/')
  await expect(page.locator('.base-background > div').last()).toHaveCSS('opacity', '1')
  const layer = page.locator('.home-decoration')
  const cards = layer.locator(':scope > div')
  await expect(cards).toHaveCount(11)
  const geometry = await layer.evaluate((element) => {
    const parent = element.getBoundingClientRect()
    return {
      width: parent.width,
      height: parent.height,
      cards: Array.from(element.children).map((card) => ({
        width: card.offsetWidth,
        height: card.offsetHeight,
      })),
    }
  })
  expect(geometry.width).toBeGreaterThanOrEqual(1366)
  expect(geometry.height).toBeGreaterThanOrEqual(1024)
  expect(geometry.cards.every((card) => card.width === 67 && card.height === 108)).toBe(true)
  await page.waitForTimeout(2000)
  await page.screenshot({ path: testInfo.outputPath('landing-tablet.png'), fullPage: true })
})
