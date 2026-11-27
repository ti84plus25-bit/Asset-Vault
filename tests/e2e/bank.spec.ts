import { expect, test, type Page } from '@playwright/test'

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(String(e)))
  return problems
}

async function noHorizontalScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `horizontale scroll op ${where}`).toBeLessThanOrEqual(0)
}

// Datums in de huidige maand, zodat de maandtotalen kloppen ongeacht wanneer de test draait.
const now = new Date()
const mm = String(now.getMonth() + 1).padStart(2, '0')
const yyyy = now.getFullYear()
const d = (day: number) => `${String(day).padStart(2, '0')}/${mm}/${yyyy}`

// Verzonnen bankexport
const CSV = [
  'Rekeningnummer;Boekingsdatum;Omschrijving;Bedrag;Naam tegenpartij;Rekening tegenpartij;Saldo',
  `BE00 0000 0000 0000;${d(1)};Loon;2.150,00;Werkgever Demo NV;BE11 1111 1111 1111;3.150,00`,
  `BE00 0000 0000 0000;${d(2)};Bakkerij;-3,50;Bakker Jan;;3.146,50`,
  `BE00 0000 0000 0000;${d(2)};Bakkerij;-3,50;Bakker Jan;;3.143,00`,
  `BE00 0000 0000 0000;${d(3)};Sparen;-500,00;Mezelf;BE22 2222 2222 2222;2.643,00`,
  `BE00 0000 0000 0000;${d(4)};Uitbetaling;28,00;Vinted;;2.671,00`,
].join('\r\n')

async function addAccount(page: Page, name: string, balance: string, iban: string) {
  await page.goto('./#/bank/nieuw')
  await page.getByLabel('Naam').fill(name)
  await page.getByRole('textbox', { name: 'Saldo', exact: true }).fill(balance)
  const prev = new Date(yyyy, now.getMonth() - 1, 15)
  await page.getByLabel('Saldo op datum').fill(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-15`)
  await page.getByLabel('IBAN (optioneel)').fill(iban)
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

test('rekeningen, CSV-import met dubbels, indelen en inkomsten', async ({ page }) => {
  const problems = collectProblems(page)
  page.on('dialog', (x) => void x.accept())
  await page.goto('./#/dashboard')

  await addAccount(page, 'Zichtrekening', '1000', 'BE00 0000 0000 0000')
  await addAccount(page, 'Spaarrekening', '0', 'BE22 2222 2222 2222')

  // Inkomstenbron met herkenningstekst
  await page.goto('./#/inkomsten/bron/nieuw')
  await page.getByLabel('Naam').fill('Loon')
  await page.getByLabel('Herkennen in bankimport aan (optioneel)').fill('werkgever')
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByRole('heading', { name: 'Nieuwe bron' })).toBeHidden()
  await page.goto('./#/inkomsten/bronnen')
  await expect(page.getByText('Loon', { exact: true })).toBeVisible()

  // Import
  await page.goto('./#/bank/import')
  await page.getByLabel('Rekening').selectOption({ label: 'Zichtrekening' })
  await page.locator('input[type=file]').setInputFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') })
  await expect(page.getByText('5', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/transacties gelezen/)).toBeVisible()
  await noHorizontalScroll(page, 'import kolommen')
  await page.screenshot({ path: 'test-results/screens/c_import.png', fullPage: true })
  await page.getByRole('button', { name: 'Controleer op dubbels' }).click()
  await expect(page.getByText(/1 inkomst, 1 intern, 1 nog in te delen/)).toBeVisible()
  await page.getByRole('button', { name: 'Importeer 5 transacties' }).click()
  await expect(page.getByText(/5 transacties toegevoegd/)).toBeVisible()
  await expect(page.getByText(/saldo werd bijgewerkt/)).toBeVisible()

  // Indelen: de Vinted-uitbetaling is een verkoop (telt niet als inkomst)
  await page.getByRole('button', { name: 'Nu indelen' }).click()
  await expect(page.getByText('Vinted').first()).toBeVisible()
  await noHorizontalScroll(page, 'indelen')
  await page.screenshot({ path: 'test-results/screens/c_indelen.png', fullPage: true })
  await page.getByRole('main').getByRole('button', { name: 'Verkoop', exact: true }).click()
  await expect(page.getByText('Alles ingedeeld')).toBeVisible()

  // Opnieuw hetzelfde bestand: alles dubbel
  await page.goto('./#/bank/import')
  await page.getByLabel('Rekening').selectOption({ label: 'Zichtrekening' })
  await page.locator('input[type=file]').setInputFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') })
  await expect(page.getByText('Kolommen van vorige keer herkend.')).toBeVisible()
  await page.getByRole('button', { name: 'Controleer op dubbels' }).click()
  await expect(page.getByText(/al eerder geïmporteerd/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importeer 0 transacties' })).toBeDisabled()

  // Overzicht: saldo uit CSV (2.671,00) + spaar 0 = 2.671,00; snel aanpassen
  await page.goto('./#/bank')
  await expect(page.getByText('€ 2.671,00').first()).toBeVisible()
  await page.getByRole('button', { name: 'Saldo Spaarrekening aanpassen' }).click()
  await page.getByLabel('Nieuw saldo').fill('500')
  await page.getByRole('button', { name: 'Saldo bewaren' }).click()
  await expect(page.getByText('€ 3.171,00')).toBeVisible()
  await noHorizontalScroll(page, 'bank')
  await page.screenshot({ path: 'test-results/screens/c_bank.png', fullPage: true })

  // Inkomsten: enkel het loon (sparen = intern, Vinted = verkoop)
  await page.goto('./#/inkomsten')
  await expect(page.getByText('€ 2.150,00').first()).toBeVisible()
  await expect(page.getByText('1 posten')).toBeVisible()

  // Manueel hetzelfde loon invoeren -> "mogelijk dubbel"
  await page.getByRole('button', { name: 'Inkomst toevoegen' }).click()
  await page.getByLabel('Bron').selectOption({ label: 'Loon' })
  await page.getByLabel('Bedrag').fill('2150')
  await page.getByLabel('Datum').fill(`${yyyy}-${mm}-02`)
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByText('mogelijk dubbel')).toHaveCount(2)
  await noHorizontalScroll(page, 'inkomsten')
  await page.screenshot({ path: 'test-results/screens/c_inkomsten.png', fullPage: true })

  // Dashboard
  await page.goto('./#/dashboard')
  await expect(page.getByText(/mogelijk dubbel getelde inkomsten/)).toBeVisible()
  await expect(page.getByText('Bank en cash')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/c_dashboard.png', fullPage: true })

  expect(problems).toEqual([])
})
