import { expect, test, type Page } from '@playwright/test'
import { testPng } from './png'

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

test('snel invoeren, online zetten, verkopen en offline halen', async ({ page }) => {
  const problems = collectProblems(page)
  page.on('dialog', (d) => void d.accept())
  await page.goto('./#/dashboard')
  await page.getByRole('button', { name: 'Toevoegen' }).click()
  await page.getByRole('button', { name: /Nieuw item/ }).click()
  await expect(page.getByRole('heading', { name: 'Nieuw item' })).toBeVisible()

  // Item 1: foto + naam + prijs, "bewaren en volgende"
  const t0 = Date.now()
  await page.getByLabel('Foto nemen').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: testPng() })
  await expect(page.locator('img').first()).toBeVisible({ timeout: 15_000 })
  await expect(page.getByLabel('Naam')).toBeFocused()
  await page.getByLabel('Naam').fill('Testjas')
  await page.getByLabel('Aankoopprijs (totaal)').fill('12,50')
  await page.getByRole('button', { name: 'Bewaren en volgende' }).click()
  await expect(page.getByText('1 item bewaard.')).toBeVisible()
  expect(Date.now() - t0).toBeLessThan(20_000)
  await page.screenshot({ path: 'test-results/screens/b_quickadd.png' })

  // Velden zijn leeg, item 2 zonder foto
  await expect(page.getByLabel('Naam')).toHaveValue('')
  await page.getByLabel('Naam').fill('Testlamp')
  await page.getByLabel('Aankoopprijs (totaal)').fill('5')
  await page.getByRole('button', { name: 'Bewaren', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Testlamp' })).toBeVisible()

  // Foto werd verkleind tot JPEG ≤ 1600 px, met miniatuur
  const photo = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
    })
    const all = await new Promise<{ blob: Blob; thumb: Blob; width: number; height: number }[]>((res) => {
      const r = db.transaction('photos').objectStore('photos').getAll()
      r.onsuccess = () => res(r.result)
    })
    db.close()
    return all.map((p) => ({ type: p.blob.type, w: p.width, h: p.height, size: p.blob.size, thumb: p.thumb.size }))
  })
  expect(photo).toHaveLength(1)
  expect(photo[0]).toMatchObject({ type: 'image/jpeg', w: 1600, h: 1200 })
  expect(photo[0].thumb).toBeLessThan(photo[0].size)

  // Voorraadlijst en totalen
  await page.getByRole('navigation').getByRole('button', { name: 'Voorraad' }).click()
  await expect(page.getByText('Testjas')).toBeVisible()
  await expect(page.getByText('Testlamp')).toBeVisible()
  await expect(page.getByText('€ 17,50').first()).toBeVisible()
  await noHorizontalScroll(page, 'voorraad')
  await page.screenshot({ path: 'test-results/screens/b_voorraad.png', fullPage: true })

  // Online zetten op Vinted en 2dehands
  await page.getByText('Testjas').click()
  for (const platform of ['Vinted', '2dehands']) {
    await page.getByRole('button', { name: 'Zet online' }).click()
    await page.getByRole('radio', { name: platform }).click()
    await page.getByLabel('Vraagprijs').fill('30')
    await page.getByLabel('Minimumprijs').fill('25')
    await page.getByRole('button', { name: 'Bewaren' }).click()
    await expect(page.getByRole('heading', { name: 'Testjas' })).toBeVisible()
  }
  await expect(page.getByText('Te koop').first()).toBeVisible()
  await noHorizontalScroll(page, 'item detail')
  await page.screenshot({ path: 'test-results/screens/b_detail.png', fullPage: true })

  // Verkocht via Vinted
  await page.getByRole('button', { name: 'Verkocht!' }).click()
  await page.getByRole('button', { name: 'Vinted' }).click()
  await expect(page.getByLabel('Verkoopprijs (wat de koper betaalt)')).toHaveValue('30,00')
  await page.getByLabel('Platformkosten').fill('1,50')
  await expect(page.getByText('€ 16,00')).toBeVisible() // 30 - 1,50 - 12,50
  await expect(page.getByText('53,3 %')).toBeVisible() // marge 16/30
  await expect(page.getByText('128,0 %')).toBeVisible() // ROI 16/12,50
  await noHorizontalScroll(page, 'verkoopformulier')
  await page.screenshot({ path: 'test-results/screens/b_sale.png', fullPage: true })
  await page.getByRole('button', { name: 'Verkoop bewaren' }).click()

  // Andere listing offline halen
  await expect(page.getByRole('heading', { name: 'Haal deze listings offline' })).toBeVisible()
  await expect(page.getByText('2dehands')).toBeVisible()
  await page.getByRole('button', { name: 'Is offline' }).click()
  await expect(page.getByRole('button', { name: '✓ Offline' })).toBeDisabled()
  await page.getByRole('button', { name: 'Klaar' }).click()

  // Verkoopoverzicht
  await expect(page.getByRole('heading', { name: 'Verkoop' })).toBeVisible()
  await expect(page.getByText('Winst deze maand')).toBeVisible()
  await expect(page.getByText('€ 16,00').first()).toBeVisible()
  await expect(page.getByText('Online (0)')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/b_verkoop.png', fullPage: true })

  // Dashboard: nog 1 item in voorraad (lamp, € 5,00), 1 verkoop te verzenden
  await page.getByRole('navigation').getByRole('button', { name: 'Dashboard' }).click()
  await expect(page.getByText(/1 verkoop is nog niet afgehandeld/)).toBeVisible()
  await expect(page.getByText('€ 5,00').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/b_dashboard.png', fullPage: true })

  expect(problems).toEqual([])
})

test('bulkaankoop verdelen en CSV-export', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('./#/meer/opslag')
  await page.getByRole('button', { name: 'Demodata laden' }).click()
  await expect(page.getByText('Demodata geladen.')).toBeVisible()

  await page.goto('./#/voorraad/bulk')
  await page.getByLabel('Omschrijving').fill('Doos rommelmarkt')
  await page.getByLabel('Totaal betaald').fill('10')
  await page.getByText('Demo – Doos boeken (nog sorteren)').click()
  await page.getByText('Demo – Racefiets').click()
  await page.getByText('Demo – Vintage jeansjas').click()
  await expect(page.getByText('€ 3,34')).toBeVisible()
  await expect(page.getByText('€ 3,33')).toHaveCount(2)
  await noHorizontalScroll(page, 'bulk')
  await page.screenshot({ path: 'test-results/screens/b_bulk.png', fullPage: true })
  await page.getByRole('button', { name: /Verdeel over 3 items/ }).click()
  await expect(page.getByRole('heading', { name: 'Voorraad' })).toBeVisible()

  await page.goto('./#/meer/export')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Verkopen met winst' }).click()
  const file = await dl
  expect(file.suggestedFilename()).toMatch(/^asset-vault-verkopen-.*\.csv$/)
  const text = await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'))
  expect(text.charCodeAt(0)).toBe(0xfeff)
  expect(text).toContain('Datum;Item;Platform')
  expect(text).toContain('Demo – Vintage jeansjas;Vinted;1;30,00')
  expect(problems).toEqual([])
})
