# Needledrop Stats

[needledrop.adler.codes](https://needledrop.adler.codes): every album review scored by [The Needle Drop](https://www.theneedledrop.com) since 2012, shelved by score. A fan site, not affiliated with The Needle Drop.

The site is plain HTML, CSS and JS in `site/`, with no build step. Pushing to `master` publishes it through GitHub Pages.

    npm run dev     # http://localhost:8000

## Where the reviews come from

`worker/` is a Cloudflare Worker called `needledrop`, with a D1 database of the same name. The site reads its `/reviews.json`, and falls back to the copy published with the site.

- Every day at 05:17 UTC it reads the channel's latest 50 uploads from YouTube, saves the scored reviews, and looks up missing Pitchfork scores on Wikipedia.
- Four times a day it refreshes the 50 reviews it hasn't checked for longest, because YouTube allows stored data for 30 days at most.
- `/status` shows the last ten runs. The `flagged` table holds videos it couldn't score. To add one, put it in `BY_HAND` in `worker/src/parse.js` and deploy.

    cd worker && npm install
    npm test                  # checks the parser against the 2022 data
    npx wrangler deploy       # needs the YOUTUBE_API_KEY secret, set once in Cloudflare

Reviews up to June 2022 came from the 2022 scrapers (`scrape_*.js`) and `public/tndstats.db`.
