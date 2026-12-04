#!/usr/bin/env node
/* ============================================================
   generate-sri.mjs — lock third-party files with integrity hashes
   ------------------------------------------------------------
   What it does: for every <script> or <link> tag in index.html that
   carries the marker attribute  data-sri , it downloads the file,
   computes a SHA-384 hash and writes  integrity="sha384-..."  onto the tag.
   The browser then refuses the file if it was ever tampered with
   (for example if the CDN were compromised).

   Run it with internet access, from the project folder:
       node tools/generate-sri.mjs
   or on another file:
       node tools/generate-sri.mjs path/to/index.html

   Run it again whenever you change a CDN version number.
   Needs Node 18 or newer. No packages to install.
   ============================================================ */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const file = process.argv[2] || new URL('../index.html', import.meta.url).pathname;
let html = await readFile(file, 'utf8');

const tagRe = /<(script|link)\b[^>]*\bdata-sri\b[^>]*>/g;
const tags = [...html.matchAll(tagRe)].map((m) => m[0]);
if (!tags.length) {
  console.log('No tags marked with data-sri were found.');
  process.exit(0);
}

let changed = 0;
for (const tag of tags) {
  const url = (tag.match(/\b(?:src|href)="(https?:\/\/[^"]+)"/) || [])[1];
  if (!url) { console.warn('Skipped (no absolute URL):', tag); continue; }

  const res = await fetch(url);
  if (!res.ok) { console.error(`FAILED ${res.status} ${url}`); process.exitCode = 1; continue; }
  const hash = createHash('sha384').update(Buffer.from(await res.arrayBuffer())).digest('base64');
  const integrity = `sha384-${hash}`;

  let next = tag.replace(/\sintegrity="[^"]*"/, '');                 // drop an old hash
  next = next.replace(/\bdata-sri\b/, `integrity="${integrity}" data-sri`);
  html = html.replace(tag, next);
  changed++;
  console.log(`OK  ${url}\n    ${integrity}`);
}

await writeFile(file, html);
console.log(`\nUpdated ${changed} tag(s) in ${file}`);
