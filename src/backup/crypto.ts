/**
 * Versleuteld backupformaat (.avault)
 *
 *   "AVAULT01" (8 bytes)
 *   u32 headerLengte | header (JSON, utf-8, NIET geheim maar wel geauthenticeerd)
 *   herhaald: u32 lengte | AES-256-GCM-blok
 *
 * Sleutel: PBKDF2-SHA256 (600.000 iteraties, 16 bytes salt) uit het wachtwoord.
 * Elk blok (max 4 MiB klare tekst) heeft IV = 8 bytes willekeurig prefix + u32
 * bloknummer. De "additional data" van elk blok bevat de volledige header, het
 * bloknummer en een vlag "laatste blok". Daardoor wordt elke wijziging aan de
 * header, het herschikken, weglaten of afkappen van blokken gedetecteerd.
 */
import { concat, copy, fromBase64, randomBytes, readU32, toBase64, u32, utf8, type Bytes } from './bytes'

export const MAGIC = 'AVAULT01'
export const DEFAULT_ITERATIONS = 600_000
const MIN_ITERATIONS = 100_000
const MAX_ITERATIONS = 10_000_000
export const CHUNK_SIZE = 4 * 1024 * 1024

export interface BackupHeader {
  format: 1
  app: 'asset-vault'
  createdAt: string
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string }
  cipher: { name: 'AES-GCM'; noncePrefix: string; chunkSize: number }
}

export type BackupErrorCode = 'format' | 'password' | 'corrupt' | 'newer' | 'schema'

export class BackupError extends Error {
  readonly code: BackupErrorCode
  constructor(code: BackupErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'BackupError'
  }
}

async function deriveKey(password: string, salt: Bytes, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', utf8.encode(password.normalize('NFC')), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function ivFor(prefix: Bytes, index: number): Bytes {
  return concat([prefix, u32(index)])
}

function aadFor(headerBytes: Bytes, index: number, final: boolean): Bytes {
  return concat([headerBytes, u32(index), Uint8Array.of(final ? 1 : 0)])
}

export interface EncryptOptions {
  iterations?: number
  now?: Date
  chunkSize?: number
}

export async function encryptBackup(plain: Uint8Array, password: string, opts: EncryptOptions = {}): Promise<Bytes> {
  if (!password) throw new Error('Wachtwoord is verplicht')
  const salt = randomBytes(16)
  const noncePrefix = randomBytes(8)
  const chunkSize = opts.chunkSize ?? CHUNK_SIZE
  const header: BackupHeader = {
    format: 1,
    app: 'asset-vault',
    createdAt: (opts.now ?? new Date()).toISOString(),
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: opts.iterations ?? DEFAULT_ITERATIONS, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', noncePrefix: toBase64(noncePrefix), chunkSize },
  }
  const headerBytes = utf8.encode(JSON.stringify(header))
  const key = await deriveKey(password, salt, header.kdf.iterations)
  const parts: Uint8Array[] = [utf8.encode(MAGIC), u32(headerBytes.length), headerBytes]
  const count = Math.max(1, Math.ceil(plain.length / chunkSize))
  for (let i = 0; i < count; i++) {
    const slice = copy(plain.subarray(i * chunkSize, (i + 1) * chunkSize))
    const ct = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: ivFor(noncePrefix, i), additionalData: aadFor(headerBytes, i, i === count - 1) },
        key,
        slice,
      ),
    )
    parts.push(u32(ct.length), ct)
  }
  return concat(parts)
}

export function isBinaryBackup(file: Uint8Array): boolean {
  if (file.length < MAGIC.length) return false
  for (let i = 0; i < MAGIC.length; i++) if (file[i] !== MAGIC.charCodeAt(i)) return false
  return true
}

export function readHeader(file: Uint8Array): { header: BackupHeader; headerBytes: Bytes; bodyOffset: number } {
  if (!isBinaryBackup(file)) throw new BackupError('format', 'Dit is geen Asset Vault-backup.')
  let header: BackupHeader
  let headerBytes: Bytes
  let headerLen: number
  try {
    headerLen = readU32(file, MAGIC.length)
    const start = MAGIC.length + 4
    if (start + headerLen > file.length || headerLen > 64 * 1024) throw new Error('header')
    headerBytes = copy(file.subarray(start, start + headerLen))
    header = JSON.parse(utf8.decode(headerBytes)) as BackupHeader
  } catch {
    throw new BackupError('corrupt', 'De backup is beschadigd (header onleesbaar).')
  }
  if (
    header.format !== 1 ||
    header.app !== 'asset-vault' ||
    header.kdf?.name !== 'PBKDF2' ||
    header.kdf.hash !== 'SHA-256' ||
    header.cipher?.name !== 'AES-GCM' ||
    !Number.isInteger(header.kdf.iterations) ||
    header.kdf.iterations < MIN_ITERATIONS ||
    header.kdf.iterations > MAX_ITERATIONS
  ) {
    throw new BackupError('format', 'Onbekend of niet-ondersteund backupformaat.')
  }
  return { header, headerBytes, bodyOffset: MAGIC.length + 4 + headerLen }
}

export async function decryptBackup(file: Uint8Array, password: string): Promise<{ header: BackupHeader; plain: Bytes }> {
  const { header, headerBytes, bodyOffset } = readHeader(file)
  let salt: Bytes
  let prefix: Bytes
  try {
    salt = fromBase64(header.kdf.salt)
    prefix = fromBase64(header.cipher.noncePrefix)
    if (salt.length < 16 || prefix.length !== 8) throw new Error()
  } catch {
    throw new BackupError('corrupt', 'De backup is beschadigd (sleutelgegevens).')
  }
  const key = await deriveKey(password, salt, header.kdf.iterations)
  const out: Uint8Array[] = []
  let off = bodyOffset
  let index = 0
  if (off >= file.length) throw new BackupError('corrupt', 'De backup is leeg of afgekapt.')
  while (off < file.length) {
    let len: number
    try {
      len = readU32(file, off)
    } catch {
      throw new BackupError('corrupt', 'De backup is afgekapt.')
    }
    const start = off + 4
    const end = start + len
    if (len < 16 || end > file.length) throw new BackupError('corrupt', 'De backup is afgekapt of beschadigd.')
    const final = end === file.length
    try {
      const pt = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivFor(prefix, index), additionalData: aadFor(headerBytes, index, final) },
        key,
        copy(file.subarray(start, end)),
      )
      out.push(new Uint8Array(pt))
    } catch {
      if (index === 0) {
        throw new BackupError('password', 'Fout wachtwoord, of het bestand is beschadigd.')
      }
      throw new BackupError('corrupt', 'De backup is beschadigd of afgekapt.')
    }
    off = end
    index++
  }
  return { header, plain: concat(out) }
}

// ---- Tekstversie ("armored"), voor toestellen die geen binaire bestanden kunnen delen ----

const BEGIN = '-----BEGIN ASSET VAULT BACKUP-----'
const END = '-----END ASSET VAULT BACKUP-----'

export function armor(file: Uint8Array): string {
  const b64 = toBase64(file)
  const lines: string[] = []
  for (let i = 0; i < b64.length; i += 76) lines.push(b64.slice(i, i + 76))
  return `${BEGIN}\n${lines.join('\n')}\n${END}\n`
}

/** Accepteert zowel het binaire bestand als de tekstversie. */
export function dearmor(input: Uint8Array): Bytes {
  if (isBinaryBackup(input)) return copy(input)
  let text: string
  try {
    text = utf8.decode(input)
  } catch {
    throw new BackupError('format', 'Dit is geen Asset Vault-backup.')
  }
  const a = text.indexOf(BEGIN)
  const b = text.indexOf(END)
  if (a < 0 || b < a) throw new BackupError('format', 'Dit is geen Asset Vault-backup.')
  try {
    return fromBase64(text.slice(a + BEGIN.length, b))
  } catch {
    throw new BackupError('corrupt', 'De tekstbackup is beschadigd.')
  }
}
