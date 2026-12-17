// Removes hidden metadata (GPS location, camera model, timestamps, etc.) from images.
//
//   node scripts/strip-image-metadata.mjs [folder ...]          strip in place
//   node scripts/strip-image-metadata.mjs --check [folder ...]  only report; exit 1 if any found
//
// With no folder given it uses public/. `npm run build` runs it on dist/ automatically
// (see "postbuild" in package.json), so every deployed image is clean even if a photo
// with metadata gets added to public/ by accident. Run `npm run images:strip` to clean
// the originals in public/ too.

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const folders = args.filter((a) => a !== '--check');
if (folders.length === 0) folders.push('public');

const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (EXTENSIONS.has(extname(entry.name).toLowerCase())) yield path;
  }
}

// A JPEG is a list of segments. Besides the pixel data, the only ones a web image needs are
// APP0 (JFIF header) and APP2 (color profile). APP1 holds EXIF/GPS and XMP, APP13 holds
// IPTC, COM holds free-text comments, and the other APPn segments hold vendor data.
function jpegHasExtraSegments(buf) {
  let i = 2; // skip the FFD8 start marker
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xda) return false; // start of pixel data: no more metadata segments
    if (marker === 0xfe) return true; // COM
    if (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2) return true; // APP1, APP3-APP15
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return false;
}

async function hasMetadata(path) {
  const meta = await sharp(path).metadata();
  if (meta.exif || meta.xmp || meta.iptc || meta.comments?.length) return true;
  if (meta.format === 'jpeg') return jpegHasExtraSegments(await readFile(path));
  return false;
}

async function strip(path) {
  const ext = extname(path).toLowerCase();
  // .rotate() bakes the EXIF orientation into the pixels so photos don't turn sideways
  // once the orientation tag is gone. The color profile is kept; everything else is dropped.
  let image = sharp(path).rotate().keepIccProfile();
  if (ext === '.png') image = image.png({ compressionLevel: 9 });
  else if (ext === '.webp') image = image.webp({ quality: 90 });
  else image = image.jpeg({ quality: 90, mozjpeg: true });
  await writeFile(path, await image.toBuffer());
}

let found = 0;
for (const folder of folders) {
  for await (const path of walk(folder)) {
    if (!(await hasMetadata(path))) continue;
    found += 1;
    if (checkOnly) {
      console.log(`metadata found: ${path}`);
    } else {
      await strip(path);
      console.log(`stripped: ${path}`);
    }
  }
}

if (checkOnly && found > 0) {
  console.error(`\n${found} image(s) contain metadata. Run: npm run images:strip`);
  process.exit(1);
}
if (!checkOnly) console.log(found ? `Done: ${found} image(s) cleaned.` : 'All images already clean.');
