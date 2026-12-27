import assert from 'node:assert'
import { read, titles } from '../src/lookup.js'
const page = (title, artist, name = title) => ({ title, revisions: [{ slots: { main: { content: `{{Infobox album\n| name = ${name}\n| artist = ${artist}\n}}\n| rev4 = ''[[Pitchfork (website)|Pitchfork]]''\n| rev4score = 8.6/10<ref/>` } } }] })
const ok = (artist, album, p) => assert.equal(read({ artist, album }, p)?.pf, 8.6, artist), no = (artist, album, p) => assert.equal(read({ artist, album }, p), null, artist)
ok('Charli XCX', 'BRAT', page('Brat (album)', '[[Charli XCX]]')); assert(titles({ artist: 'Charli XCX', album: 'BRAT' }).includes('Brat (album)'))
ok('J.I.D', 'The Forever Story', page('The Forever Story', '[[JID (rapper)|JID]]'))
ok('Mannequin P*ssy', 'I Got Heaven', page('I Got Heaven', '[[Mannequin Pussy]]'))
ok('Aminé & KAYTRANADA', 'KaytrAminé', page('Kaytraminé', '[[Aminé (rapper)|Aminé]] and [[Kaytranada]]'))
no('Fine', 'Jazz dreams', page('Jazz Dreams', '[[Somebody Else]]')); no('Swans', 'Blue', page('Blue (Joni Mitchell album)', '[[Joni Mitchell]]')); no('PISS', 'Greed', page('Greed', '[[Godsmack]]'))
console.log('lookup ok')
