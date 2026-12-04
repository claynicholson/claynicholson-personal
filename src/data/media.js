// All gallery media files
// Each entry: { src, filename, type, span } where span picks the tile size

// The list lives in gallery.json and is maintained by scripts/photos.mjs
// (`npm run photos` pulls from the "Website" album in Apple Photos).
import gallery from "./gallery.json";

const allMedia = gallery.map((g) => g.file);

const VIDEO_EXTENSIONS = [".mov", ".mp4", ".m4v", ".webm"];

// Each photo's aspect bucket (filled in for new photos by scripts/photos.mjs).
import aspects from "./aspects.json";

// Bucket -> tile family. Cropping is acceptable, so tall/panorama shapes fold
// into the portrait / landscape families. Every tile height is a multiple of the
// 16-row photo band, so the varied sizes still interlock with no stranded gaps.
const FAMILY = {
  portrait: "p", tallport: "p", tower: "p", square: "q",
  landscape: "l", panorama: "l",
};
const VIDEO_FAMILY = { "IMG_7277.MOV": "l" }; // the one 16:9 clip; rest are 9:16 portrait

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Varied sizes make an organic mosaic instead of a uniform grid: mostly small
// tiles, punctuated by medium ones and the occasional large feature. Deterministic
// (filename hash) so server and client render identically.
function spanFor(filename, isVideo) {
  const fam = isVideo ? (VIDEO_FAMILY[filename] || "p") : (FAMILY[aspects[filename]] || "p");
  const r = hashStr(filename) % 100;
  if (fam === "q") return r < 55 ? "sq" : "p-md";
  if (fam === "l") return r < 78 ? "l-sm" : "l-lg";
  return r < 74 ? "p-sm" : r < 95 ? "p-md" : "p-lg";
}

export const galleryMedia = allMedia.map((filename) => {
  const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase();
  const isVideo = VIDEO_EXTENSIONS.includes(ext);

  return {
    src: webPath(filename),
    filename,
    type: isVideo ? "video" : "image",
    span: spanFor(filename, isVideo),
  };
});

// Web copies built by scripts/photos.mjs into public/gallery: photos as .webp,
// videos as 720p .mp4. Keys stay the original filenames.
function webPath(filename) {
  const dot = filename.lastIndexOf(".");
  const ext = filename.substring(dot).toLowerCase();
  return `/gallery/${filename.substring(0, dot)}.${VIDEO_EXTENSIONS.includes(ext) ? "mp4" : "webp"}`;
}

export function getMediaUrl(filename) {
  return webPath(filename);
}
