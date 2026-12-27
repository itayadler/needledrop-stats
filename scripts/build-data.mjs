// Turns the scraped database into the small file the site loads.
// Run with Node 22.5 or later: node scripts/build-data.mjs
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const at = p => fileURLToPath(new URL(p, import.meta.url))
const db = new DatabaseSync(at('../public/tndstats.db'))
const clean = s => (s ?? '').replace(/[\u200b\u200e\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim()
const line = (text, re) => clean(text.match(re)?.[1]).replace(/[\s,;.]+$/, '')

const skipped = [], out = []
for (const r of db.prepare('select * from reviews').all()) {
  if (r.rank < 0) { skipped.push(`${r.review_name}: no score`); continue }
  const text = r.youtube_description ?? ''
  let artist = clean(r.artist_name).replace(/\s*-$/, ''), album = clean(r.album_name)
  if (!album) { album = artist; artist = '' }
  // "ARTIST - ALBUM / 2019 / LABEL / GENRE, GENRE"; some reviews put the label before the year
  let label = '', styles = ''
  for (const l of text.split('\n')) {
    const p = l.split(' / ').map(clean)
    if (p.length < 4 || !p[0].includes('-') || /https?:/.test(l)) continue
    const y = p.findIndex((x, i) => i && /^(19|20)\d\d$/.test(x))
    if (y < 1) continue
    const rest = p.slice(1).filter((_, i) => i !== y - 1)
    label = rest[0]; styles = rest.slice(1).join(', ').replace(/[\s,]+$/, '')
    break
  }
  out.push({
    id: r.youtube_id, artist, album, score: r.rank,
    pf: r.pitchfork_rank === null || r.pitchfork_rank === '' ? null : +r.pitchfork_rank,
    genre: r.pitchfork_genre ?? '', date: new Date(+r.created_at).toISOString().slice(0, 10),
    label, styles,
    fav: line(text, /^FAV(?:ORITE)? TRACKS?:\s*(.+)$/mi),
    least: line(text, /^LEAST FAV(?:ORITE)? TRACKS?:\s*(.+)$/mi),
    img: (r.spotify_artist_image ?? '').replace('https://i.scdn.co/image/', ''),
    sp: r.spotify_artist_id ?? '',
  })
}
out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1)
const cols = Object.keys(out[0])
writeFileSync(at('../site/reviews.json'), JSON.stringify({ cols, rows: out.map(r => cols.map(c => r[c])) }))
console.log(`${out.length} reviews written`, skipped)
