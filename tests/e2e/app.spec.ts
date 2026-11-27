import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const PW = 'demo wachtwoord voor de test'

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(String(e)))
  return problems
}

/** Schrijf rechtstreeks in IndexedDB (zoals de app zou doen), zonder app-interne code. */
async function seed(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const bytes = new Uint8Array(20000).map((_, i) => (i * 31) % 256)
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(['items', 'photos', 'accounts'], 'readwrite')
      tx.objectStore('items').put({
        id: 'demo-1', name: 'Demo: Lego Galaxy Explorer', category: '', condition: null, quantity: 1, purchasePriceCents: 4550,
        purchaseDate: '2026-10-01', purchasedFrom: '', extraCostsCents: 0, estimatedValueCents: null, storageLocation: '', notes: '',
        type: 'verkopen', status: 'te_koop', bulkPurchaseId: null, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z',
      })
      tx.objectStore('photos').put({ id: 'foto-1', ownerId: 'demo-1', blob: new Blob([bytes], { type: 'image/jpeg' }) })
      tx.objectStore('accounts').put({ id: 'acc-1', name: 'Demo zichtrekening', balanceCents: 123456 })
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  })
}

async function readAll(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const get = <T,>(store: string) =>
      new Promise<T[]>((res, rej) => {
        const r = db.transaction(store).objectStore(store).getAll()
        r.onsuccess = () => res(r.result as T[])
        r.onerror = () => rej(r.error)
      })
    const items = await get<{ id: string; name: string }>('items')
    const accounts = await get<{ balanceCents: number }>('accounts')
    const photos = await get<{ blob: Blob }>('photos')
    const photoSum = photos.length
      ? Array.from(new Uint8Array(await photos[0].blob.arrayBuffer())).reduce((a, b) => (a + b) % 1_000_007, 0)
      : null
    db.close()
    return { items, accounts, photoCount: photos.length, photoSize: photos[0]?.blob.size ?? null, photoSum }
  })
}

async function wipe(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('asset-vault')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const names = Array.from(db.objectStoreNames)
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(names, 'readwrite')
      for (const n of names) tx.objectStore(n).clear()
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  })
}

test('startscherm: navigatie, CSP, geen horizontale scroll', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Hoofdnavigatie' })
  for (const label of ['Dashboard', 'Voorraad', 'Verkoop', 'Meer']) {
    await expect(nav.getByRole('button', { name: label })).toBeVisible()
  }
  await expect(nav.getByRole('button', { name: 'Toevoegen' })).toBeVisible()
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1)

  for (const path of ['#/dashboard', '#/voorraad', '#/verkoop', '#/meer', '#/meer/backup', '#/meer/opslag']) {
    await page.goto(`./${path}`)
    await page.waitForTimeout(150)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `horizontale scroll op ${path}`).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/screens/${path.replace(/[#/]+/g, '_')}.png`, fullPage: true })
  }

  // Knoppen in de navigatie zijn groot genoeg voor een duim (≥ 48 px).
  const box = await nav.getByRole('button', { name: 'Voorraad' }).boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(48)

  await nav.getByRole('button', { name: 'Toevoegen' }).click()
  await expect(page.getByRole('dialog', { name: 'Toevoegen' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/_plus.png' })
  await page.getByRole('dialog').getByRole('button', { name: 'Sluiten' }).last().click()

  expect(problems.filter((p) => /Content Security Policy|Refused/i.test(p))).toEqual([])
  expect(problems).toEqual([])
})

test('backup → alles wissen → herstellen geeft identieke data', async ({ page }, testInfo) => {
  const problems = collectProblems(page)
  await page.goto('./#/meer/backup')
  await expect(page.getByRole('heading', { name: 'Backup en herstel' })).toBeVisible()
  await seed(page)
  const before = await readAll(page)
  expect(before.items).toHaveLength(1)

  // Nog nooit een backup + data aanwezig = waarschuwing
  await page.reload()
  await expect(page.getByText('Je hebt nog nooit een backup gemaakt.')).toBeVisible()

  // Backup maken
  await page.getByLabel('Backupwachtwoord').fill(PW)
  await page.getByLabel('Herhaal wachtwoord').fill(PW)
  await page.getByRole('button', { name: 'Maak backup' }).click()
  await expect(page.getByText('Backup klaar')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/1 item, 1 foto, 1 rekening/)).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^asset-vault-backup-\d{4}-\d{2}-\d{2}\.avault$/)
  const file = testInfo.outputPath('backup.avault')
  await download.saveAs(file)
  const raw = readFileSync(file)
  expect(raw.subarray(0, 8).toString('latin1')).toBe('AVAULT01')
  expect(raw.toString('latin1')).not.toContain('Galaxy')
  await expect(page.getByText(/Laatste backup: .*vandaag/)).toBeVisible()

  // Alles wissen
  await wipe(page)
  await page.reload()
  expect((await readAll(page)).items).toHaveLength(0)

  // Fout wachtwoord
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByLabel(/Wachtwoord voor/).fill('fout wachtwoord')
  await page.getByRole('button', { name: 'Controleer backup' }).click()
  await expect(page.getByText('Fout wachtwoord, of het bestand is beschadigd.')).toBeVisible({ timeout: 20_000 })

  // Juist wachtwoord en herstellen
  await page.getByLabel(/Wachtwoord voor/).fill(PW)
  await page.getByRole('button', { name: 'Controleer backup' }).click()
  await expect(page.getByText(/is in orde: 1 item, 1 foto, 1 rekening/)).toBeVisible({ timeout: 20_000 })
  const restoreBtn = page.getByRole('button', { name: 'Vervang data door backup' })
  await expect(restoreBtn).toBeDisabled()
  await page.getByLabel('Ja, vervang alle huidige data').check()
  await restoreBtn.click()
  await expect(page.getByText('Hersteld.')).toBeVisible()

  const after = await readAll(page)
  expect(after).toEqual(before)
  expect(after.photoSize).toBe(20000)
  expect(problems).toEqual([])
})
