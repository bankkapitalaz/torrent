import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'public'], { stdio: 'ignore' });
let failures = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};

try {
  await sleep(800);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  // 1) Home
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#home-categories .category-card', { timeout: 8000 });
  const cards = await page.locator('#home-categories .category-card').count();
  check('Ana səhifə: kateqoriya kartları', cards >= 18, `${cards}`);

  // 2) Apply wizard
  await page.goto(`${BASE}/#/apply`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#apply-form', { timeout: 5000 });
  await page.click('[data-next="2"]');
  const catErr = await page.locator('#f-category-error').textContent();
  check('Form: boş addımda validasiya', catErr.trim().length > 0, catErr);

  await page.selectOption('#f-category', 'kitabxana');
  const routeVisible = await page.locator('#route-preview').isVisible();
  check('Form: yönləndirmə önizləməsi', routeVisible);
  await page.fill('#f-subject', `E2E test müraciəti ${Date.now()}`);
  await page.fill('#f-description', 'Bu avtomatik E2E test müraciətidir, zəhmət olmasa nəzərə almayın. Test məqsədilə yaradılıb.');
  await page.click('[data-next="2"]');
  await page.waitForSelector('.form-step[data-step="2"]:not([hidden])');
  await page.click('[data-next="3"]');
  await page.waitForSelector('.form-step[data-step="3"]:not([hidden])');
  await page.check('#f-anonymous');
  await page.check('#f-consent');
  await page.click('[data-next="4"]');
  await page.waitForSelector('.form-step[data-step="4"]:not([hidden])');
  const reviewText = await page.locator('#review-box').textContent();
  check('Form: yoxlama ekranı anonim göstərir', reviewText.includes('Anonim'));
  await page.click('#submit-appeal');
  await page.waitForSelector('#apply-success:not([hidden])', { timeout: 25000 });
  const code = (await page.locator('#success-code').textContent()).trim();
  const pin = (await page.locator('#success-pin').textContent()).trim();
  check('Form: göndərmə kodu və PIN', /^BDU-\d{4}-[A-Z0-9]{6}$/.test(code) && /^\d{6}$/.test(pin), `${code} / ${pin}`);

  // 3) Track
  await page.goto(`${BASE}/#/track`, { waitUntil: 'domcontentloaded' });
  await page.fill('#track-code', code);
  await page.fill('#track-pin', pin);
  await page.click('#track-submit');
  await page.waitForSelector('#track-result:not([hidden])', { timeout: 20000 });
  const badge = await page.locator('#track-status-badge').textContent();
  check('İzləmə: status göstərilir', badge.trim() === 'Yeni', badge);

  // 4) Info
  await page.goto(`${BASE}/#/info`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#info-list .info-card', { timeout: 5000 });
  const infoCount = await page.locator('#info-list .info-card').count();
  check('Məlumat səhifəsi: kartlar', infoCount >= 40, `${infoCount}`);
  await page.fill('#info-search', 'kitabxana fondu');
  await sleep(400);
  const searchCount = await page.locator('#info-list .info-card').count();
  check('Məlumat səhifəsi: axtarış', searchCount > 0 && searchCount < infoCount, `${searchCount}`);

  // 5) Chatbot
  await page.click('#chat-launcher');
  await page.waitForSelector('#chat-panel:not([hidden])');
  await page.fill('#chat-input', 'BDU-da neçə fakültə var?');
  await page.click('#chat-send');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg-bot').length >= 2, null, { timeout: 15000 });
  const botText = await page.locator('.chat-msg-bot').last().textContent();
  check('Chatbot: mənbəli cavab', botText.includes('16') && botText.includes('Mənbə'), botText.slice(0, 80));

  // 6) Admin
  const admin = await ctx.newPage();
  const adminErrors = [];
  admin.on('pageerror', (e) => adminErrors.push(e.message));
  await admin.goto(`${BASE}/admin.html`, { waitUntil: 'domcontentloaded' });
  await admin.fill('#login-username', 'torrent');
  await admin.fill('#login-password', 'wrong');
  await admin.click('#login-submit');
  await admin.waitForFunction(() => document.querySelector('#login-error')?.textContent.trim().length > 0, null, { timeout: 5000 });
  check('Admin: yanlış şifrə rədd olunur', (await admin.locator('#login-error').textContent()).includes('yanlış'));

  await admin.fill('#login-password', '0618');
  await admin.click('#login-submit');
  await admin.waitForSelector('#admin-app:not([hidden])', { timeout: 8000 });
  check('Admin: düzgün giriş', true);
  await admin.waitForSelector('#kpi-grid .kpi', { timeout: 30000 });
  const kpiCount = await admin.locator('#kpi-grid .kpi').count();
  check('Admin: dashboard KPI', kpiCount >= 8, `${kpiCount}`);
  await admin.click('[data-admin-nav="appeals"]');
  await admin.fill('#a-search', code);
  await admin.waitForFunction((c) => document.querySelector('#appeals-tbody')?.textContent.includes(c), code, { timeout: 10000 });
  check('Admin: axtarış müraciəti tapır', true);
  await admin.click(`[data-appeal-row="${code}"]`);
  await admin.waitForSelector('#detail-content:not([hidden])', { timeout: 10000 });
  const detailText = await admin.locator('#detail-fields').textContent();
  check('Admin: detal modalı', detailText.includes('E2E test'));

  check('JS xətası yoxdur (public)', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('JS xətası yoxdur (admin)', adminErrors.length === 0, adminErrors.slice(0, 3).join(' | '));
  console.log(`CREATED_CODE=${code}`);
  await browser.close();
} catch (err) {
  failures += 1;
  console.log('FAIL  E2E exception:', err.message);
} finally {
  server.kill('SIGKILL');
}
process.exit(failures ? 1 : 0);
