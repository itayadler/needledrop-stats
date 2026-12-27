// Stands in for YouTube in local runs: real December 2026 titles and descriptions, no key needed.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const tail = "\n\nY'all know this is just my opinion, right?"
const v = [
  ['_RQCySFfkRc', 'TOP 5 SINGER-SONGWRITER ALBUMS OF 2026', '2026-12-26', '#music #singersongwriter'],
  ['k2KRC5aQFtc', 'Top 50 Albums of 2026', '2026-12-23', "AND THAT'S ALL FOR LIST WEEK 2026!" + tail],
  ['w4KSjKjA3gM', 'Genital Shame - Wellness Plan ALBUM REVIEW', '2026-12-12', 'Listen: https://genitalshame.bandcamp.com/album/wellness-plan\n\nA very creative and well-engineered black metal project.\n\nMore metal reviews: https://www.youtube.com/playlist?list=PLP4CSgl7K7orAG2zKtoJKnTt_bAnLwTXo\n\nFAV TRACKS: DOWN TITRATION STRATEGIES, I WANT TO DIE BEFORE YOU, NUCLEUS ACCUMBENS ATROPHY, GÓRECKI PEACE, GRATITUDE MEDITATION\n\nLEAST FAV TRACK: PUNISHED BY REWARDS\n\nGENITAL SHAME - WELLNESS PLAN / 2026 / THE FLENSER / PROGRESSIVE BLACK METAL\n\n7/10' + tail],
  ['xuCjUE4uU6Y', 'Isobel - scarlet ALBUM REVIEW', '2026-12-11', 'A wonderful debut album.\n\nReview by Giggens: https://www.youtube.com/user/Giggens\n\nISOBEL - SCARLET / 2026 / ATLANTIC / INDIE POP\n\nGIGGENS LOVE IT/10' + tail],
  ['test-not-good', 'Made Up - Test Only ALBUM REVIEW', '2026-12-01', 'MADE UP - TEST ONLY / 2026 / NONE / NOISE\n\nNOT GOOD/10' + tail],
]
const seed = readFileSync(new URL('../../site/reviews.json', import.meta.url))
createServer((q, r) => {
  if (q.url === '/reviews.json') return r.end(seed)
  if (!q.headers['x-goog-api-key']) return r.writeHead(403).end('no key')
  r.end(JSON.stringify({ items: v.map(([videoId, title, d, description]) => ({ snippet: { title, description, publishedAt: d + 'T12:00:00Z' }, contentDetails: { videoId, videoPublishedAt: d + 'T12:00:00Z' } })) }))
}).listen(8791)
