# claynicholson.com

Nice to meet you!

## Adding photos to the home page

1. In Apple Photos (Mac or iPhone), add photos or videos to the album **Website**.
   The caption you give a photo (Info → Add a Caption) becomes its alt text.
2. On the Mac, run:

   ```bash
   npm run photos
   ```

   This exports anything new in the album (with your edits applied, location data
   stripped) into `photos/originals/`, builds web copies into `public/gallery/`,
   and adds it to `src/data/gallery.json`. Take something out of the album and the
   next run takes it off the site.
3. Commit and push.

The first run asks macOS to let your terminal control Photos; allow it. If a photo
is only in iCloud, Photos downloads it during the export, which can take a moment.

`npm run photos:build` rebuilds the web copies from `photos/originals/` without
touching Photos (e.g. after changing sizes in `scripts/photos.mjs`). To drop one
of the older photos that didn't come from the album, delete its line from
`src/data/gallery.json` and run it.
