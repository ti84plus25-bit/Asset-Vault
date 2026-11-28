import { expect, test, type Page } from '@playwright/test'

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(`${String(e)}\n${e.stack ?? ''}`))
  return problems
}

async function noHorizontalScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `horizontale scroll op ${where}`).toBeLessThanOrEqual(0)
}

function isoDay(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test('netwerk en kennis: tags, score, opvolging, koppelen aan item', async ({ page }) => {
  const problems = collectProblems(page)
  page.on('dialog', (d) => void d.accept())

  // Een item om aan te koppelen
  await page.goto('./#/voorraad/nieuw')
  await page.getByLabel('Naam').fill('Testdoos Lego')
  await page.getByLabel('Aankoopprijs (totaal)').fill('5')
  await page.getByRole('button', { name: 'Bewaren', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Testdoos Lego' })).toBeVisible()

  // Connectie via ＋
  await page.getByRole('button', { name: 'Toevoegen' }).click()
  await page.getByRole('button', { name: /Connectie of kennis/ }).click()
  await page.getByLabel('Naam').fill('Tom de verzamelaar')
  await page.getByLabel('Wat biedt deze persoon aan?').fill('Koopt complete sets')
  const tags = page.getByRole('textbox').filter({ hasText: '' }).and(page.locator('input[enterkeyhint="enter"]'))
  await tags.fill('lego')
  await tags.press('Enter')
  await tags.fill('koper,')
  await expect(page.getByRole('button', { name: 'Tag koper verwijderen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tag lego verwijderen' })).toBeVisible()
  await page.getByRole('radio', { name: '4 van 5' }).click()
  await page.getByLabel('Opvolgen op (optioneel)').fill(isoDay(-1))
  await noHorizontalScroll(page, 'connectie formulier')
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByRole('heading', { name: 'Tom de verzamelaar' })).toBeVisible()
  await expect(page.getByText('#lego')).toBeVisible()
  await expect(page.getByText(/Gepland op/)).toBeVisible()

  // Koppelen aan het item
  await page.getByRole('button', { name: 'Koppelen aan item of inkomstenbron' }).click()
  await page.getByRole('dialog').getByText('Testdoos Lego').click()
  await page.getByRole('button', { name: 'Klaar' }).click()
  await expect(page.getByRole('button', { name: /Testdoos Lego/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/f_connectie.png', fullPage: true })

  // Dashboard toont de opvolging
  await page.goto('./#/dashboard')
  await expect(page.getByText('Opvolgen: Tom de verzamelaar.')).toBeVisible()

  // Opvolging verschuiven: niet meer "vandaag of eerder"
  await page.goto('./#/netwerk')
  await expect(page.getByText(/1 opvolging staat/)).toBeVisible()
  await page.getByText('Tom de verzamelaar').click()
  await page.getByRole('button', { name: '+1 week' }).click()
  await expect(page.getByText(/^Op \d{2}\/\d{2}\/\d{4}/)).toBeVisible()

  // Kennisitem met tag-suggestie
  await page.goto('./#/kennis/nieuw')
  await page.getByRole('radio', { name: 'Inkoopplek' }).click()
  await page.getByLabel('Titel').fill('Rommelmarkt zondag')
  await page.getByLabel('Details').fill('Vroeg gaan')
  await page.getByRole('button', { name: '+ lego' }).click()
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByRole('heading', { name: 'Rommelmarkt zondag' })).toBeVisible()
  await page.getByRole('button', { name: 'Koppelen aan item of inkomstenbron' }).click()
  await page.getByRole('dialog').getByText('Testdoos Lego').click()
  await page.getByRole('button', { name: 'Klaar' }).click()

  // Filteren op soort
  await page.goto('./#/kennis')
  await page.getByRole('tab', { name: 'Idee' }).click()
  await expect(page.getByText('Rommelmarkt zondag')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Inkoopplek' }).click()
  await expect(page.getByText('Rommelmarkt zondag')).toBeVisible()
  await noHorizontalScroll(page, 'kennis')
  await page.screenshot({ path: 'test-results/screens/f_kennis.png', fullPage: true })

  // Op het item zie je beide koppelingen
  await page.goto('./#/voorraad')
  await page.getByText('Testdoos Lego').click()
  await expect(page.getByRole('heading', { name: 'Netwerk en kennis' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tom de verzamelaar/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Rommelmarkt zondag/ })).toBeVisible()

  // Netwerk telt niet mee in het vermogen: totaal blijft € 5,00 (enkel het item)
  await page.goto('./#/dashboard')
  await expect(page.getByTestId('hero')).toHaveText('€ 5,00')

  // Connectie verwijderen ruimt de koppeling op
  await page.goto('./#/netwerk')
  await page.getByText('Tom de verzamelaar').click()
  await page.getByRole('button', { name: 'Bewerken' }).click()
  await page.getByRole('button', { name: 'Verwijderen', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Netwerk' })).toBeVisible()
  await page.goto('./#/voorraad')
  await page.getByText('Testdoos Lego').click()
  await expect(page.getByRole('button', { name: /Tom de verzamelaar/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Rommelmarkt zondag/ })).toBeVisible()

  expect(problems).toEqual([])
})
