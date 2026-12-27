// When there is no genre playlist, his own style line decides
const WORDS = [
  ['rap', /\b(rap|hip[ -]?hop|trap|drill|boom bap|grime|cloud rap|phonk)\b/], ['metal', /metal|grindcore|deathcore|metalcore/],
  ['jazz', /jazz/], ['folk', /\b(folk|americana|bluegrass|country)\b(?! (rock|punk|rap))/],
  // Pitchfork files these under rock
  ['rock', /\b(art|dream|indie|noise|power|chamber|jangle|baroque|psych\w*|neo-psych\w*|hypnagogic|sophisti|slacker) pop|singer-songwriter/],
  ['electronic', /electronic|techno|house|idm|ambient|electro\b|edm|dance|drum and bass|dnb|jungle|footwork|vaporwave|trance|dubstep|breakbeat|indietronic|synthwave/],
  ['experimental', /experimental|noise(?! (rock|pop))|avant|drone|industrial/], ['pop', /pop(?! punk)|r&b|soul|funk|disco/], ['rock', /rock|punk|hardcore|emo|shoegaze|indie|wave|psych|grunge/],
]
export function genreFrom(styles) {
  // The first style he names counts most
  for (const s of styles.toLowerCase().split(',')) for (const [g, re] of WORDS) if (re.test(s)) return g
  return ''
}
