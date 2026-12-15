#!/usr/bin/env node
/**
 * Reconstructs the exact static asset tree archived from the deployed
 * Cloudflare Worker. This is an offline source-reconciliation utility only:
 * it does not call Cloudflare, deploy code, or change production.
 *
 * Usage:
 *   node scripts/extract-worker-assets.mjs
 *   node scripts/extract-worker-assets.mjs <bundle.js> <output-directory>
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundlePath = path.resolve(process.argv[2] ?? path.join(repoRoot, 'release-source/deployed-worker-bundle.js'));
const outputDir = path.resolve(process.argv[3] ?? path.join(repoRoot, 'release-source/deployed-assets'));
const source = await readFile(bundlePath, 'utf8');

const prefix = 'const assets=';
const start = source.indexOf(prefix);
if (start < 0) throw new Error('Could not find the archived const assets object.');

const jsonStart = start + prefix.length;
const suffix = "};addEventListener('fetch'";
const end = source.indexOf(suffix, jsonStart);
if (end < 0) throw new Error('Could not find the end of the archived assets object.');

let assets;
try {
  assets = JSON.parse(source.slice(jsonStart, end + 1));
} catch (error) {
  throw new Error(`Archived asset map is not valid JSON: ${error.message}`);
}
if (!assets || typeof assets !== 'object' || Array.isArray(assets)) {
  throw new Error('Archived asset map must be a plain object.');
}

const root = path.resolve(outputDir);
await mkdir(root, { recursive: true });
const manifest = [];
for (const [assetUrl, content] of Object.entries(assets).sort(([a], [b]) => a.localeCompare(b))) {
  if (!assetUrl.startsWith('/') || assetUrl.startsWith('//')) {
    throw new Error(`Refusing non-root asset path: ${assetUrl}`);
  }
  const segments = assetUrl.slice(1).split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
    throw new Error(`Refusing unsafe asset path: ${assetUrl}`);
  }
  if (typeof content !== 'string') {
    throw new Error(`Asset content is not text: ${assetUrl}`);
  }

  const destination = path.resolve(root, ...segments);
  if (!destination.startsWith(root + path.sep)) {
    throw new Error(`Asset escaped output directory: ${assetUrl}`);
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, content, 'utf8');

  const bytes = Buffer.byteLength(content, 'utf8');
  const sha256 = createHash('sha256').update(content, 'utf8').digest('hex');
  manifest.push({ url: assetUrl, file: path.relative(root, destination).split(path.sep).join('/'), bytes, sha256 });
}

const manifestPath = path.join(root, 'asset-manifest.sha256.json');
await writeFile(manifestPath, JSON.stringify({
  source: path.relative(repoRoot, bundlePath).split(path.sep).join('/'),
  assetCount: manifest.length,
  totalBytes: manifest.reduce((sum, item) => sum + item.bytes, 0),
  assets: manifest
}, null, 2) + '\n', 'utf8');

console.log(`Extracted ${manifest.length} assets (${manifest.reduce((sum, item) => sum + item.bytes, 0)} UTF-8 bytes) to ${root}`);
console.log(`Checksum manifest: ${manifestPath}`);
