import { expect, test, type Page } from '@playwright/test'

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(`${String(e)}\n${e.stack ?? ''}`))
  return problems
}

async function noHorizontalScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `horizontale scroll op ${where}`).toBeLessThanOrEqual(0)
}

/** CoinGecko nabootsen: de test gebruikt nooit het echte internet. */
async function fakeCoinGecko(page: Page, seen: string[], online = { value: true }) {
  await page.route('https://api.coingecko.com/**', async (route) => {
    const url = route.request().url()
    seen.push(url)
    if (!online.value) return route.abort()
    if (url.includes('/search')) return route.fulfill({ json: { coins: [{ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }] } })
    if (url.includes('/simple/price')) return route.fulfill({ json: { bitcoin: { eur: 60000 } } })
    return route.fulfill({ status: 404, json: {} })
  })
}

async function addTx(page: Page, type: string, opts: { search?: string; pick?: string; qty: string; eur: string; fee?: string }) {
  await page.goto('./#/crypto/tx/nieuw')
  await page.getByRole('radio', { name: type, exact: true }).click()
  await page.getByRole('button', { name: /Kies munt/ }).click()
  if (opts.search) {
    await page.getByLabel('Munt zoeken').fill(opts.search)
    await page.getByRole('button', { name: 'Zoek op CoinGecko' }).click()
    await page.getByRole('button', { name: /BTC · Bitcoin/ }).click()
  } else {
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${opts.pick}`) }).click()
  }
  await page.getByLabel(/^Aantal/).fill(opts.qty)
  await page.getByLabel(/Betaald|Ontvangen|Waarde bij ontvangst/).fill(opts.eur)
  if (opts.fee) await page.getByLabel('Fee in euro').fill(opts.fee)
  await page.getByRole('button', { name: 'Bewaren' }).click()
  await expect(page.getByRole('button', { name: 'Bewaren' })).toBeHidden()
}

test('crypto: koop, verkoop, reward (18 decimalen), koersen en winst', async ({ page }) => {
  const problems = collectProblems(page)
  const seen: string[] = []
  const online = { value: true }
  await fakeCoinGecko(page, seen, online)
  await page.goto('./#/crypto')
  await expect(page.getByText('Nog geen crypto')).toBeVisible()

  await addTx(page, 'Koop', { search: 'bitcoin', qty: '0,5', eur: '20000', fee: '10' })
  await addTx(page, 'Verkoop', { pick: 'BTC', qty: '0,1', eur: '7000', fee: '5' })
  await addTx(page, 'Reward', { pick: 'BTC', qty: '0,000000000000000001', eur: '0,01' })

  // Enkel munt-id's naar CoinGecko, nooit bedragen
  for (const u of seen) expect(u).not.toMatch(/20000|0\.5|0,5|7000/)

  await page.goto('./#/crypto')
  await page.getByRole('button', { name: 'Vernieuwen' }).click()
  await expect(page.getByText(/Koersen van/)).toBeVisible()
  // 0,400000000000000001 BTC x 60.000 = 24.000,00; kost 20.010 - 4.002 + 0,01 = 16.008,01
  await expect(page.getByText('€ 24.000,00').first()).toBeVisible()
  await expect(page.getByText('€ 7.991,99')).toBeVisible()
  await expect(page.getByText('€ 2.993,00')).toBeVisible() // 7.000 - 5 - 4.002
  await noHorizontalScroll(page, 'crypto')
  await page.screenshot({ path: 'test-results/screens/d_crypto.png', fullPage: true })

  await page.getByText('Bitcoin').first().click()
  await expect(page.getByText('0,400000000000000001 BTC')).toBeVisible()
  // gemiddelde aankoopprijs: 16.008,01 / 0,400000000000000001 = 40.020,0249… -> 40.020,02
  await expect(page.getByText('€ 40.020,02')).toBeVisible()
  await noHorizontalScroll(page, 'munt')
  await page.screenshot({ path: 'test-results/screens/d_munt.png', fullPage: true })

  // Offline: laatst bekende koers blijft, duidelijke melding
  online.value = false
  await page.goto('./#/crypto')
  await page.getByRole('button', { name: 'Vernieuwen' }).click()
  await expect(page.getByText(/Geen verbinding met CoinGecko/)).toBeVisible()
  await expect(page.getByText('€ 24.000,00').first()).toBeVisible()

  // Inkomsten: gerealiseerde winst en reward onder "Crypto"
  await page.goto('./#/inkomsten')
  await expect(page.getByText('gerealiseerd BTC')).toBeVisible()
  await expect(page.getByText('reward BTC')).toBeVisible()

  // Dashboard telt crypto mee
  await page.goto('./#/dashboard')
  await expect(page.getByText('Crypto', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('€ 24.000,00', { exact: true })).toHaveCount(2) // totaal + crypto
  await page.screenshot({ path: 'test-results/screens/d_dashboard.png', fullPage: true })

  // Formulier op 375 px
  await page.goto('./#/crypto/tx/nieuw')
  await page.getByRole('radio', { name: 'Swap' }).click()
  await noHorizontalScroll(page, 'crypto formulier')
  await page.screenshot({ path: 'test-results/screens/d_form.png', fullPage: true })

  expect(problems).toEqual([])
})

test('crypto-CSV importeren met dubbels', async ({ page }) => {
  const seen: string[] = []
  await fakeCoinGecko(page, seen)
  const csv = 'datum;type;munt;aantal;eur;fee_eur;naar_munt;naar_aantal;notitie\n01/11/2026;koop;ADA;100;30,00;0,10;;;\n02/11/2026;reward;ADA;0,123456789012345678;0,04;;;;staking\n'
  for (let round = 0; round < 2; round++) {
    await page.goto('./#/crypto')
    await page.getByRole('button', { name: 'CSV' }).click()
    await page.locator('input[type=file]').setInputFiles({ name: 'crypto.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.getByText(/2.*transacties gelezen/)).toBeVisible()
    await page.getByRole('button', { name: 'Importeer 2 transacties' }).click()
    await expect(page.getByText(round === 0 ? '2 transacties toegevoegd.' : /0 transacties toegevoegd, 2 dubbels overgeslagen/)).toBeVisible()
  }
  await expect(page.getByText(/Nieuwe munten/)).toHaveCount(0)
  await page.goto('./#/crypto/transacties')
  await expect(page.getByText(/Reward · 0,12345679 ADA/)).toBeVisible()
})
