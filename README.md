# Needledrop Stats

[needledrop.adler.codes](https://needledrop.adler.codes): 2,121 album reviews by [The Needle Drop](https://www.theneedledrop.com), January 2012 to June 2022, shelved by score. A fan site, not affiliated with The Needle Drop.

The site is plain HTML, CSS and JS in `site/`, with no build step. Pushing to `master` publishes it through GitHub Pages.

    npm run dev     # http://localhost:8000
    npm run data    # rebuild site/reviews.json from public/tndstats.db (Node 22.5 or later)

## Adding reviews

`scrape_reviews.js` and `scrape_artists.js` fill `public/tndstats.db`. They date from 2022 and need `npm install` and a `YOUTUBE_API_KEY`. Run `npm run data` afterwards.
