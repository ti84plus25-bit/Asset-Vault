// Genereert de PWA-iconen als PNG zonder externe tools (alleen Node + zlib).
// Gebruik: npm run icons
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const BG = [6, 95, 70] // emerald-800
const FG = [255, 255, 255]

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

// Afgeronde rechthoek (omtrek), ring en middelpunt: een stilistische kluis.
function coverage(x, y) {
  const cx = 0.5, cy = 0.5
  // afgeronde rechthoek 0.22..0.78, straal 0.08, lijndikte 0.045
  const half = 0.28, r = 0.08, t = 0.045
  const qx = Math.abs(x - cx) - (half - r)
  const qy = Math.abs(y - cy) - (half - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
  if (outside <= 0 && outside >= -t) return true
  const d = Math.hypot(x - cx, y - cy)
  if (d <= 0.15 && d >= 0.11) return true // ring
  if (d <= 0.035) return true // middelpunt
  // vier korte spaken tussen ring en middelpunt
  const ax = Math.abs(x - cx), ay = Math.abs(y - cy)
  if (d > 0.035 && d < 0.11 && (ax < 0.012 || ay < 0.012)) return true
  return false
}

function png(size) {
  const ss = 4
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0
    for (let px = 0; px < size; px++) {
      let hit = 0
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++)
          if (coverage((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size)) hit++
      const a = hit / (ss * ss)
      const o = py * (size * 3 + 1) + 1 + px * 3
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - a) + FG[c] * a)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icon-192.png', png(192))
writeFileSync('public/icons/icon-512.png', png(512))
writeFileSync('public/icons/maskable-512.png', png(512))
writeFileSync('public/icons/apple-touch-icon.png', png(180))
console.log('Iconen geschreven naar public/icons/')
