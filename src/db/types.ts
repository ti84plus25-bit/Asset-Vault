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

export function platformName(p: { platform: Platform; platformName: string }): string {
  return p.platform === 'andere' && p.platformName.trim() ? p.platformName.trim() : PLATFORM_LABEL[p.platform]
}
