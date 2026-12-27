import { readFileSync } from 'node:fs'
import { genreFrom } from '../src/genre.js'
const { cols, rows } = JSON.parse(readFileSync(new URL('../../site/reviews.json', import.meta.url)))
const g = cols.indexOf('genre'), s = cols.indexOf('styles'), t = {}
for (const r of rows) if (r[g] && r[s]) { const m = genreFrom(r[s]) || 'none'; (t[m] ??= {}); t[m][r[g]] = (t[m][r[g]] ?? 0) + 1 }
console.table(t)
let ok = 0, n = 0; for (const m in t) for (const k in t[m]) { if (m !== 'none') { n += t[m][k]; if (m === k) ok += t[m][k] } }
console.log('agrees with Pitchfork', ok, 'of', n)
