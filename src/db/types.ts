import type { Cents } from '../lib/money'
import type { IsoDate } from '../lib/dates'

export type ItemStatus = 'in_bezit' | 'klaar' | 'te_koop' | 'gereserveerd' | 'verkocht' | 'afgerond' | 'geretourneerd'
export type ItemType = 'verkopen' | 'persoonlijk'
export type Condition = 'nieuw' | 'als_nieuw' | 'goed' | 'redelijk' | 'defect'

export const STATUS_LABEL: Record<ItemStatus, string> = {
  in_bezit: 'In bezit',
  klaar: 'Klaar',
  te_koop: 'Te koop',
  gereserveerd: 'Gereserveerd',
  verkocht: 'Verkocht',
  afgerond: 'Afgerond',
  geretourneerd: 'Geretourneerd',
}
export const STATUS_HELP: Record<ItemStatus, string> = {
  in_bezit: 'Je hebt het, nog niets mee gedaan',
  klaar: 'Gefotografeerd/opgekuist, klaar om online te zetten',
  te_koop: 'Staat online',
  gereserveerd: 'Een koper heeft het gereserveerd',
  verkocht: 'Verkocht, nog te verzenden of te betalen',
  afgerond: 'Verkocht en volledig afgehandeld',
  geretourneerd: 'Aankoop teruggestuurd naar de verkoper/winkel (telt niet meer mee)',
}
export const STATUSES = Object.keys(STATUS_LABEL) as ItemStatus[]

export const CONDITION_LABEL: Record<Condition, string> = {
  nieuw: 'Nieuw',
  als_nieuw: 'Als nieuw',
  goed: 'Goed',
  redelijk: 'Redelijk',
  defect: 'Defect / onderdelen',
}

export interface Item {
  id: string
  name: string
  category: string
  condition: Condition | null
  /** Aantal stuks. Aankoopprijs en extra kosten gelden voor alle stuks samen. */
  quantity: number
  purchasePriceCents: Cents
  purchaseDate: IsoDate
  purchasedFrom: string
  extraCostsCents: Cents
  /** Verwachte verkoopprijs per stuk. */
  estimatedValueCents: Cents | null
  storageLocation: string
  notes: string
  type: ItemType
  status: ItemStatus
  bulkPurchaseId: string | null
  createdAt: string
  updatedAt: string
}

export interface Photo {
  id: string
  ownerId: string
  order: number
  blob: Blob
  thumb: Blob
  width: number
  height: number
  createdAt: string
}

export interface BulkPurchase {
  id: string
  description: string
  totalCents: Cents
  date: IsoDate
  purchasedFrom: string
  method: 'gelijk' | 'waarde'
  createdAt: string
}

export type Platform = '2dehands' | 'vinted' | 'ebay' | 'marketplace' | 'andere'
export const PLATFORM_LABEL: Record<Platform, string> = {
  '2dehands': '2dehands',
  vinted: 'Vinted',
  ebay: 'eBay',
  marketplace: 'Marketplace',
  andere: 'Andere',
}
export const PLATFORMS = Object.keys(PLATFORM_LABEL) as Platform[]

export type ListingStatus = 'actief' | 'offline' | 'verkocht'

export interface Listing {
  id: string
  itemId: string
  platform: Platform
  /** Naam als platform = andere. */
  platformName: string
  askingCents: Cents | null
  minimumCents: Cents | null
  url: string
  listedAt: IsoDate
  status: ListingStatus
  offlineAt: IsoDate | null
  createdAt: string
  updatedAt: string
}

export interface Sale {
  id: string
  itemId: string
  listingId: string | null
  platform: Platform
  platformName: string
  quantity: number
  soldAt: IsoDate
  salePriceCents: Cents
  shippingCents: Cents
  platformFeeCents: Cents
  otherCostsCents: Cents
  note: string
  completedAt: IsoDate | null
  /** Koper heeft teruggestuurd: verkoop telt niet meer mee. */
  returnedAt: IsoDate | null
  createdAt: string
  updatedAt: string
}

// ---- Bank en cash ----

export type AccountKind = 'zicht' | 'spaar' | 'cash' | 'andere'
export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  zicht: 'Zichtrekening',
  spaar: 'Spaarrekening',
  cash: 'Cash',
  andere: 'Andere',
}

export interface Account {
  id: string
  name: string
  kind: AccountKind
  /** Optioneel, enkel om interne overschrijvingen te herkennen. Geen wachtwoorden! */
  iban: string
  balanceCents: Cents
  balanceDate: IsoDate
  archived: boolean
  order: number
  createdAt: string
  updatedAt: string
}

export interface BalanceEntry {
  id: string
  accountId: string
  date: IsoDate
  balanceCents: Cents
  source: 'manueel' | 'import'
  createdAt: string
}

export type TxCategory = 'onbekend' | 'inkomst' | 'uitgave' | 'intern' | 'verkoop'
export const TX_CATEGORY_LABEL: Record<TxCategory, string> = {
  onbekend: 'Nog in te delen',
  inkomst: 'Inkomst',
  uitgave: 'Uitgave',
  intern: 'Interne overschrijving',
  verkoop: 'Verkoop (al geteld)',
}

export interface BankTransaction {
  id: string
  accountId: string
  date: IsoDate
  amountCents: Cents
  counterparty: string
  counterpartyIban: string
  description: string
  dedupeHash: string
  importBatchId: string
  category: TxCategory
  incomeSourceId: string | null
  saleId: string | null
  /** true = categorie door de gebruiker gekozen; automatische regels laten ze dan met rust. */
  manual: boolean
  createdAt: string
}

export type DateFormat = 'dd/mm/jjjj' | 'dd-mm-jjjj' | 'dd.mm.jjjj' | 'jjjj-mm-dd' | 'jjjjmmdd' | 'mm/dd/jjjj'

export interface ColumnMapping {
  date: number
  /** Eén kolom met +/- bedrag, of aparte kolommen debet/credit. */
  amount: number | null
  debit: number | null
  credit: number | null
  counterparty: number | null
  counterpartyIban: number | null
  description: number | null
  balance: number | null
}

export interface ImportProfile {
  id: string
  name: string
  delimiter: string
  decimal: ',' | '.'
  dateFormat: DateFormat
  hasHeader: boolean
  /** Kolomkoppen, om het profiel automatisch te herkennen. */
  signature: string
  mapping: ColumnMapping
  createdAt: string
}

// ---- Inkomsten ----

export type IncomeKind = 'loon' | 'verkoop' | 'crypto' | 'freelance' | 'andere'
export const INCOME_KIND_LABEL: Record<IncomeKind, string> = {
  loon: 'Loon',
  verkoop: 'Verkoop',
  crypto: 'Crypto',
  freelance: 'Freelance',
  andere: 'Andere',
}
export type Recurrence = 'eenmalig' | 'maandelijks' | 'jaarlijks'

export interface IncomeSource {
  id: string
  name: string
  kind: IncomeKind
  recurrence: Recurrence
  expectedCents: Cents | null
  /** Dag van de maand waarop het meestal binnenkomt (1-31). */
  expectedDay: number | null
  /** Tekst in tegenpartij/omschrijving waaraan bankimport deze bron herkent. */
  matchText: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

/** Manueel ingevoerde inkomst. Bank- en verkoopinkomsten worden afgeleid, niet gekopieerd. */
export interface Income {
  id: string
  sourceId: string
  date: IsoDate
  amountCents: Cents
  origin: 'manueel'
  originId: string
  note: string
  createdAt: string
  updatedAt: string
}

// ---- Crypto ----

export interface CryptoAsset {
  id: string
  /** CoinGecko-id (bv. "bitcoin"); leeg = geen automatische koers. */
  coingeckoId: string
  symbol: string
  name: string
  /** Manuele koers in EUR (decimale string) voor munten zonder CoinGecko-id. */
  manualPriceEur: string | null
  createdAt: string
}

export interface Wallet {
  id: string
  /** Enkel een naam (bv. "Bitvavo", "Ledger"). Nooit seeds, keys of adressen. */
  name: string
  createdAt: string
}

export type CryptoTxType = 'koop' | 'verkoop' | 'swap' | 'transfer' | 'fee' | 'reward'
export const CRYPTO_TX_LABEL: Record<CryptoTxType, string> = {
  koop: 'Koop',
  verkoop: 'Verkoop',
  swap: 'Swap',
  transfer: 'Transfer',
  fee: 'Fee',
  reward: 'Ontvangen',
}

/**
 * Hoeveelheden als decimale string (min. 18 decimalen), bedragen in centen.
 *  koop:     assetId/quantity gekocht voor eurCents (+ feeEurCents)
 *  verkoop:  assetId/quantity verkocht voor eurCents (- feeEurCents)
 *  swap:     assetId/quantity gegeven, toAssetId/toQuantity ontvangen, eurCents = waarde
 *  transfer: assetId/quantity van walletId naar toWalletId, feeQuantity gaat verloren
 *  fee:      assetId/quantity betaald als fee
 *  reward:   assetId/quantity ontvangen, eurCents = waarde bij ontvangst. Zonder incomeSourceId is
 *            het een crypto-reward (staking, airdrop); met incomeSourceId een inkomst van die bron
 *            (bv. freelance betaald in crypto).
 */
export interface CryptoTx {
  id: string
  date: IsoDate
  type: CryptoTxType
  walletId: string
  toWalletId: string | null
  assetId: string
  quantity: string
  toAssetId: string | null
  toQuantity: string | null
  eurCents: Cents
  feeEurCents: Cents
  feeQuantity: string | null
  /** Enkel bij "Ontvangen": inkomstenbron (leeg = crypto-reward). Oudere records hebben dit veld niet. */
  incomeSourceId?: string | null
  note: string
  importHash: string
  createdAt: string
  updatedAt: string
}

export interface PriceCacheEntry {
  coinId: string
  priceEur: string
  fetchedAt: string
}

// ---- Netwerk en kennis (telt niet mee in het vermogen) ----

export interface Connection {
  id: string
  name: string
  /** Wat deze persoon aanbiedt of kan (bv. "herstelt fietsen", "koopt partijen Lego"). */
  offers: string
  /** Vrije tekst: telefoon, e-mail, waar je elkaar kent… */
  contact: string
  followUpDate: IsoDate | null
  tags: string[]
  /** Optioneel 1-5. */
  score: number | null
  notes: string
  createdAt: string
  updatedAt: string
}

export type KnowledgeKind = 'leverancier' | 'inkoopplek' | 'skill' | 'idee'
export const KNOWLEDGE_KIND_LABEL: Record<KnowledgeKind, string> = {
  leverancier: 'Leverancier',
  inkoopplek: 'Inkoopplek',
  skill: 'Skill',
  idee: 'Idee',
}

export interface Knowledge {
  id: string
  kind: KnowledgeKind
  title: string
  body: string
  tags: string[]
  score: number | null
  createdAt: string
  updatedAt: string
}

export type LinkFrom = 'connection' | 'knowledge'
export type LinkTo = 'item' | 'source'

export interface Link {
  id: string
  fromType: LinkFrom
  fromId: string
  toType: LinkTo
  toId: string
  createdAt: string
}

export function platformName(p: { platform: Platform; platformName: string }): string {
  return p.platform === 'andere' && p.platformName.trim() ? p.platformName.trim() : PLATFORM_LABEL[p.platform]
}
