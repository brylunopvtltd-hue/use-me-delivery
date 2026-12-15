#!/usr/bin/env node
/**
 * Offline release-source integrity checks. No network calls and no production writes.
 * Usage: node scripts/verify-useme-release.mjs [release-source/live]
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? 'release-source/live');
const htmlPath = path.join(root, 'index.html');
const html = await readFile(htmlPath, 'utf8');
const manifest = JSON.parse(await readFile(path.join(root, 'asset-manifest.sha256.json'), 'utf8'));

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full));
    else found.push(full);
  }
  return found;
}

const files = await walk(root);
const jsFiles = files.filter(file => file.endsWith('.js'));
const errors = [];
for (const file of jsFiles) {
  try {
    new vm.Script(await readFile(file, 'utf8'), { filename: file });
  } catch (error) {
    errors.push(`JavaScript syntax: ${path.relative(root, file)}: ${error.message}`);
  }
}

const localRefs = [];
for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) localRefs.push(match[1]);
for (const match of html.matchAll(/<link\b(?=[^>]*\brel=["']stylesheet["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/gi)) localRefs.push(match[1]);
for (const ref of localRefs) {
  if (/^(?:https?:)?\/\//i.test(ref) || ref.startsWith('data:')) continue;
  const clean = ref.split(/[?#]/, 1)[0];
  const target = path.resolve(root, '.' + (clean.startsWith('/') ? clean : '/' + clean));
  if (!target.startsWith(root + path.sep) || !files.includes(target)) {
    errors.push(`Missing or unsafe local HTML reference: ${ref}`);
  }
}

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(match => match[1]);
const duplicates = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
if (duplicates.length) errors.push(`Duplicate HTML IDs: ${duplicates.join(', ')}`);

if (manifest.assetCount !== 61 || manifest.assets.length !== 61) {
  errors.push(`Expected 61 archived assets; manifest lists ${manifest.assetCount}/${manifest.assets.length}`);
}
if (!html.includes('useme-reports-scoped-v1.css')) errors.push('Scoped Owner Reports CSS is not linked.');
const finance = await readFile(path.join(root, 'assets/useme-finance-workflows-v1.js'), 'utf8');
if (!finance.includes('(async () => {')) errors.push('Finance async IIFE fix is missing.');
const core = await readFile(path.join(root, 'assets/useme-core-perf1.js'), 'utf8');
if (!/usemeCheckoutRequestId\('marketplace',\{\s*customer:checkoutUser\.id/.test(core)) {
  errors.push('Marketplace retry fingerprint is not scoped to the signed-in customer.');
}
if (!core.includes('resetPasswordForEmail(email,{redirectTo:window.location.origin+\'/profile\'})')) {
  errors.push('Customer password reset request flow is missing.');
}
if (!core.includes("event==='PASSWORD_RECOVERY'") || !core.includes('usemeDb.auth.updateUser({password})')) {
  errors.push('Password recovery event handling or password update flow is missing.');
}
if (!core.includes('async function usemeSignIn()') || !core.includes('Sign-in is temporarily unavailable')) {
  errors.push('Hardened customer sign-in handler is missing.');
}
if (!html.includes('id="usemePasswordResetRequest"') || !html.includes('id="usemePasswordRecovery"') || !html.includes('id="loginButton"')) {
  errors.push('Customer password recovery UI is incomplete.');
}
if (!html.includes('id="authLoginPanel"') || !html.includes('id="authSignupPanel"') || !html.includes('id="authTabLogin"') || !html.includes('id="authTabSignup"')) {
  errors.push('Simple sign-in and create-account tabs are missing.');
}
if (!html.includes('useme-core-perf1.js?v=20261215-auth-simple-v2')) {
  errors.push('Authentication JavaScript cache key is stale.');
}
const accountStart = html.indexOf('<section id="account"');
const shopApplyStart = html.indexOf('<section id="shopApply"');
const teamStart = html.indexOf('<section id="team"');
if (accountStart < 0 || shopApplyStart < 0 || teamStart < 0 || !(accountStart < shopApplyStart && shopApplyStart < teamStart)) {
  errors.push('Account, shop registration, and team pages are not separated in the expected order.');
} else {
  const accountPage = html.slice(accountStart, shopApplyStart);
  const shopApplyPage = html.slice(shopApplyStart, teamStart);
  for (const unwanted of ['shopApplyName', 'ownerAccountAccess', 'teamAccountAccess', 'v3-seller-entry', 'magicEmail', 'googleAuth']) {
    if (accountPage.includes(unwanted)) errors.push(`Account page contains unrelated content: ${unwanted}`);
  }
  for (const required of ['shopApplyName', 'shopApplyAddress', 'shopApplyPhone', 'shopApplyNotes', 'shopApplyStatus', 'myShopApplications']) {
    if (!shopApplyPage.includes(required)) errors.push(`Dedicated shop registration page is missing: ${required}`);
  }
}
if (!core.includes("shopApply:'/register-shop'") || !core.includes("shopApply:'Register Shop'")) {
  errors.push('Dedicated shop registration route or title is missing.');
}
if (!html.includes('href="/register-shop"') || !html.includes("go('shopApply')")) {
  errors.push('Shop registration navigation link is missing.');
}
if (html.includes('Use email login link instead') || html.includes('id="googleAuth"')) {
  errors.push('Unrequested email-link login option remains on the account page.');
}
if (!html.includes('id="resendConfirmationButton" type="button" class="useme-auth-secondary hidden"')) {
  errors.push('Verification resend action must remain hidden until registration requests email confirmation.');
}
if (!core.includes('function usemeSetAuthMode(mode)') || !core.includes('function usemeTogglePassword(id,button)')) {
  errors.push('Authentication tabs or show/hide password controls are missing.');
}
const authCss = await readFile(path.join(root, 'assets/useme-auth-simple-v1.css'), 'utf8');
if (!authCss.includes('.useme-auth-tabs') || !authCss.includes('.useme-auth-primary')) {
  errors.push('Mobile-first authentication styles are missing.');
}
if (!/usemeCheckoutRequestId\('service',\{customer:user\.id/.test(core)) {
  errors.push('Service-order retry fingerprint is not scoped to the signed-in customer.');
}

const globalCss = await readFile(path.join(root, 'assets/useme-reports-scoped-v1.css'), 'utf8');
if (/(^|[,}\s])(html|body|:root)(\s|[,:{.#[])/m.test(globalCss)) {
  errors.push('Owner Reports CSS contains a global html/body/:root selector.');
}

console.log(`Checked ${jsFiles.length} JavaScript files, ${localRefs.length} local HTML references, ${ids.length} HTML IDs, and ${manifest.assetCount} archived assets.`);
if (errors.length) {
  for (const error of errors) console.error('FAIL:', error);
  process.exitCode = 1;
} else {
  console.log('USE ME release-source integrity checks passed.');
}
