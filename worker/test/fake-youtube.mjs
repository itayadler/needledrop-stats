// Stands in for YouTube in local runs: real December 2026 titles and descriptions, no key needed.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const tail = "\n\nY'all know this is just my opinion, right?"
const v = [
  ['_RQCySFfkRc', 'TOP 5 SINGER-SONGWRITER ALBUMS OF 2026', '2026-12-26', '#music #singersongwriter'],
  ['k2KRC5aQFtc', 'Top 50 Albums of 2026', '2026-12-23', "AND THAT'S ALL FOR LIST WEEK 2026!" + tail],
  ['w4KSjKjA3gM', 'Genital Shame - Wellness Plan ALBUM REVIEW', '2026-12-12', 'Listen: https://genitalshame.bandcamp.com/album/wellness-plan\n\nA very creative and well-engineered black metal project.\n\nMore metal reviews: https://www.youtube.com/playlist?list=PLP4CSgl7K7orAG2zKtoJKnTt_bAnLwTXo\n\nFAV TRACKS: DOWN TITRATION STRATEGIES, I WANT TO DIE BEFORE YOU, NUCLEUS ACCUMBENS ATROPHY, GÓRECKI PEACE, GRATITUDE MEDITATION\n\nLEAST FAV TRACK: PUNISHED BY REWARDS\n\nGENITAL SHAME - WELLNESS PLAN / 2026 / THE FLENSER / PROGRESSIVE BLACK METAL\n\n7/10' + tail],
  ['xuCjUE4uU6Y', 'Isobel - scarlet ALBUM REVIEW', '2026-12-11', 'A wonderful debut album.\n\nReview by Giggens: https://www.youtube.com/user/Giggens\n\nISOBEL - SCARLET / 2026 / ATLANTIC / INDIE POP\n\nGIGGENS LOVE IT/10' + tail],
  ['cOiKcvBMVTY', 'SPELLLING & the Mystery School ALBUM REVIEW', '2023-08-29', 'SPELLLING & THE MYSTERY SCHOOL / 2023 / SACRED BONES / ART ROCK, CHAMBER POP\n\n7/10' + tail],
  ['eeOeLqIVpVY', 'Jack White - No Name NO REVIEW', '2024-08-08', 'JACK WHITE - NO NAME / 2024 / THIRD MAN / GARAGE ROCK\n\n9/10 https://theneedledrop.com/loved-list/2024/' + tail],
  ['test-ep', 'Paris Texas - Sword & Gun DOUBLE EP REVIEW', '2025-03-21', 'PARIS TEXAS - SWORD & GUN / 2025 / X / RAP ROCK\n\n5/10 .' + tail],
  ['test-redux', 'Mac Miller - Swimming REDUX REVIEW', '2023-01-13', 'MAC MILLER - SWIMMING / 2018 / WARNER / RAP\n\n8/10' + tail],
  ['test-not-good', 'Made Up - Test Only ALBUM REVIEW', '2026-12-01', 'MADE UP - TEST ONLY / 2026 / NONE / NOISE\n\nNOT GOOD/10' + tail],
]
const seed = readFileSync(new URL('../../site/reviews.json', import.meta.url))
createServer((q, r) => {
  if (q.url === '/reviews.json') return r.end(seed)
  if (!q.headers['x-goog-api-key']) return r.writeHead(403).end('no key')
  const u = new URL(q.url, 'http://x'), ids = u.searchParams.get('id')?.split(',')
  const at = d => d + 'T12:00:00Z'
  if (ids) return r.end(JSON.stringify({ items: v.filter(x => ids.includes(x[0])).map(([id, title, d, description]) => ({ id, snippet: { title, description, publishedAt: at(d) } })) }))
  r.end(JSON.stringify({ items: v.map(([videoId, title, d, description]) => ({ snippet: { title, description, publishedAt: at(d) }, contentDetails: { videoId, videoPublishedAt: at(d) } })) }))
}).listen(8791)
