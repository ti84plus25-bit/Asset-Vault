import { expect, test, type Page } from '@playwright/test'

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(`${String(e)}\n${e.stack ?? ''}`))
  return problems
}

test('dashboard: vermogen, dagelijkse snapshot, evolutie, inkomsten per maand', async ({ page }) => {
  const problems = collectProblems(page)
  // Geen echte koersen ophalen: CoinGecko nabootsen
  await page.route('https://api.coingecko.com/**', (r) => r.fulfill({ json: { bitcoin: { eur: 50000 }, ethereum: { eur: 2000 } } }))
  page.on('dialog', (d) => void d.accept())

  await page.goto('./#/meer/opslag')
  await page.getByRole('button', { name: 'Demodata laden' }).click()
  await expect(page.getByText('Demodata geladen.')).toBeVisible()
  await page.goto('./#/crypto') // koersen ophalen
  await expect(page.getByText(/Koersen van/)).toBeVisible()

  // Snapshots van vorige dagen toevoegen (zoals de app die zou bewaren)
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
    })
    const day = (n: number) => {
      const d = new Date()
      d.setDate(d.getDate() - n)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite')
      for (const [n, bank] of [[60, 400000], [30, 450000], [10, 480000]] as const) {
        tx.objectStore('snapshots').put({ date: day(n), bankCents: bank, cryptoCents: 100000, stockCostCents: 5000, stockExpectedCents: 9000, personalCents: 40000, updatedAt: '' })
      }
      tx.oncomplete = () => res()
    })
    db.close()
  })

  await page.goto('./#/dashboard')
  const hero = page.getByTestId('hero')
  await expect(hero).toBeVisible()
  const withoutPersonal = await hero.textContent()

  // Precies één snapshot voor vandaag, ook na herladen
  await page.reload()
  await expect(hero).toBeVisible()
  const countSnapshots = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
    })
    const all = await new Promise<{ date: string }[]>((res) => {
      const r = db.transaction('snapshots').objectStore('snapshots').getAll()
      r.onsuccess = () => res(r.result)
    })
    db.close()
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { today: all.filter((s) => s.date === today).length, total: all.length }
  })
  await expect.poll(countSnapshots).toEqual({ today: 1, total: 4 })
  await page.reload()
  await expect(hero).toBeVisible()
  await page.waitForTimeout(500)
  expect(await countSnapshots()).toEqual({ today: 1, total: 4 })

  // Evolutiegrafiek + tabel
  await expect(page.getByRole('img', { name: /Totaal vermogen: van/ })).toBeVisible()
  await page.getByRole('button', { name: 'Toon als tabel' }).first().click()
  await expect(page.getByRole('cell', { name: '€ 5.090,00' })).toBeVisible() // 60 dagen geleden: 4000 + 1000 + 90
  await page.getByRole('radio', { name: '30 d' }).click()
  await expect(page.getByRole('cell', { name: '€ 5.090,00' })).toHaveCount(0)

  // Persoonlijke assets meetellen verandert het totaal (demo: racefiets € 400)
  await page.getByLabel(/Persoonlijke assets meetellen/).check()
  await expect(hero).not.toHaveText(withoutPersonal!)
  await expect(page.getByText('Persoonlijke assets', { exact: true })).toBeVisible()

  // Maand kiezen in de inkomstengrafiek
  const bars = page.getByRole('button', { name: /inkomsten € .*winst/ })
  await expect(bars).toHaveCount(12)
  await bars.nth(10).click()
  await expect(bars.nth(10)).toHaveAttribute('aria-pressed', 'true')

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await bars.nth(11).click()
  await page.screenshot({ path: 'test-results/screens/e_dashboard.png', fullPage: true })
  expect(problems).toEqual([])
})
