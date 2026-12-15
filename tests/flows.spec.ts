import { expect, test } from '@playwright/test'

// High-level flows, the way someone uses the app. Each test starts from a
// fresh page, so the in-memory fake backend starts from the sample data again.
// Elements are found by role and label (what a screen reader sees), which
// doubles as a light accessibility check.

test('log a recent food with a custom amount', async ({ page }) => {
  await page.goto('/#/')
  const breakfast = page.locator('section.meal', { has: page.getByRole('heading', { name: 'Breakfast' }) })
  await breakfast.getByRole('link', { name: 'Add' }).click()

  await page.getByRole('button', { name: /^Havermout/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Havermout' })
  const grams = sheet.getByLabel('Amount in grams')
  await expect(grams).toBeFocused()
  await grams.fill('100')
  await sheet.getByRole('button', { name: 'Add to breakfast' }).click()
  await expect(page.getByRole('status')).toHaveText('Added 100 g Havermout')

  await page.getByRole('link', { name: 'Back to diary' }).click()
  await expect(breakfast.getByText('· 100 g')).toBeVisible()
})

test('log a meal with AI, picking the meal and fixing a guessed amount', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Log with AI' }).click()

  const meal = page.getByRole('combobox', { name: 'Meal' })
  await expect(meal).toHaveValue('') // "Select meal"
  await page.getByLabel('Log with AI').fill('Bowl of oats with a banana and a spoon of peanut butter')
  await page.getByRole('button', { name: 'Send' }).click()

  // Result screen: nothing can be added until a meal is picked
  await expect(page.getByText('AI estimate · 3 items')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Select a meal first' })).toBeDisabled()
  await meal.selectOption('breakfast')

  // Correct the guessed amount
  await expect(page.getByText('Guessed')).toBeVisible()
  await page.getByRole('button', { name: 'Change amount of Pindakaas, now 15 grams' }).click()
  await page.getByRole('dialog', { name: 'Pindakaas' }).getByLabel('Amount in grams').fill('20')
  await page.getByRole('button', { name: 'Use this amount' }).click()
  await expect(page.getByText('Guessed')).toHaveCount(0)

  await page.getByRole('button', { name: 'Add 3 items to breakfast' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.getByText('Pindakaas')).toBeVisible()
  await expect(page.getByText('· 20 g')).toBeVisible()
})

test('delete a saved meal through the confirm dialog', async ({ page }) => {
  await page.goto('/#/')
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
  await expect(page.getByText('of 2,100 kcal daily goal')).toBeVisible()
})
