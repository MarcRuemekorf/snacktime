import { expect, type Locator, type Page, test } from '@playwright/test'

// High-level flows, the way someone uses the app. Each test starts from a
// fresh page, so the in-memory fake backend starts from the sample data again.
// Elements are found by role and label (what a screen reader sees), which
// doubles as a light accessibility check.

test('log a recent food with a custom amount', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  await breakfast.getByRole('link', { name: 'Add log' }).click()

  await page.getByRole('button', { name: /^Havermout/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Havermout' })
  const grams = sheet.getByLabel('Amount in grams')
  await expect(grams).toBeFocused()
  await grams.fill('100')
  await sheet.getByRole('button', { name: 'Log to breakfast' }).click()
  await expect(page.getByRole('status')).toContainText('Logged to breakfast')
  await expect(page.getByRole('status')).toContainText('Havermout · 100 g · 372 kcal')

  await page.getByRole('link', { name: 'Back to diary' }).click()
  await expect(breakfast.getByText('· 100 g')).toBeVisible()
})

test('quick-add a recent food, see it marked as logged, and undo it', async ({ page }) => {
  await page.goto('/#/add/breakfast')
  await page.getByRole('button', { name: 'Log 250 g Skyr naturel' }).click()

  const toast = page.getByRole('status')
  await expect(toast).toContainText('Logged to breakfast')
  await expect(toast).toContainText('Skyr naturel · 250 g · 158 kcal')
  // The row says so, and its check logs another
  await expect(page.getByText('Logged · 250 g · 158 kcal')).toBeVisible()
  const again = page.getByRole('button', { name: '250 g Skyr naturel logged. Log another' })
  await expect(again).toBeVisible()

  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('status')).toHaveText('Removed Skyr naturel')
  await expect(page.getByRole('button', { name: 'Log 250 g Skyr naturel' })).toBeVisible()

  // Only the original entry is left in the diary
  await page.getByRole('link', { name: 'Back to diary' }).click()
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  await expect(breakfast.getByText(/^Skyr naturel/)).toHaveCount(1)
})

test('log a saved meal in one tap, and its check logs it again', async ({ page }) => {
  await page.goto('/#/add/breakfast')
  await page.getByRole('button', { name: 'Log Usual breakfast' }).click()
  await expect(page.getByRole('status')).toContainText('Logged to breakfast')

  // The row is marked as logged, and its check logs the meal once more
  await expect(page.getByText(/^Logged · 2 items · /)).toBeVisible()
  const again = page.getByRole('button', { name: 'Usual breakfast logged. Log another' })
  await expect(again).toBeVisible()
  await again.click()
  await expect(page.getByRole('status')).toContainText('Logged to breakfast')

  await page.getByRole('link', { name: 'Back to diary' }).click()
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  await expect(breakfast.getByText(/^Skyr naturel/)).toHaveCount(3)
})

test('log a food in its own unit, which it remembers for next time', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  await breakfast.getByRole('link', { name: 'Add log' }).click()

  // Last time it was 1 piece, so the sheet opens counting pieces
  await page
    .locator('.rows')
    .getByRole('button', { name: /^Banaan/ })
    .click()
  const sheet = page.getByRole('dialog', { name: 'Banaan' })
  await expect(sheet.getByRole('radio', { name: 'Piece' })).toBeChecked()
  await expect(sheet.getByText('Last time: 1 piece')).toBeVisible()
  await sheet.getByRole('button', { name: '1½' }).click()
  await expect(sheet.getByText('= 180 g', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Log to breakfast' }).click()
  await expect(page.getByRole('status')).toContainText('Banaan · 1½ × piece')

  await page.getByRole('link', { name: 'Back to diary' }).click()
  await expect(breakfast.getByText('· 1½ × piece')).toBeVisible()
})

test('create a food with a unit on its own page, leave it with Back, then save and log it', async ({ page }) => {
  await page.goto('/#/add/lunch')
  await page.getByRole('button', { name: /Create a new food/ }).click()
  await expect(page.getByRole('heading', { name: 'New food' })).toBeVisible()

  // The browser's Back closes the page, like its own back arrow
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'New food' })).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toBeVisible()

  await page.getByRole('button', { name: /Create a new food/ }).click()
  await page.getByLabel('Name').fill('Halfvolle melk')
  await page.getByRole('radio', { name: '100 ml' }).click()
  await page.getByLabel('Calories').fill('46')
  await page.getByLabel('Protein').fill('3,5')
  await page.getByLabel('Carbs').fill('4,7')
  await page.getByLabel('Fat').fill('1,5')
  // An empty unit row is there already, with a word on what units are for
  await expect(page.getByText(/^Optional\. Lets you log in pieces/)).toBeVisible()
  await page.getByLabel('Unit', { exact: true }).fill('Glas')
  await page.getByLabel('Weight').fill('250')
  // One way to save: no "only save" link, and no line telling you to type the values
  await expect(page.getByRole('button', { name: 'Only save the food' })).toHaveCount(0)
  await expect(page.getByText('or enter them yourself')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save to my foods' }).click()

  // Straight on to the amount, which knows the new unit
  const sheet = page.getByRole('dialog', { name: 'Halfvolle melk' })
  await expect(sheet.getByText('46 kcal per 100 ml · 1 glas = 250 ml')).toBeVisible()
  await expect(sheet.getByText('Saved to your foods')).toHaveCount(0)
  await sheet.getByRole('radio', { name: 'Glas' }).click()
  await expect(sheet.getByText('= 250 ml', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Log to lunch' }).click()
  await expect(page.getByRole('status')).toContainText('Logged to lunch')
  await expect(page.getByRole('status')).toContainText('Halfvolle melk · 1 glas · 115 kcal')
})

// A 1×1 pixel PNG: the app shrinks it like a real photo, the pretend functions read it.
const tinyPng = {
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
}

test('fill in a new food by scanning its nutrition label', async ({ page }) => {
  await page.goto('/#/add/breakfast')
  await page.getByRole('button', { name: /Create a new food/ }).click()
  await page.getByLabel('Name').fill('Skyr naturel')
  await page.getByRole('button', { name: 'Scan nutrition label' }).click()

  // No camera in the test browser: choose a photo instead
  await expect(page.getByRole('heading', { name: 'Scan the label' })).toBeVisible()
  await page.locator('.label-camera input[type=file]').setInputFiles({ ...tinyPng, name: 'label.png' })

  await expect(page.getByText('Read from the label.')).toBeVisible()
  await expect(page.getByLabel('Calories')).toHaveValue('63')
  await expect(page.getByLabel('Protein')).toHaveValue('11')
  await expect(page.getByLabel('Unit', { exact: true })).toHaveValue('Portion')
  await expect(page.getByLabel('Weight')).toHaveValue('150')
  await expect(page.getByRole('button', { name: 'Scan again' })).toBeVisible()
})

test('log a meal with AI, picking the meal and fixing a guessed amount', async ({ page }) => {
  // Straight from the diary: the AI answers on Add food
  await page.goto('/#/')
  const field = page.getByRole('form', { name: 'Log with AI' })
  await field.getByLabel('Describe what you ate').fill('Bowl of oats with a banana and a spoon of peanut butter')
  await field.getByRole('button', { name: 'Send' }).click()

  // Result screen: nothing can be added until a meal is picked
  await expect(page.getByText('AI estimate · 3 items')).toBeVisible()
  const meal = page.getByRole('combobox', { name: 'Meal' })
  await expect(meal).toHaveValue('')
  await expect(meal.locator('option:checked')).toHaveText('Choose meal')
  await expect(page.getByRole('button', { name: 'Choose a meal first' })).toBeDisabled()
  await meal.selectOption('breakfast')

  // Correct the guessed amount
  await expect(page.getByText('Guessed')).toBeVisible()
  await page.getByRole('button', { name: 'Change amount of Pindakaas, now 15 grams' }).click()
  await page.getByRole('dialog', { name: 'Pindakaas' }).getByLabel('Amount in grams').fill('20')
  await page.getByRole('button', { name: 'Use this amount' }).click()
  await expect(page.getByText('Guessed')).toHaveCount(0)

  await page.getByRole('button', { name: 'Log 3 items to breakfast' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.getByText('Pindakaas')).toBeVisible()
  await expect(page.getByText('· 20 g')).toBeVisible()
})

test('the AI card’s camera button opens the meal camera; Close leaves no photo, a chosen one shows', async ({
  page,
}) => {
  await page.goto('/#/add/breakfast')
  await page.getByRole('button', { name: 'Take a photo' }).click()

  // No camera in the test browser: the error replaces the hint, choosing a photo still works
  const camera = page.getByRole('dialog', { name: 'Snap your meal' })
  await expect(camera).toBeVisible()
  await expect(camera.getByText('Camera not available')).toBeVisible()
  await expect(camera.getByRole('button', { name: 'Take photo' })).toBeDisabled()
  await expect(camera.getByRole('button', { name: 'Choose a photo' })).toBeVisible()
  await expect(camera.getByText("The AI estimates what's on it.", { exact: false })).toBeVisible()
  await expect(page.locator('.label-frame')).toHaveCount(0)

  await camera.getByRole('button', { name: 'Close camera' }).click()
  await expect(camera).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Take a photo' }).click()
  await camera.locator('input[type=file]').setInputFiles({ ...tinyPng, name: 'meal.png' })
  await expect(camera).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible()
})

test('a photo from the diary’s quick log goes straight to the AI', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('form', { name: 'Log with AI' }).getByRole('button', { name: 'Take a photo' }).click()
  const camera = page.getByRole('dialog', { name: 'Snap your meal' })
  await camera.locator('input[type=file]').setInputFiles({ ...tinyPng, name: 'meal.png' })
  await expect(page.getByText('AI estimate · 3 items')).toBeVisible()
})

test('move a logged item to another meal', async ({ page }) => {
  await page.goto('/#/')
  const meal = (name: string) => page.locator('section.meal', { has: page.getByRole('heading', { name }) })

  await meal('Breakfast')
    .getByRole('button', { name: /^Edit Skyr naturel/ })
    .click()
  const sheet = page.getByRole('dialog', { name: /^Skyr naturel/ })
  await expect(sheet).toContainText('Edit log')
  await expect(sheet).toContainText('63 kcal per 100 g')
  const meals = sheet.getByRole('radiogroup', { name: 'Meal' })
  await expect(meals.getByRole('radio', { name: 'Breakfast' })).toHaveAttribute('aria-checked', 'true')

  await meals.getByRole('radio', { name: 'Lunch' }).click()
  await sheet.getByRole('button', { name: 'Save changes' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Moved to lunch')
  await expect(meal('Lunch').getByRole('button', { name: /^Edit Skyr naturel.*, 250 g, 158 kcal$/ })).toBeVisible()
  await expect(meal('Breakfast').getByRole('button', { name: /^Edit Skyr naturel/ })).toHaveCount(0)
})

test('change a logged item in its unit, then back to grams', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  const banana = breakfast.getByRole('button', { name: /^Edit Banaan/ })

  await banana.click()
  const sheet = page.getByRole('dialog', { name: /^Banaan/ })
  const amountIn = sheet.getByRole('radiogroup', { name: 'Amount in' })
  await expect(amountIn.getByRole('radio', { name: 'Grams' })).toHaveAttribute('aria-checked', 'false')
  await expect(amountIn.getByRole('radio', { name: 'Piece' })).toHaveAttribute('aria-checked', 'true')
  const pieces = sheet.getByLabel('Amount in piece')
  await expect(pieces).toHaveValue('1')
  await expect(sheet).toContainText('= 120 g')

  await pieces.fill('2')
  await expect(sheet).toContainText('= 240 g')
  await sheet.getByRole('button', { name: 'Save changes' }).click()
  await expect(sheet).toBeHidden()
  await expect(banana).toHaveAccessibleName('Edit Banaan, 2 × piece, 214 kcal')

  // Back in grams: about the same amount, and the unit is gone once saved
  await banana.click()
  await amountIn.getByRole('radio', { name: 'Grams' }).click()
  const grams = sheet.getByLabel('Amount in grams')
  await expect(grams).toHaveValue('240')
  await expect(sheet).not.toContainText('= ')
  await grams.fill('150')
  await sheet.getByRole('button', { name: 'Save changes' }).click()
  await expect(banana).toHaveAccessibleName('Edit Banaan, 150 g, 134 kcal')
})

test('change an item logged in grams to a unit of its food; a food without units has no switch', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  const oats = breakfast.getByRole('button', { name: /^Edit Havermout/ })

  await oats.click()
  const sheet = page.getByRole('dialog', { name: /^Havermout/ })
  const amountIn = sheet.getByRole('radiogroup', { name: 'Amount in' })
  await expect(sheet.getByText('Amount in', { exact: true })).toBeVisible()
  await expect(amountIn.getByRole('radio', { name: 'Grams' })).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.getByLabel('Amount in grams')).toHaveValue('60')

  await amountIn.getByRole('radio', { name: 'Bowl' }).click()
  const bowls = sheet.getByLabel('Amount in bowl')
  await expect(bowls).toHaveValue('1')
  await expect(sheet).toContainText('= 60 g')
  await bowls.fill('2')
  await sheet.getByRole('button', { name: 'Save changes' }).click()
  await expect(sheet).toBeHidden()
  await expect(oats).toHaveAccessibleName('Edit Havermout (AH), 2 × bowl, 446 kcal')

  await breakfast.getByRole('button', { name: /^Edit Skyr naturel/ }).click()
  const skyr = page.getByRole('dialog', { name: /^Skyr naturel/ })
  await expect(skyr.getByLabel('Amount in grams')).toHaveValue('250')
  await expect(skyr.getByRole('radiogroup', { name: 'Amount in' })).toHaveCount(0)
  await expect(skyr.getByText('Amount in', { exact: true })).toHaveCount(0)
})

test('remove a logged item and undo it', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  const rows = breakfast.getByRole('button', { name: /^Edit / })
  await expect(rows.nth(2)).toHaveAccessibleName(/^Edit Banaan, 1 piece/)

  await rows.nth(2).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from log' }).click()
  const bar = page.getByRole('status')
  await expect(bar).toContainText('Removed from breakfast')
  await expect(bar).toContainText('Banaan · 1 piece')
  await expect(rows).toHaveCount(2)

  await bar.getByRole('button', { name: 'Undo' }).click()
  // Back as it was: in a unit, and in its old place
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(2)).toHaveAccessibleName(/^Edit Banaan, 1 piece/)
})

/** Slides a row left by `dx` px with the mouse, in steps the way a finger would. */
async function slideLeft(page: Page, row: Locator, dx: number) {
  const box = await row.boundingBox()
  if (!box) throw new Error('row not visible')
  const y = box.y + box.height / 2
  const x = box.x + box.width - 40
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - dx, y, { steps: 10 })
  await page.mouse.up()
}

test('slide a logged item left to remove it, and undo it', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  const rows = breakfast.getByRole('button', { name: /^Edit / })
  const banaan = breakfast.getByRole('button', { name: /^Edit Banaan/ })
  const remove = page.getByRole('button', { name: 'Remove Banaan from log' })
  await expect(rows).toHaveCount(3)
  // Closed rows have no Remove button
  await expect(remove).toHaveCount(0)

  // A short slide snaps back closed
  await slideLeft(page, banaan, 30)
  await expect(remove).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Further, and it stays open; tapping the open row closes it without opening the edit sheet
  await slideLeft(page, banaan, 70)
  await expect(remove).toBeVisible()
  await banaan.click()
  await expect(remove).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await slideLeft(page, banaan, 70)
  await remove.click()
  const bar = page.getByRole('status')
  await expect(bar).toContainText('Removed from breakfast')
  await expect(bar).toContainText('Banaan · 1 piece')
  await expect(rows).toHaveCount(2)

  await bar.getByRole('button', { name: 'Undo' }).click()
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(2)).toHaveAccessibleName(/^Edit Banaan, 1 piece/)
})

test('a long slide removes a logged item without tapping Remove', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  const rows = breakfast.getByRole('button', { name: /^Edit / })
  await expect(rows).toHaveCount(3)

  await slideLeft(page, breakfast.getByRole('button', { name: /^Edit Banaan/ }), 260)
  await expect(page.getByRole('status')).toContainText('Removed from breakfast')
  await expect(rows).toHaveCount(2)
})

test('log a suggestion in an empty meal with one tap, and undo it', async ({ page }) => {
  await page.goto('/#/')
  const section = (name: string) => page.locator('section.meal', { has: page.getByRole('heading', { name }) })
  const logButtons = (name: string) => section(name).getByRole('button', { name: /^Log / })

  // Meals with entries suggest nothing; empty ones suggest saved meals first, then foods
  await expect(section('Breakfast').getByText('Suggested')).toHaveCount(0)
  await expect(logButtons('Dinner')).toHaveCount(3)
  await expect(logButtons('Dinner').nth(0)).toHaveAccessibleName('Log Brood met kip')
  await expect(logButtons('Dinner').nth(1)).toHaveAccessibleName('Log Kip met rijst')
  await expect(logButtons('Dinner').nth(2)).toHaveAccessibleName('Log Kipfilet')
  await expect(section('Dinner')).toContainText('362 kcal · 34 g protein')
  // A food comes with the amount you used last time
  await expect(section('Snacks')).toContainText('Skyr naturel')
  await expect(section('Snacks')).toContainText('130 g · 82 kcal · 14 g protein')

  // Only the + logs: the row itself does nothing
  await section('Snacks').getByText('Skyr naturel').click()
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/$/)

  await section('Snacks').getByRole('button', { name: 'Log Skyr naturel' }).click()
  const toast = page.getByRole('status')
  await expect(toast).toContainText('Logged to snacks')
  await expect(toast).toContainText('Skyr naturel · 130 g · 82 kcal')
  await expect(section('Snacks').getByRole('button', { name: /^Edit Skyr naturel/ })).toBeVisible()
  await expect(section('Snacks').getByText('Suggested')).toHaveCount(0)

  // Undo empties the meal again, and its suggestions come back
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(section('Snacks').getByRole('button', { name: /^Edit / })).toHaveCount(0)
  await expect(section('Snacks').getByRole('button', { name: 'Log Skyr naturel' })).toBeVisible()

  // A saved meal logs all its items; once undone, it's the most recently logged one, so first
  await section('Dinner').getByRole('button', { name: 'Log Kip met rijst' }).click()
  await expect(toast).toContainText('Kip met rijst · 2 items · 428 kcal')
  await expect(section('Dinner').getByRole('button', { name: /^Edit / })).toHaveCount(2)
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(logButtons('Dinner').nth(0)).toHaveAccessibleName('Log Kip met rijst')

  // Other days suggest nothing
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByText('Suggested')).toHaveCount(0)
})

test('clear a meal from its menu, which works by keyboard too', async ({ page }) => {
  await page.goto('/#/')
  const section = (name: string) =>
    page.locator('section.meal', { has: page.getByRole('heading', { name, exact: true }) })

  // An empty meal can only be copied
  await section('Dinner').getByRole('button', { name: 'Meal options' }).click()
  const dinnerMenu = page.getByRole('menu', { name: 'Dinner options' })
  await expect(dinnerMenu.getByRole('menuitem', { name: 'Copy previous meal' })).toBeFocused()
  await expect(dinnerMenu.getByRole('menuitem', { name: 'Save as meal' })).toBeDisabled()
  await expect(dinnerMenu.getByRole('menuitem', { name: 'Clear meal' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dinnerMenu).toHaveCount(0)
  await expect(section('Dinner').getByRole('button', { name: 'Meal options' })).toBeFocused()

  // Breakfast: arrow down to Clear meal, then confirm
  const breakfast = section('Breakfast')
  await expect(breakfast.locator('.entry')).not.toHaveCount(0)
  await breakfast.getByRole('button', { name: 'Meal options' }).click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Clear meal' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('alertdialog', { name: 'Clear breakfast?' }).getByRole('button', { name: 'Clear meal' }).click()
  await expect(page.getByRole('status')).toHaveText('Cleared breakfast')
  await expect(breakfast.locator('.entry')).toHaveCount(0)
})

test('see which foods a macro came from, per food across meals', async ({ page }) => {
  await page.goto('/#/')
  const protein = page.getByRole('button', { name: /^Protein/ })
  await protein.click()

  const sheet = page.getByRole('dialog', { name: "Today's sources" })
  await expect(sheet.getByRole('radio', { name: 'Protein' })).toBeChecked()
  const rows = sheet.getByRole('listitem')
  await expect(rows.first()).toContainText('Skyr naturel')
  await expect(rows.first()).toContainText('72%')
  // Banaan was eaten twice: one row, both meals
  await expect(rows.filter({ hasText: 'Banaan' })).toContainText('Breakfast, lunch')

  // Calories rank the foods differently
  await sheet.getByRole('radio', { name: 'Kcal' }).click()
  await expect(rows.first()).toContainText('Havermout')
  await expect(rows.first()).toContainText('223 kcal')

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(protein).toBeFocused()

  // On another day the title doesn't say "today"
  await page.getByRole('button', { name: 'Previous day' }).click()
  await page.getByRole('button', { name: /^Calories/ }).click()
  await expect(page.getByRole('dialog', { name: 'Sources' })).toContainText('Yesterday')
})

test('delete a saved meal through the confirm dialog', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'My foods' }).click()
  await page.getByRole('link', { name: 'Meals' }).click()
  const card = page.locator('section.saved-meal', { has: page.getByRole('heading', { name: 'Usual breakfast' }) })
  const deleteButton = card.getByRole('button', { name: 'Delete' })

  // Escape cancels, and focus goes back to the button that opened it
  await deleteButton.click()
  const confirm = page.getByRole('alertdialog', { name: 'Delete “Usual breakfast”?' })
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(deleteButton).toBeFocused()
  await expect(card).toBeVisible()

  // Confirming deletes it
  await deleteButton.click()
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(card).toHaveCount(0)
})

test('change the daily targets', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Calories').fill('2100')
  await page.getByRole('button', { name: 'Save targets' }).click()
  await expect(page.getByRole('status')).toHaveText('Saved')

  await page.getByRole('link', { name: 'Log', exact: true }).click()
  await expect(page.getByText('of 2.100 kcal daily goal')).toBeVisible()
})

test('look back at a week and a month in Stats', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Stats' }).click()
  await expect(page.getByRole('heading', { name: 'Stats' })).toBeVisible()

  // This week: today isn't counted yet, and there's no next week
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked()
  await expect(page.getByText(/^This week · /)).toBeVisible()
  await expect(page.getByText(/today not counted yet/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled()
  await expect(page.getByText(/^Best so far: \d+ days?$/)).toBeVisible()

  // Last week can be opened, and stays open on reload
  await page.getByRole('button', { name: 'Previous week' }).click()
  await expect(page.getByText(/^Last week · /)).toBeVisible()
  await expect(page.getByText(/\d+ of \d+ days? on target/)).toBeVisible()
  await expect(page.getByText(/today not counted yet/)).toHaveCount(0)
  await page.reload()
  await expect(page.getByText(/^Last week · /)).toBeVisible()

  // The month adds its weeks
  await page.getByRole('radio', { name: 'Month' }).click()
  await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled()
  const weeks = page.getByRole('region', { name: 'Average per week' })
  await expect(weeks.getByText('this week')).toBeVisible()
})

test('set your weight on Stats and follow it towards the target', async ({ page }) => {
  // ?plan: the mock's plan to go from 82 to 78 kg, started 33 days ago; the last weigh-in is 80.6.
  await page.goto('/?plan#/stats')
  const card = page.getByRole('region', { name: 'Weight' })
  const chart = card.getByRole('img')
  await expect(card.getByText('80.6', { exact: true })).toBeVisible()
  await expect(card.getByText(`−1.4 kg since ${inDays(-33, { day: 'numeric', month: 'short' })}`)).toBeVisible()
  await expect(card.getByText('2.6 kg to go')).toBeVisible()
  await expect(card.getByText('1.4 of 4 kg lost')).toBeVisible()
  await expect(card.getByText('Target 78 kg')).toBeVisible()
  await expect(chart).toHaveAccessibleName(
    `Weight going down from 82.0 to 80.6 kg since ${inDays(-33, { day: 'numeric', month: 'long' })}, with 2.6 kg to go to the 78 kg target`,
  )
  const points = chart.locator('circle')
  await expect(points).toHaveCount(6) // the plan's start and five weigh-ins

  // The period doesn't change it
  await page.getByRole('button', { name: 'Previous week' }).click()
  await expect(card.getByText('80.6', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Month' }).click()
  await expect(card.getByText('2.6 kg to go')).toBeVisible()

  // Today's weigh-in, starting from the latest one
  await card.getByRole('button', { name: 'Set weight' }).click()
  let sheet = page.getByRole('dialog', { name: 'Set weight' })
  await expect(
    sheet.getByText(`Today · ${inDays(0, { weekday: 'short', day: 'numeric', month: 'short' })}`),
  ).toBeVisible()
  await expect(sheet.getByLabel('Day')).toHaveValue(isoDay(0))
  await expect(sheet.getByLabel('Day')).toHaveAttribute('max', isoDay(0))
  const weight = sheet.getByLabel('Weight in kilograms')
  await expect(weight).toHaveValue('80,6')
  await weight.fill('29')
  await expect(sheet.getByRole('button', { name: 'Save weight' })).toBeDisabled()
  await weight.fill('301')
  await expect(sheet.getByRole('button', { name: 'Save weight' })).toBeDisabled()
  await weight.fill('80,2')
  await sheet.getByRole('button', { name: 'Save weight' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Weight saved')
  await expect(card.getByText('80.2', { exact: true })).toBeVisible()
  await expect(card.getByText('1.8 of 4 kg lost')).toBeVisible()
  await expect(card.getByText('2.2 kg to go')).toBeVisible()
  await expect(points).toHaveCount(7)

  // Saving today again replaces it
  await card.getByRole('button', { name: 'Set weight' }).click()
  await expect(weight).toHaveValue('80,2')
  await weight.fill('80,4')
  await sheet.getByRole('button', { name: 'Save weight' }).click()
  await expect(card.getByText('80.4', { exact: true })).toBeVisible()
  await expect(points).toHaveCount(7)

  // An earlier day adds a point there, and the latest stays the latest
  await card.getByRole('button', { name: 'Set weight' }).click()
  sheet = page.getByRole('dialog', { name: 'Set weight' })
  await sheet.getByLabel('Day').fill(isoDay(-5))
  await expect(sheet.getByText(inDays(-5, { weekday: 'short', day: 'numeric', month: 'short' }))).toBeVisible()
  await expect(
    sheet.getByText(`Last time: 81.0 kg on ${inDays(-9, { weekday: 'short', day: 'numeric', month: 'short' })}.`),
  ).toBeVisible()
  await weight.fill('80,9')
  await sheet.getByRole('button', { name: 'Save weight' }).click()
  await expect(page.getByRole('status')).toHaveText('Weight saved')
  await expect(points).toHaveCount(8)
  await expect(card.getByText('80.4', { exact: true })).toBeVisible()
})

test('without a target the weight card has no progress; the calculator starts from your latest weigh-in', async ({
  page,
}) => {
  // No plan: the last 12 weeks, counted from the first weigh-in in them
  await page.goto('/#/stats')
  const card = page.getByRole('region', { name: 'Weight' })
  await expect(card.getByText('80.6', { exact: true })).toBeVisible()
  await expect(card.getByText(`−1.3 kg since ${inDays(-30, { day: 'numeric', month: 'short' })}`)).toBeVisible()
  await expect(card.getByText(/kg to go/)).toHaveCount(0)
  await expect(card.getByText(/^Target/)).toHaveCount(0)

  // The calculator's weight starts at the latest weigh-in; plan to gain from it
  await page.goto('/#/settings/calculator/1')
  await expect(page.getByLabel('Weight')).toHaveValue('80,6')
  await page.getByLabel('Age').fill('34')
  await page.getByLabel('Height').fill('180')
  await page.getByRole('button', { name: 'Next: your goal' }).click()
  await page.getByRole('radio', { name: 'Gain' }).click()
  await page.getByLabel('Target weight').fill('84')
  await page.getByRole('button', { name: 'See my targets' }).click()
  await page.getByRole('button', { name: 'Save as my targets' }).click()

  // The plan starts today at 80.6 kg
  await page.getByRole('link', { name: 'Stats' }).click()
  await expect(card.getByText('0 of 3.4 kg gained')).toBeVisible()
  await expect(card.getByText('Target 84 kg')).toBeVisible()
  await expect(card.getByRole('img').locator('circle')).toHaveCount(1)
})

test('page through Open Food Facts results with Show more', async ({ page }) => {
  // A fake Open Food Facts: 30 matches, of which 28 have nutrition values, on two pages
  await page.route('https://search.openfoodfacts.org/search?**', (route) => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page'))
    const numbers = pageNumber === 1 ? [1, 25] : [26, 30]
    const hits = []
    for (let n = numbers[0]; n <= numbers[1]; n++) {
      const values = n === 3 || n === 27 ? {} : { 'energy-kcal_100g': 600 }
      hits.push({ code: `87100000000${n}`, product_name: `Pindakaas ${n}`, brands: 'Calvé', nutriments: values })
    }
    route.fulfill({ json: { hits, count: 30, page: pageNumber, page_count: 2, facets: {} } })
  })
  await page.goto('/#/add/breakfast')
  await page.getByPlaceholder('Search your foods').fill('pindakaas')

  await expect(page.getByText('24 of 30 matches shown')).toBeVisible()
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('button', { name: /^Pindakaas 30/ })).toBeVisible()
  // The last page: the two without values are never listed, and there's nothing more to load
  await expect(page.getByText('28 of 30 matches have nutrition values')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
})

// A product on Open Food Facts with all its values and a portion size on the pack
const pudding = {
  code: '4056489000017',
  product_name: 'Proteïnepudding',
  brands: 'Milbona',
  serving_quantity: 150,
  nutriments: { 'energy-kcal_100g': 98, proteins_100g: 11, carbohydrates_100g: 3.4, fat_100g: 4.3 },
}

/** Search Open Food Facts on Add food, answered with the pudding. */
async function searchPudding(page: Page) {
  await page.getByPlaceholder('Search your foods').fill('')
  await page.getByPlaceholder('Search your foods').fill('pudding')
  await expect(page.getByText('New foods', { exact: true })).toBeVisible()
}

test('a new product from Open Food Facts is saved to your foods when you log it', async ({ page }) => {
  await page.route('https://search.openfoodfacts.org/search?**', (route) =>
    route.fulfill({ json: { hits: [pudding], count: 1, page: 1, page_count: 1, facets: {} } }),
  )
  await page.goto('/#/add/breakfast')
  await searchPudding(page)
  // A + like your own foods have, no "Save" pill
  const row = page.getByRole('button', { name: /^Proteïnepudding/ })
  await expect(row.getByText('Save', { exact: true })).toHaveCount(0)
  await row.click()

  // The usual amount sheet, for a food that isn't saved yet
  const sheet = page.getByRole('dialog', { name: 'Proteïnepudding' })
  await expect(sheet.getByText('98 kcal per 100 g', { exact: true })).toBeVisible()
  await expect(sheet.getByText('1 portion = 150 g')).toBeVisible()
  await expect(sheet.getByText('Saved to your foods')).toHaveCount(0)
  await expect(sheet.getByText('First time logging this', { exact: false })).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Save and log to breakfast' })).toBeVisible()

  // Closing it saves nothing: the product is still a new food
  await sheet.getByRole('button', { name: 'Close' }).click()
  await searchPudding(page)
  await expect(page.getByText('Your foods', { exact: true })).toHaveCount(0)

  // Save and log: logged, and one of your foods from now on
  await page.getByRole('button', { name: /^Proteïnepudding/ }).click()
  await sheet.getByRole('button', { name: 'Save and log to breakfast' }).click()
  await expect(page.getByRole('status')).toContainText('Logged to breakfast')
  await expect(page.getByRole('status')).toContainText('Proteïnepudding · 1 portion · 147 kcal')
  await expect(page.getByText('Your foods', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '1 portion Proteïnepudding logged. Log another' })).toBeVisible()

  // Searching again lists it under your foods, which go straight to the usual "Log"
  await searchPudding(page)
  await expect(page.getByText('Your foods', { exact: true })).toBeVisible()
  await page
    .getByRole('button', { name: /^Proteïnepudding/ })
    .first()
    .click()
  await expect(sheet.getByRole('button', { name: 'Log to breakfast' })).toBeVisible()
})

test('check a new product’s values before logging it, without saving them yet', async ({ page }) => {
  await page.route('https://search.openfoodfacts.org/search?**', (route) =>
    route.fulfill({ json: { hits: [pudding], count: 1, page: 1, page_count: 1, facets: {} } }),
  )
  await page.goto('/#/add/breakfast')
  await searchPudding(page)
  await page.getByRole('button', { name: /^Proteïnepudding/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Proteïnepudding' })

  // The back arrow returns to the sheet as it was
  await sheet.getByRole('button', { name: /Edit this food/ }).click()
  await expect(page.getByRole('heading', { name: 'Edit food' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete food' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(sheet.getByText('98 kcal per 100 g', { exact: true })).toBeVisible()

  // "Use these values" takes the new calories back to the sheet
  await sheet.getByRole('button', { name: /Edit this food/ }).click()
  await page.getByLabel('Calories').fill('120')
  await page.getByRole('button', { name: 'Use these values' }).click()
  await expect(sheet.getByText('120 kcal per 100 g', { exact: true })).toBeVisible()

  // …but nothing is saved yet
  await sheet.getByRole('button', { name: 'Close' }).click()
  await searchPudding(page)
  await expect(page.getByText('Your foods', { exact: true })).toHaveCount(0)

  // Until it's logged: then with the checked values
  await page.getByRole('button', { name: /^Proteïnepudding/ }).click()
  await sheet.getByRole('button', { name: /Edit this food/ }).click()
  await page.getByLabel('Calories').fill('120')
  await page.getByRole('button', { name: 'Use these values' }).click()
  await sheet.getByRole('button', { name: 'Save and log to breakfast' }).click()
  await expect(page.getByRole('status')).toContainText('Proteïnepudding · 1 portion · 180 kcal')
})

test('a scanned barcode of a product with all its values opens the amount sheet, unsaved', async ({ page }) => {
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', (route) =>
    route.fulfill({ json: { status: 1, product: pudding } }),
  )
  await page.goto('/#/add/breakfast')
  await page.getByRole('button', { name: 'Scan barcode' }).click()
  await page.getByPlaceholder('Or type the barcode').fill(pudding.code)
  await page.getByRole('button', { name: 'Go' }).click()

  const sheet = page.getByRole('dialog', { name: 'Proteïnepudding' })
  await expect(sheet.getByRole('button', { name: 'Save and log to breakfast' })).toBeVisible()
  await expect(sheet.getByText('1 portion = 150 g')).toBeVisible()
})

test('find one of your foods, rename it and see it in the list', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'My foods' }).click()
  await expect(page).toHaveURL(/#\/foods$/)
  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible()

  // Meals is the other view of the same tab; Back returns to Foods
  const views = page.getByRole('navigation', { name: 'Show' })
  await views.getByRole('link', { name: 'Meals' }).click()
  await expect(page.getByRole('heading', { name: 'Usual breakfast' })).toBeVisible()
  await page.goBack()
  await expect(views.getByRole('link', { name: 'Foods' })).toHaveAttribute('aria-current', 'page')

  // The search box keeps its height however long the list is (flex once stretched or squashed it)
  const search = page.getByRole('searchbox', { name: 'Search your foods' })
  const searchHeight = async () => (await page.locator('.search-field').boundingBox())?.height
  await expect(page.getByText('34 foods · A–Z')).toBeVisible()
  expect(await searchHeight()).toBe(52)
  await search.fill('zzz')
  await expect(page.getByText('No foods match “zzz”')).toBeVisible()
  expect(await searchHeight()).toBe(52)
  // × empties the search and brings the whole list back
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(search).toHaveValue('')
  await expect(page.getByText('34 foods · A–Z')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clear search' })).toHaveCount(0)

  await search.fill('kip')
  await expect(page.getByText('1 match', { exact: true })).toBeVisible()
  expect(await searchHeight()).toBe(52)
  await page.getByRole('button', { name: /^Kipfilet/ }).click()
  await expect(page.getByRole('heading', { name: 'Edit food' })).toBeVisible()
  await page.getByLabel('Name').fill('Kipfilet gegrild')
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page.getByRole('status')).toHaveText('Saved Kipfilet gegrild')
  await expect(page.getByRole('button', { name: /^Kipfilet gegrild AH/ })).toBeVisible()
})

test('edit a food that has a unit: its fields stand out from the units card', async ({ page }) => {
  await page.goto('/#/foods')
  await page.getByRole('button', { name: /^Havermout AH · 1 bowl = 60 g/ }).click()
  await expect(page.getByRole('heading', { name: 'Edit food' })).toBeVisible()
  const unit = page.getByLabel('Unit', { exact: true })
  await expect(unit).toHaveValue('Bowl')
  // A rule for another unit card once painted the card in the fields' colour
  const field = await unit.evaluate((el) => el.ownerDocument.defaultView?.getComputedStyle(el).backgroundColor)
  const card = await page
    .locator('.unit-card')
    .evaluate((el) => el.ownerDocument.defaultView?.getComputedStyle(el).backgroundColor)
  expect(field).toBeTruthy()
  expect(field).not.toBe(card)
  // The food has a unit, so the hint about units is gone
  await expect(page.getByText(/^Optional\. Lets you log in pieces/)).toHaveCount(0)
})

test('Show more loads the rest of your foods', async ({ page }) => {
  await page.goto('/#/foods')
  await expect(page.getByText('34 foods · A–Z')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Havermout AH · 1 bowl = 60 g/ })).toBeVisible()
  await expect(page.getByText('30 of 34 foods shown')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Zilvervliesrijst/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('button', { name: /^Zilvervliesrijst/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
  await expect(page.getByText(/foods shown/)).toHaveCount(0)
  // Someone else's food is never listed
  await expect(page.getByRole('button', { name: /^Hagelslag/ })).toHaveCount(0)
})

test('create a food from My foods, then delete it', async ({ page }) => {
  await page.goto('/#/foods')
  await page.getByRole('button', { name: /Create a new food/ }).click()
  await expect(page.getByRole('heading', { name: 'New food' })).toBeVisible()
  await expect(page.getByRole('button', { name: /add to/ })).toHaveCount(0)
  await page.getByLabel('Name').fill('Aardbeien')
  await page.getByLabel('Calories').fill('32')
  await page.getByLabel('Protein').fill('0,7')
  await page.getByLabel('Carbs').fill('7,7')
  await page.getByLabel('Fat').fill('0,3')
  await page.getByRole('button', { name: 'Save to my foods' }).click()

  await expect(page.getByRole('status')).toHaveText('Saved Aardbeien')
  await expect(page.getByText('35 foods · A–Z')).toBeVisible()
  await page.getByRole('button', { name: /^Aardbeien/ }).click()
  await page.getByRole('button', { name: 'Delete food' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete food' }).click()

  await expect(page.getByRole('status')).toHaveText('Deleted Aardbeien')
  await expect(page.getByText('34 foods · A–Z')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Aardbeien/ })).toHaveCount(0)
})

// A day as the date field holds it: local YYYY-MM-DD.
function isoDay(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// The calculator's dates, written the way the app writes them.
function inDays(days: number, options: Intl.DateTimeFormatOptions): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toLocaleDateString('en-GB', options)
}

/** Fills in step 1 of the calculator and goes on to step 2. */
async function aboutYou(
  page: import('@playwright/test').Page,
  answers: { sex?: 'Male' | 'Female'; age: string; height: string; weight: string; workouts?: string },
) {
  if (answers.sex) await page.getByRole('radio', { name: answers.sex, exact: true }).click()
  await page.getByLabel('Age').fill(answers.age)
  await page.getByLabel('Height').fill(answers.height)
  await page.getByLabel('Weight').fill(answers.weight)
  if (answers.workouts) await page.getByRole('radio', { name: answers.workouts, exact: true }).click()
  await page.getByRole('button', { name: 'Next: your goal' }).click()
}

test('work out the daily targets with the calculator', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByText('Not sure what to aim for?')).toBeVisible()
  await page.getByRole('button', { name: 'Calculate' }).click()

  // Step 1: about you, starting from the defaults.
  await expect(page.getByRole('heading', { name: 'About you' })).toBeVisible()
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0) // no tab bar
  await expect(page.getByRole('radio', { name: 'Male', exact: true })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: /Mostly sitting/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: '3–4' })).toHaveAttribute('aria-checked', 'true')
  const next = page.getByRole('button', { name: 'Next: your goal' })
  await expect(next).toBeDisabled()
  await page.getByLabel('Age').fill('14') // too young
  await page.getByLabel('Height').fill('180')
  await page.getByLabel('Weight').fill('82')
  await expect(next).toBeDisabled()
  await aboutYou(page, { age: '34', height: '180', weight: '82' })

  // Step 2: your goal.
  await expect(page.getByRole('heading', { name: 'Your goal' })).toBeVisible()
  await expect(page.getByText('Step 2 of 3')).toBeVisible()
  await expect(page.getByText('2.450kcal')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Lose' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('Enter a weight below your 82 kg now')).toBeVisible()
  const seeTargets = page.getByRole('button', { name: 'See my targets' })
  await expect(seeTargets).toBeDisabled()
  await page.getByLabel('Target weight').fill('85') // the wrong side for losing weight
  await expect(seeTargets).toBeDisabled()
  await page.getByLabel('Target weight').fill('78')
  await expect(page.getByText('4 kg below your 82 kg now')).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Easy/ })).toHaveAccessibleName(
    'Easy 0,25 kg per week · about 16 weeks 2.175 kcal',
  )
  await expect(page.getByRole('radio', { name: /^Steady/ })).toHaveAccessibleName(
    'Steady 0,4 kg per week · about 10 weeks 2.010 kcal',
  )
  await expect(page.getByRole('radio', { name: /^Steady/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: /^Fast/ })).toHaveAccessibleName(
    'Fast 0,6 kg per week · about 7 weeks 1.790 kcal',
  )

  // Gain shows its own paces; Maintain hides the target and the pace.
  await page.getByRole('radio', { name: 'Gain' }).click()
  await page.getByLabel('Target weight').fill('85')
  await expect(page.getByText('3 kg above your 82 kg now')).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Steady/ })).toHaveAccessibleName(
    'Steady 0,25 kg per week · about 12 weeks 2.725 kcal',
  )
  await page.getByRole('radio', { name: 'Maintain' }).click()
  await expect(page.getByLabel('Target weight')).toHaveCount(0)
  await expect(page.getByText('How fast')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Lose' }).click()
  await page.getByLabel('Target weight').fill('78')

  // Back keeps the answers.
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByLabel('Age')).toHaveValue('34')
  await page.getByRole('button', { name: 'Next: your goal' }).click()
  await expect(page.getByLabel('Target weight')).toHaveValue('78')
  await seeTargets.click()

  // Step 3: your targets.
  await expect(page.getByRole('heading', { name: 'Your targets' })).toBeVisible()
  await expect(page.getByText('Step 3 of 3')).toBeVisible()
  await expect(page.getByText('2.010kcal')).toBeVisible()
  await expect(page.getByText('440 under your maintenance of about 2.450')).toBeVisible()
  await expect(page.getByText('140 g1,8 g per kg')).toBeVisible()
  await expect(page.getByText('223 gthe rest')).toBeVisible()
  await expect(page.getByText('62 g0,8 g per kg')).toBeVisible()
  await expect(page.getByText('Target weight78 kg')).toBeVisible()
  await expect(page.getByText('Pace0,4 kg per week')).toBeVisible()
  const arrival = inDays(70, { day: 'numeric', month: 'short', year: 'numeric' })
  await expect(page.getByText(`You get there around${arrival}`)).toBeVisible()
  await page.getByRole('button', { name: 'Save as my targets' }).click()

  // Back in Settings with the new targets.
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(page.getByRole('status')).toHaveText('Targets saved')
  await expect(page.getByLabel('Calories')).toHaveValue('2010')
  await expect(page.getByLabel('Protein')).toHaveValue('140')
  await expect(page.getByText('Calculated for you')).toBeVisible()
  await expect(page.getByText(`${inDays(0, { day: 'numeric', month: 'short' })} · lose 4 kg, steady`)).toBeVisible()

  // Recalculate starts from the saved answers.
  await page.getByRole('button', { name: 'Recalculate' }).click()
  await expect(page.getByLabel('Age')).toHaveValue('34')
  // The weight is your latest weigh-in (the mock's 80.6), not the 82 the plan started from.
  await expect(page.getByLabel('Weight')).toHaveValue('80,6')
  await page.getByRole('button', { name: 'Next: your goal' }).click()
  await expect(page.getByLabel('Target weight')).toHaveValue('78')
})

test('the calculator never goes below the safety floor, and plans with the pace you really get', async ({ page }) => {
  await page.goto('/#/settings/calculator/1')
  // Maintenance 1.430 kcal: every pace is capped at 1.200, a deficit of 230 kcal a day.
  await aboutYou(page, { sex: 'Female', age: '30', height: '160', weight: '50', workouts: '0' })
  await page.getByLabel('Target weight').fill('45')
  for (const pace of ['Easy', 'Steady', 'Fast']) {
    await expect(page.getByRole('radio', { name: new RegExp(`^${pace}`) })).toHaveAccessibleName(
      `${pace} 0,21 kg per week · about 24 weeks 1.200 kcal`,
    )
  }
  const paceNote = page.getByText('Faster means fewer calories per day.')
  const cappedNote = page.getByText('Capped at 1.200 kcal, the lowest we suggest.')
  await expect(cappedNote).toBeVisible()
  // The pace note stays above the capped note.
  const [paceBox, cappedBox] = [await paceNote.boundingBox(), await cappedNote.boundingBox()]
  expect(paceBox && cappedBox && paceBox.y < cappedBox.y).toBe(true)

  await page.getByRole('radio', { name: /^Fast/ }).click()
  await page.getByRole('button', { name: 'See my targets' }).click()
  await expect(page.getByText('1.200kcal')).toBeVisible()
  await expect(page.getByText('230 under your maintenance of about 1.430')).toBeVisible()
  await expect(cappedNote).toBeVisible()
  await expect(page.getByText('Pace0,21 kg per week')).toBeVisible()
  const arrival = inDays(24 * 7, { day: 'numeric', month: 'short', year: 'numeric' })
  await expect(page.getByText(`You get there around${arrival}`)).toBeVisible()

  // A longer plan shows how long instead of a date: 15 kg at 0,21 kg a week is 72 weeks.
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByLabel('Target weight').fill('35')
  await expect(page.getByRole('radio', { name: /^Easy/ })).toHaveAccessibleName(
    'Easy 0,21 kg per week · about a year 1.200 kcal',
  )
  await page.getByRole('button', { name: 'See my targets' }).click()
  await expect(page.getByText('You get there inabout a year')).toBeVisible()
  await expect(page.getByText('You get there around')).toHaveCount(0)
})

test('the calculator offers no weight loss when maintenance is under the floor', async ({ page }) => {
  await page.goto('/#/settings/calculator/1')
  // Maintenance 1.110 kcal, under the 1.200 floor.
  await aboutYou(page, { sex: 'Female', age: '60', height: '150', weight: '45', workouts: '0' })
  await expect(page.getByText('1.110kcal')).toBeVisible()
  await expect(
    page.getByText(
      "Your maintenance is under 1.200 kcal, the lowest we suggest, so we can't plan weight loss. Try Maintain.",
    ),
  ).toBeVisible()
  await page.getByLabel('Target weight').fill('40')
  await expect(page.getByText('How fast')).toHaveCount(0)
  await expect(page.getByText('Faster means fewer calories per day.')).toHaveCount(0)
  await expect(page.getByText('Capped at')).toHaveCount(0)
  const seeTargets = page.getByRole('button', { name: 'See my targets' })
  await expect(seeTargets).toBeDisabled()

  // Opening step 3 anyway goes back to the goal.
  await page.goto('/#/settings/calculator/3')
  await expect(page.getByRole('heading', { name: 'Your goal' })).toBeVisible()

  await page.getByRole('radio', { name: 'Maintain' }).click()
  await expect(seeTargets).toBeEnabled()
  await page.getByRole('radio', { name: 'Gain' }).click()
  await page.getByLabel('Target weight').fill('50')
  await expect(page.getByText('How fast')).toBeVisible()
  await expect(seeTargets).toBeEnabled()
})

test('a gain goal lifted by the floor plans with the faster pace it gives', async ({ page }) => {
  await page.goto('/#/settings/calculator/1')
  // Maintenance 870 kcal: Easy would be 980, lifted to 1.200, so 330 over maintenance.
  await aboutYou(page, { sex: 'Female', age: '80', height: '150', weight: '35', workouts: '0' })
  await page.getByRole('radio', { name: 'Gain' }).click()
  await page.getByLabel('Target weight').fill('40')
  await expect(page.getByRole('radio', { name: /^Easy/ })).toHaveAccessibleName(
    'Easy 0,3 kg per week · about 17 weeks 1.200 kcal',
  )
  await page.getByRole('radio', { name: /^Easy/ }).click()
  await page.getByRole('button', { name: 'See my targets' }).click()
  await expect(page.getByText('330 over your maintenance of about 870')).toBeVisible()
  await expect(page.getByText('Capped at 1.200 kcal, the lowest we suggest.')).toBeVisible()
  await expect(page.getByText('Pace0,3 kg per week')).toBeVisible()
  const arrival = inDays(17 * 7, { day: 'numeric', month: 'short', year: 'numeric' })
  await expect(page.getByText(`You get there around${arrival}`)).toBeVisible()
})

test('long plans read in years', async ({ page }) => {
  await page.goto('/#/settings/calculator/1')
  // Maintenance 2.450 kcal; Easy loses 0,25 kg a week, uncapped, so each 0,25 kg is a week.
  await aboutYou(page, { age: '34', height: '180', weight: '82' })
  const easy = page.getByRole('radio', { name: /^Easy/ })
  const cases: [string, string][] = [
    ['69,25', 'about 51 weeks'],
    ['69', 'about a year'], // 52 weeks
    ['62,75', 'about a year'], // 77
    ['62,5', 'about 2 years'], // 78
    ['49,75', 'about 2 years'], // 129
    ['49,5', 'more than 2 years'], // 130
  ]
  for (const [target, duration] of cases) {
    await page.getByLabel('Target weight').fill(target)
    await expect(easy).toHaveAccessibleName(`Easy 0,25 kg per week · ${duration} 2.175 kcal`)
  }
  await easy.click()
  await page.getByRole('button', { name: 'See my targets' }).click()
  await expect(page.getByText('You get there inmore than 2 years')).toBeVisible()
})

test('targets set by hand replace the calculated ones', async ({ page }) => {
  // A later step opened directly, without answers, starts at step 1.
  await page.goto('/#/settings/calculator/3')
  await expect(page.getByRole('heading', { name: 'About you' })).toBeVisible()

  await aboutYou(page, { age: '34', height: '180', weight: '82' })
  await page.getByRole('radio', { name: 'Maintain' }).click()
  await page.getByRole('button', { name: 'See my targets' }).click()
  await expect(page.getByText('Same as your maintenance')).toBeVisible()
  await expect(page.getByText('GoalMaintain your weight')).toBeVisible()
  await page.getByRole('button', { name: 'Save as my targets' }).click()
  await expect(page.getByText(`${inDays(0, { day: 'numeric', month: 'short' })} · maintain`)).toBeVisible()

  await page.getByLabel('Calories').fill('2300')
  await page.getByRole('button', { name: 'Save targets' }).click()
  await expect(page.getByText('Not sure what to aim for?')).toBeVisible()
  // The answers are kept for next time.
  await page.getByRole('button', { name: 'Calculate' }).click()
  await expect(page.getByLabel('Age')).toHaveValue('34')
})
