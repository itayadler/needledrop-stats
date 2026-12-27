// Runs the new parser over every review in the old database and reports where it disagrees.
import { DatabaseSync } from 'node:sqlite'
import { score, details, parse } from '../src/parse.js'
const db = new DatabaseSync(new URL('../../public/tndstats.db', import.meta.url).pathname)
let same = 0; const off = []
for (const r of db.prepare('select * from reviews where rank >= 0').all()) {
  const p = parse({ id: r.youtube_id, title: r.review_name + ' ALBUM REVIEW', description: r.youtube_description, publishedAt: new Date(+r.created_at).toISOString() })
  p.score === r.rank ? same++ : off.push([r.review_name, r.rank, p.score ?? p.reason])
}
console.log('same score', same, 'different', off.length); console.table(off.slice(0, 40))
const d = parse({ id: 'w4KSjKjA3gM', title: 'Genital Shame - Wellness Plan ALBUM REVIEW', publishedAt: '2026-12-12T18:30:35Z', description: 'Listen: https://genitalshame.bandcamp.com/album/wellness-plan\n\nMore metal reviews: https://www.youtube.com/playlist?list=PLP4CSgl7K7orAG2zKtoJKnTt_bAnLwTXo\n\nFAV TRACKS: DOWN TITRATION STRATEGIES, GRATITUDE MEDITATION\n\nLEAST FAV TRACK: PUNISHED BY REWARDS\n\nGENITAL SHAME - WELLNESS PLAN / 2026 / THE FLENSER / PROGRESSIVE BLACK METAL\n\n7/10\n\nY\'all know this is just my opinion, right?' })
console.log(d)
