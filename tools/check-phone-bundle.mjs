// Adds up what a phone downloads to open /join, gzipped, and fails when it passes the budget
// (issue #20: the phone chunk is under 150 KB gzipped). It reads the manifest vite writes with
// `build.manifest`, so run it after `npm run build`.
//   node tools/check-phone-bundle.mjs [distDir] [limitBytes]
// What /join loads: the entry chunk and its static imports, then the chunks `src/phoneRoute.ts`
// imports on demand (the phone screen, the content, the room) and their static imports. The stage
// and remote screens are not loaded. Fonts are separate files fetched by the page's CSS and are not counted.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const ENTRY = 'index.html';
const ROOM = 'src/room/index.ts';
const ON_DEMAND = ['src/screens/phone/index.ts', 'src/content/index.ts', 'src/room/index.ts'];

const dist = path.resolve(process.argv[2] ?? 'dist');
const limit = Number(process.argv[3] ?? 150_000);

const manifest = JSON.parse(readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8'));

const chunks = new Set();
const visit = (key) => {
  if (chunks.has(key)) return;
  const chunk = manifest[key];
  if (chunk === undefined) {
    console.error(
      `check-phone-bundle: the manifest has no chunk "${key}". Update ON_DEMAND to match src/phoneRoute.ts.`,
    );
    process.exit(1);
  }
  chunks.add(key);
  for (const next of chunk.imports ?? []) visit(next);
};
for (const key of [ENTRY, ...ON_DEMAND]) visit(key);

let total = 0;
for (const key of chunks) {
  const chunk = manifest[key];
  for (const file of [chunk.file, ...(chunk.css ?? [])]) {
    total += gzipSync(readFileSync(path.join(dist, file)), { level: 9 }).length;
  }
}

// The cloud room (Firestore) is a chunk the room module loads on demand, when the deployment names a
// cloud project. It is not part of the budget above, so say what it adds instead of leaving it unseen.
const gzipped = (key) => {
  const chunk = manifest[key];
  return [chunk.file, ...(chunk.css ?? [])].reduce(
    (sum, file) => sum + gzipSync(readFileSync(path.join(dist, file)), { level: 9 }).length,
    0,
  );
};
const cloud = new Set();
const visitCloud = (key) => {
  if (chunks.has(key) || cloud.has(key) || manifest[key] === undefined) return;
  cloud.add(key);
  for (const next of manifest[key].imports ?? []) visitCloud(next);
};
for (const key of manifest[ROOM]?.dynamicImports ?? []) visitCloud(key);
const cloudTotal = [...cloud].reduce((sum, key) => sum + gzipped(key), 0);

const kb = (total / 1000).toFixed(1);
if (total > limit) {
  console.error(
    `The phone route downloads ${kb} KB gzipped, over the ${String(limit / 1000)} KB budget.`,
  );
  process.exit(1);
}
console.log(
  `The phone route downloads ${kb} KB gzipped, within the ${String(limit / 1000)} KB budget.`,
);
if (cloud.size > 0) {
  console.log(
    `Not in that figure: the cloud room, fetched when a cloud project is configured, adds ${(cloudTotal / 1000).toFixed(1)} KB gzipped (${((total + cloudTotal) / 1000).toFixed(1)} KB in all).`,
  );
}
