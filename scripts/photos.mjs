/**
 * Home-page gallery pipeline.
 *
 *   npm run photos          Pull new photos from the "Website" album in Apple Photos, then build.
 *   npm run photos:build    Only rebuild the web copies from photos/originals.
 *
 * Source of truth:
 *   photos/originals/<file>   full-size originals (kept in the repo, not served)
 *   src/data/gallery.json     which files are on the site, in [{ file, photosId? }] form
 *
 * Build writes public/gallery/<stem>.webp (photos, 1800px max) and <stem>.mp4 (videos,
 * 720p via macOS avconvert), fills in any missing aspect / focal-point / alt entries in
 * src/data, and deletes web copies no longer listed.
 *
 * Sync talks to Photos with JavaScript for Automation. Items added to the album are
 * exported (edits applied), EXIF/GPS stripped, and added to gallery.json with their
 * Photos id; the Photos caption becomes the alt text. Take an item out of the album
 * and the next sync takes it off the site. Photos added any other way are left alone.
 *
 * Env: PHOTOS_ALBUM (default "Website").
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, basename } from "node:path";
import sharp from "sharp";
import smartcrop from "smartcrop-sharp";

const ORIGINALS = "photos/originals";
const OUT = "public/gallery";
const DATA = "src/data";
const GALLERY = `${DATA}/gallery.json`;
const ASPECTS = `${DATA}/aspects.json`;
const FOCAL = `${DATA}/focalPoints.json`;
const ALTS = `${DATA}/galleryAlts.json`;
const ALBUM = process.env.PHOTOS_ALBUM || "Website";

const VIDEO_EXTS = new Set([".mov", ".mp4", ".m4v"]);
const MAX_EDGE = 1800;

const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback);
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const isVideo = (f) => VIDEO_EXTS.has(extname(f).toLowerCase());
const stem = (f) => basename(f, extname(f));
const webName = (f) => `${stem(f)}.${isVideo(f) ? "mp4" : "webp"}`;

function aspectBucket(w, h) {
  const r = w / h;
  if (r < 0.5) return "tower";
  if (r < 0.7) return "tallport";
  if (r < 0.9) return "portrait";
  if (r < 1.12) return "square";
  if (r < 2) return "landscape";
  return "panorama";
}

// Opens an image with sharp. Some iPhone JPEGs (an extra "AMPF" segment ahead of
// the EXIF) trip up libvips, so those are re-saved through macOS sips first.
async function openImage(path) {
  try {
    await sharp(path).metadata();
    return sharp(path);
  } catch {
    const tmp = join(mkdtempSync(join(tmpdir(), "photos-sips-")), "img.jpg");
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "best", path, "--out", tmp], { stdio: "ignore" });
    const buf = readFileSync(tmp);
    rmSync(join(tmp, ".."), { recursive: true, force: true });
    return sharp(buf);
  }
}

// ── Sync from Apple Photos ──────────────────────────────────────────────────

function jxa(script) {
  return execFileSync("osascript", ["-l", "JavaScript", "-e", script], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 10 * 60 * 1000,
  }).trim();
}

function listAlbum() {
  const out = jxa(`
    const Photos = Application("Photos");
    const albums = Photos.albums.whose({ name: ${JSON.stringify(ALBUM)} })();
    if (!albums.length) { "MISSING" } else {
      JSON.stringify(albums[0].mediaItems().map((i) => ({
        id: i.id(), filename: i.filename(), caption: i.description() || "",
      })));
    }
  `);
  if (out === "MISSING") {
    console.error(`No album called "${ALBUM}" in Photos. Create it, add photos, then run again.`);
    process.exit(1);
  }
  return JSON.parse(out);
}

function exportItem(id, dir) {
  // Exports the edited version (usingOriginals: false), so crops and adjustments
  // made in Photos carry over. HEIC comes out as JPEG.
  jxa(`
    const Photos = Application("Photos");
    Photos.export([Photos.mediaItems.byId(${JSON.stringify(id)})], { to: Path(${JSON.stringify(dir)}), usingOriginals: false });
  `);
  const files = readdirSync(dir).filter((f) => !f.startsWith("."));
  if (!files.length) throw new Error("Photos exported nothing (is the original still downloading from iCloud?)");
  return join(dir, files[0]);
}

function freeName(name, taken) {
  let n = name, i = 2;
  while (taken.has(stem(n).toLowerCase())) n = `${stem(name)}-${i++}${extname(name)}`;
  return n;
}

async function sync() {
  const gallery = readJson(GALLERY, []);
  const alts = readJson(ALTS, {});
  const album = listAlbum();
  const inAlbum = new Set(album.map((a) => a.id));
  const known = new Map(gallery.filter((g) => g.photosId).map((g) => [g.photosId, g]));
  console.log(`"${ALBUM}" has ${album.length} item(s); ${known.size} already on the site.`);

  // Removed from the album → off the site.
  const kept = [];
  for (const g of gallery) {
    if (g.photosId && !inAlbum.has(g.photosId)) {
      console.log(`  - ${g.file} (no longer in album)`);
      rmSync(join(ORIGINALS, g.file), { force: true });
      delete alts[g.file];
    } else kept.push(g);
  }

  const taken = new Set(kept.map((g) => stem(g.file).toLowerCase()));
  mkdirSync(ORIGINALS, { recursive: true });

  for (const item of album) {
    if (known.has(item.id)) {
      if (item.caption) alts[known.get(item.id).file] = item.caption;
      continue;
    }
    const tmp = mkdtempSync(join(tmpdir(), "photos-export-"));
    try {
      const exported = exportItem(item.id, tmp);
      const video = isVideo(exported);
      const file = freeName(video ? `${stem(item.filename)}.mp4` : `${stem(item.filename)}.jpeg`, taken);
      const dest = join(ORIGINALS, file);
      if (video) {
        execFileSync("avconvert", ["--preset", "Preset1920x1080", "--source", exported, "--output", dest, "--replace"], { stdio: "ignore" });
      } else {
        // rotate() bakes in EXIF orientation; sharp drops all metadata (GPS included) on output.
        await (await openImage(exported)).rotate().resize({ width: 4000, height: 4000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90, mozjpeg: true }).toFile(dest);
      }
      taken.add(stem(file).toLowerCase());
      kept.push({ file, photosId: item.id });
      if (item.caption) alts[file] = item.caption;
      console.log(`  + ${file}`);
    } catch (err) {
      console.error(`  ! ${item.filename}: ${err.message.split("\n")[0]}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  writeJson(GALLERY, kept);
  writeJson(ALTS, alts);
}

// ── Build web copies ────────────────────────────────────────────────────────

async function build() {
  const gallery = readJson(GALLERY, []);
  const aspects = readJson(ASPECTS, {});
  const focal = readJson(FOCAL, {});
  mkdirSync(OUT, { recursive: true });

  let made = 0;
  for (const { file } of gallery) {
    const src = join(ORIGINALS, file);
    if (!existsSync(src)) { console.error(`  ! missing ${src}`); continue; }
    const dest = join(OUT, webName(file));
    const fresh = existsSync(dest) && statSync(dest).mtimeMs >= statSync(src).mtimeMs;

    if (isVideo(file)) {
      if (!fresh) {
        execFileSync("avconvert", ["--preset", "Preset1280x720", "--source", src, "--output", dest, "--replace"], { stdio: "ignore" });
        // Already-small clips can come out bigger; then serve the source as is.
        if (statSync(dest).size > statSync(src).size) copyFileSync(src, dest);
        made++;
      }
      continue;
    }

    if (!fresh) {
      await (await openImage(src)).rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(dest);
      made++;
    }
    if (!aspects[file] || !focal[file]) {
      const { width, height } = await sharp(dest).metadata();
      if (!aspects[file]) aspects[file] = aspectBucket(width, height);
      if (!focal[file]) {
        const side = Math.min(width, height);
        const { topCrop: c } = await smartcrop.crop(dest, { width: side, height: side });
        focal[file] = `${Math.round(((c.x + c.width / 2) / width) * 100)}% ${Math.round(((c.y + c.height / 2) / height) * 100)}%`;
      }
    }
  }

  // Drop web copies nothing points to any more.
  const wanted = new Set(gallery.map((g) => webName(g.file)));
  for (const f of readdirSync(OUT)) if (!wanted.has(f)) rmSync(join(OUT, f));

  writeJson(ASPECTS, aspects);
  writeJson(FOCAL, focal);
  console.log(`Gallery: ${gallery.length} items, ${made} rebuilt → ${OUT}`);
}

const cmd = process.argv[2] || "sync";
if (cmd === "sync") { await sync(); await build(); }
else if (cmd === "build") await build();
else { console.error("usage: node scripts/photos.mjs [sync|build]"); process.exit(1); }
