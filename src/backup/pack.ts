/**
 * Zet alle tabellen (inclusief foto's als Blob/ArrayBuffer) om naar één
 * bytereeks en terug.
 *
 *   u32 jsonLengte | JSON-manifest | binaire data na elkaar
 *
 * Binaire waarden worden in de JSON vervangen door {"__av": soort, "i": index}.
 */
import { concat, copy, readU32, u32, utf8, type Bytes } from './bytes'
import { BackupError } from './crypto'
import type { TableData } from '../db/migrations'

const TAG = '__av'

interface BinRef {
  offset: number
  length: number
}

export interface PackedManifest {
  app: 'asset-vault'
  schemaVersion: number
  exportedAt: string
  tables: Record<string, unknown[]>
  binaries: BinRef[]
}

export interface Unpacked {
  schemaVersion: number
  exportedAt: string
  tables: TableData
}

export async function packTables(tables: TableData, schemaVersion: number, now: Date = new Date()): Promise<Bytes> {
  const bins: Uint8Array[] = []
  const refs: BinRef[] = []
  let offset = 0
  const addBin = (b: Uint8Array): number => {
    refs.push({ offset, length: b.length })
    bins.push(b)
    offset += b.length
    return refs.length - 1
  }

  const encode = async (v: unknown): Promise<unknown> => {
    if (v === null || v === undefined) return v ?? null
    switch (typeof v) {
      case 'string':
      case 'boolean':
        return v
      case 'number':
        if (!Number.isFinite(v)) throw new Error(`Ongeldig getal in data: ${v}`)
        return v
      case 'object':
        break
      default:
        throw new Error(`Niet-ondersteund type in data: ${typeof v}`)
    }
    if (v instanceof Blob) {
      const i = addBin(new Uint8Array(await v.arrayBuffer()))
      return { [TAG]: 'blob', i, type: v.type }
    }
    if (v instanceof ArrayBuffer) return { [TAG]: 'buf', i: addBin(new Uint8Array(v)) }
    if (v instanceof Uint8Array) return { [TAG]: 'u8', i: addBin(v) }
    if (ArrayBuffer.isView(v)) throw new Error('Alleen Uint8Array wordt ondersteund als binaire view')
    if (v instanceof Date) return { [TAG]: 'date', v: v.toISOString() }
    if (Array.isArray(v)) {
      const out: unknown[] = []
      for (const x of v) out.push(await encode(x))
      return out
    }
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === TAG) throw new Error(`Gereserveerde sleutel "${TAG}" in data`)
      if (x === undefined) continue
      out[k] = await encode(x)
    }
    return out
  }

  const encodedTables: Record<string, unknown[]> = {}
  for (const [name, rows] of Object.entries(tables)) {
    const list: unknown[] = []
    for (const r of rows) list.push(await encode(r))
    encodedTables[name] = list
  }
  const manifest: PackedManifest = {
    app: 'asset-vault',
    schemaVersion,
    exportedAt: now.toISOString(),
    tables: encodedTables,
    binaries: refs,
  }
  const json = utf8.encode(JSON.stringify(manifest))
  return concat([u32(json.length), json, ...bins])
}

export function unpackTables(plain: Uint8Array): Unpacked {
  let manifest: PackedManifest
  let dataStart: number
  try {
    const len = readU32(plain, 0)
    dataStart = 4 + len
    if (dataStart > plain.length) throw new Error()
    manifest = JSON.parse(utf8.decode(plain.subarray(4, dataStart))) as PackedManifest
  } catch {
    throw new BackupError('corrupt', 'De inhoud van de backup is onleesbaar.')
  }
  if (manifest.app !== 'asset-vault' || !Number.isInteger(manifest.schemaVersion) || typeof manifest.tables !== 'object') {
    throw new BackupError('format', 'Onbekende backupinhoud.')
  }
  const dataLen = plain.length - dataStart
  const bin = (i: unknown): Bytes => {
    const ref = typeof i === 'number' ? manifest.binaries[i] : undefined
    if (!ref || ref.offset < 0 || ref.length < 0 || ref.offset + ref.length > dataLen) {
      throw new BackupError('corrupt', 'Binaire data in de backup ontbreekt.')
    }
    return copy(plain.subarray(dataStart + ref.offset, dataStart + ref.offset + ref.length))
  }
  const decode = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v
    if (Array.isArray(v)) return v.map(decode)
    const o = v as Record<string, unknown>
    if (TAG in o) {
      switch (o[TAG]) {
        case 'blob':
          return new Blob([bin(o.i)], { type: typeof o.type === 'string' ? o.type : '' })
        case 'buf':
          return bin(o.i).buffer
        case 'u8':
          return bin(o.i)
        case 'date':
          return new Date(String(o.v))
        default:
          throw new BackupError('corrupt', 'Onbekend datatype in de backup.')
      }
    }
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(o)) out[k] = decode(x)
    return out
  }
  const tables: TableData = {}
  for (const [name, rows] of Object.entries(manifest.tables)) {
    if (!Array.isArray(rows)) throw new BackupError('corrupt', `Tabel ${name} is ongeldig.`)
    tables[name] = rows.map((r) => decode(r) as Record<string, unknown>)
  }
  return { schemaVersion: manifest.schemaVersion, exportedAt: manifest.exportedAt, tables }
}
