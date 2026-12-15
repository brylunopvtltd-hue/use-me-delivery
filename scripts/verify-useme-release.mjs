#!/usr/bin/env node
/**
 * Offline release-source integrity checks. No network calls and no production writes.
 * Usage: node scripts/verify-useme-release.mjs [release-source/live]
 */
import { createHash } from 'node:crypto';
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

if (manifest.assetCount !== manifest.assets.length) {
  errors.push(`Manifest count mismatch: ${manifest.assetCount}/${manifest.assets.length}`);
}
const assetFiles = files.filter(file => path.relative(root, file) !== 'asset-manifest.sha256.json');
if (assetFiles.length !== manifest.assets.length) {
  errors.push(`Static file count mismatch: found ${assetFiles.length}, manifest lists ${manifest.assets.length}`);
}
for (const item of manifest.assets) {
  const target = path.resolve(root, item.file);
  if (!target.startsWith(root + path.sep) || !files.includes(target)) {
    errors.push(`Missing or unsafe manifest asset: ${item.file}`);
    continue;
  }
  const bytes = await readFile(target);
  const actualHash = createHash('sha256').update(bytes).digest('hex');
  if (bytes.byteLength !== item.bytes) errors.push(`Asset byte count mismatch: ${item.file}`);
  if (actualHash !== item.sha256) errors.push(`Asset checksum mismatch: ${item.file}`);
}
if (!html.includes('useme-reports-scoped-v1.css')) errors.push('Scoped Owner Reports CSS is not linked.');
 // Standalone Owner Admin App must remain isolated from the public Website shell.
const ownerAppPath = path.join(root, 'owner-app.html');
const ownerApp = await readFile(ownerAppPath, 'utf8');
const ownerManifest = JSON.parse(await readFile(path.join(root, 'owner-manifest.webmanifest'), 'utf8'));
if (!ownerApp.includes('id="owner" class="page active"')) errors.push('Standalone Owner app root is missing or inactive.');
if (ownerApp.includes('class="useme-header"') || ownerApp.includes('id="usemeGlobalLocationBar"') || ownerApp.includes('<main class="shell"')) {
  errors.push('Standalone Owner app contains the public Website shell.');
}
if (!ownerApp.includes('ownerAppMenu') || !ownerApp.includes('owner-mobile-nav-open') || !ownerApp.includes('id="ownerLoginCard"')) {
  errors.push('Standalone Owner app is missing its mobile navigation or secure login surface.');
}
if (ownerManifest.start_url !== '/owner' || ownerManifest.display !== 'standalone' || ownerManifest.id !== '/owner') {
  errors.push('Owner PWA manifest is not isolated with standalone display and /owner start URL.');
}
const ownerRefs = [];
for (const match of ownerApp.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) ownerRefs.push(match[1]);
for (const match of ownerApp.matchAll(/<link\b(?=[^>]*\brel=["']stylesheet["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/gi)) ownerRefs.push(match[1]);
for (const ref of ownerRefs) {
  if (/^(?:https?:)?\/\//i.test(ref) || ref.startsWith('data:')) continue;
  const clean = ref.split(/[?#]/, 1)[0];
  const target = path.resolve(root, '.' + (clean.startsWith('/') ? clean : '/' + clean));
  if (!target.startsWith(root + path.sep) || !files.includes(target)) errors.push('Missing or unsafe Owner app reference: ' + ref);
}
const ownerIds = [...ownerApp.matchAll(/\bid=["']([^"']+)["']/gi)].map(match => match[1]);
const ownerDuplicates = [...new Set(ownerIds.filter((id, i) => ownerIds.indexOf(id) !== i))];
if (ownerDuplicates.length) errors.push('Duplicate Owner app HTML IDs: ' + ownerDuplicates.join(', '));

const finance = await readFile(path.join(root, 'assets/useme-finance-workflows-v1.js'), 'utf8');
if (!finance.includes('(async () => {')) errors.push('Finance async IIFE fix is missing.');
const core = await readFile(path.join(root, 'assets/useme-core-perf1.js'), 'utf8');
if (!/usemeCheckoutRequestId\('marketplace',\{\s*customer:checkoutUser\.id/.test(core)) {
  errors.push('Marketplace retry fingerprint is not scoped to the signed-in customer.');
}
if (!core.includes("redirectTo:window.location.origin+(location.pathname.startsWith('/owner')?'/owner':'/profile')")) {
  errors.push('Customer and Owner password reset request flow is missing.');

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
if (!html.includes('useme-core-perf1.js?v=20261215-auth-fix-v1')) {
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
  for (const required of ['shopApplyVisitorNotice', 'shopApplyForm']) {
    if (!shopApplyPage.includes(required)) errors.push(`Shop application sign-in gate is missing: ${required}`);
  }
}
if (!core.includes("shopApply:'/register-shop'") || !core.includes("shopApply:'Register Shop'")) {
  errors.push('Dedicated shop registration route or title is missing.');
}
if (!html.includes('href="/register-shop"') || !html.includes("go('shopApply')")) {
  errors.push('Shop registration navigation link is missing.');
}
if (!html.includes('href="/seller"') || !html.includes("go('seller')") ||
    !html.includes('id="teamMenuAccess" class="hidden"') ||
    !html.includes('id="ownerMenuAccess" class="hidden"') ||
    !html.includes('id="usemeWorkspaceMenuLabel"')) {
  errors.push('Partner or role-specific workspace navigation is missing.');
}
const teamJs = await readFile(path.join(root, 'assets/useme-team.js'), 'utf8');
const ownerJs = await readFile(path.join(root, 'assets/useme-owner-center.js'), 'utf8');
if (!teamJs.includes("$('teamMenuAccess')?.classList.toggle('hidden',!(permission.announcements||permission.catalogue))")) {
  errors.push('Team workspace navigation is not permission-gated.');
}
if (!ownerJs.includes("$('ownerMenuAccess')?.classList.toggle('hidden',r.role!=='owner')")) {
  errors.push('Owner workspace navigation is not role-gated.');
}
if (html.includes('Use email login link instead') || html.includes('id="googleAuth"')) {
  errors.push('Unrequested email-link login option remains on the account page.');
}
if (!html.includes('useme-auth-simple-v1.css?v=20261215-auth-simple-v2') ||
    !html.includes('useme-phase4.js?v=20261215-phase4-auth-guard-v1') ||
    !html.includes('useme-team.js?v=20261215-team-menu-v2') ||
    !html.includes('useme-owner-center.js?v=20261215-catalogue-pagination-v2')) {
  errors.push('Page-specific CSS/JavaScript cache keys are stale.');
}
const sellerStart = html.indexOf('<section id="seller"');
const ordersStart = html.indexOf('<section id="orders"');
const offersStart = html.indexOf('<section id="offers"');
const mapStart = html.indexOf('<section id="map"');
if (sellerStart < 0 || ordersStart < 0 || offersStart < 0 || mapStart < 0) {
  errors.push('Seller or Offers page boundaries are missing.');
} else {
  const sellerPage = html.slice(sellerStart, ordersStart);
  const offersPage = html.slice(offersStart, mapStart);
  for (const unwanted of ['id="managementPanel"', 'id="shopApprovalPanel"', 'id="managedOrders"', 'id="ownerSellerAccess']) {
    if (sellerPage.includes(unwanted)) errors.push(`Seller page contains Owner-only content: ${unwanted}`);
  }
  for (const placeholder of ['Fresh Dosa Combo', 'Skin Care Combo', 'Colombo Fashion Shopping', 'id="realKm"', 'id="realRoad"']) {
    if (offersPage.includes(placeholder)) errors.push(`Offers page contains hard-coded sample content: ${placeholder}`);
  }
  for (const required of ['usemePromoOffersCarousel', 'usemePromoOffersFlash', 'usemeOffersNews']) {
    if (!offersPage.includes(required)) errors.push(`Offers page is missing live campaign content: ${required}`);
  }
}
if (!html.includes('id="v4OwnerOrdersList"') || !html.includes('id="ownerShopsList"')) {
  errors.push('Owner order and shop administration pages are missing their dedicated containers.');
}
const phase4 = await readFile(path.join(root, 'assets/useme-phase4.js'), 'utf8');
if (!phase4.includes("ownerList=$('v4OwnerOrdersList')") || !phase4.includes('if(!ownerList||!db())return')) {
  errors.push('Owner order loader still depends on the legacy Seller page container.');
}
if (!core.includes("if(!panel||!box||!usemeDb||usemeRole!=='owner')return") ||
    !core.includes("if(!panel||!box||!usemeDb||!await currentUsemeUser())return")) {
  errors.push('Legacy Owner panel fallbacks are not guarded after page separation.');
}
if (!phase4.includes("$('v4ManagerMetrics')||$('v4OwnerOrderStats')")) {
  errors.push('Owner order statistics are not connected to the dedicated Owner page.');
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
