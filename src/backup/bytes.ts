export type Bytes = Uint8Array<ArrayBuffer>

export function concat(parts: Uint8Array[]): Bytes {
  let len = 0
  for (const p of parts) len += p.length
  const out = new Uint8Array(new ArrayBuffer(len))
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

export function u32(n: number): Bytes {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new RangeError(`u32 buiten bereik: ${n}`)
  const b = new Uint8Array(new ArrayBuffer(4))
  new DataView(b.buffer).setUint32(0, n, false)
  return b
}

export function readU32(b: Uint8Array, offset: number): number {
  if (offset + 4 > b.length) throw new RangeError('Onverwacht einde van bestand')
  return new DataView(b.buffer, b.byteOffset + offset, 4).getUint32(0, false)
}

export function randomBytes(n: number): Bytes {
  const b = new Uint8Array(new ArrayBuffer(n))
  crypto.getRandomValues(b)
  return b
}

export function copy(b: Uint8Array): Bytes {
  const out = new Uint8Array(new ArrayBuffer(b.length))
  out.set(b)
  return out
}

export const utf8 = {
  encode: (s: string): Bytes => copy(new TextEncoder().encode(s)),
  decode: (b: Uint8Array): string => new TextDecoder('utf-8', { fatal: true }).decode(b),
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_LOOKUP = new Int16Array(128).fill(-1)
for (let i = 0; i < B64.length; i++) B64_LOOKUP[B64.charCodeAt(i)] = i

export function toBase64(b: Uint8Array): string {
  const out: string[] = []
  let chunk = ''
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0)
    chunk +=
      B64[(n >> 18) & 63] +
      B64[(n >> 12) & 63] +
      (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') +
      (i + 2 < b.length ? B64[n & 63] : '=')
    if (chunk.length >= 32768) {
      out.push(chunk)
      chunk = ''
    }
  }
  out.push(chunk)
  return out.join('')
}

export function fromBase64(s: string): Bytes {
  const clean = s.replace(/[\s]/g, '')
  if (clean.length % 4 !== 0) throw new Error('Ongeldige base64')
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
  const out = new Uint8Array(new ArrayBuffer((clean.length / 4) * 3 - pad))
  let o = 0
  for (let i = 0; i < clean.length; i += 4) {
    const vals = [0, 1, 2, 3].map((k) => {
      const c = clean.charCodeAt(i + k)
      if (clean[i + k] === '=') return 0
      const v = c < 128 ? B64_LOOKUP[c] : -1
      if (v < 0) throw new Error('Ongeldige base64')
      return v
    })
    const n = (vals[0] << 18) | (vals[1] << 12) | (vals[2] << 6) | vals[3]
    if (o < out.length) out[o++] = (n >> 16) & 255
    if (o < out.length) out[o++] = (n >> 8) & 255
    if (o < out.length) out[o++] = n & 255
  }
  return out
}
