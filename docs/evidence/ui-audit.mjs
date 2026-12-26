// Run: PLAYWRIGHT_PATH=/path/to/playwright/index.mjs BASE=http://localhost:3000 node docs/evidence/ui-audit.mjs
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || "playwright");
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = process.env.OUT || "/tmp/mandate-ui";
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  ['home', '/'],
  ['app', '/app'],
  ['mandates', '/app/mandates'],
  ['activity', '/app/activity'],
  ['vault', '/app/vault'],
  ['checkout-reel', '/checkout/reel'],
  ['agents', '/agents'],
  ['merchant', '/merchant'],
  ['settlement', '/settlement'],
  ['developers', '/developers'],
  ['docs', '/docs'],
];
const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '768', width: 768, height: 1024 },
  { name: '360', width: 360, height: 740 },
];

const report = { base: BASE, startedAt: new Date().toISOString(), pages: [], interactions: {} };
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function settle(page) {
  await page.waitForLoadState('domcontentloaded', { timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 45000 }).catch(() => {});
  await page.waitForSelector('.live-sync', { state: 'detached', timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(600);
}

for (const viewport of VIEWPORTS) {
  for (const [name, route] of ROUTES) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const requestFailures = [];
    const httpErrors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300));
    });
    page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 300)));
    page.on('requestfailed', (request) => requestFailures.push(`${request.method()} ${request.url()} ${request.failure()?.errorText ?? ''}`.slice(0, 300)));
    page.on('response', (response) => {
      if (response.status() >= 400) httpErrors.push(`${response.status()} ${response.request().method()} ${response.url()}`.slice(0, 300));
    });
    let status = 0;
    try {
      const response = await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      status = response?.status() ?? 0;
      await settle(page);
    } catch (error) {
      pageErrors.push(`navigation: ${error.message}`);
    }
    const metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const overflow = doc.scrollWidth - window.innerWidth;
      const offenders = [];
      if (overflow > 1) {
        for (const element of document.querySelectorAll('body *')) {
          const rect = element.getBoundingClientRect();
          if (rect.right > window.innerWidth + 1 && rect.width > 0) {
            const style = getComputedStyle(element);
            if (style.position === 'fixed' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
            offenders.push({
              tag: element.tagName.toLowerCase(),
              cls: String(element.className || '').slice(0, 80),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            });
            if (offenders.length >= 6) break;
          }
        }
      }
      return {
        title: document.title,
        h1: document.querySelector('h1')?.innerText?.slice(0, 160) ?? null,
        syncing: Boolean(document.querySelector('.live-sync')),
        overflow,
        offenders,
        buttons: document.querySelectorAll('button').length,
        links: document.querySelectorAll('a').length,
        inputs: document.querySelectorAll('input, select, textarea').length,
      };
    });
    const slug = `${viewport.name}-${name}`;
    if (viewport.name !== '768') {
      await page.screenshot({ path: `${OUT}/${slug}.png`, fullPage: false }).catch(() => {});
    }
    report.pages.push({
      viewport: viewport.name,
      route,
      status,
      consoleErrors,
      pageErrors,
      requestFailures,
      httpErrors,
      ...metrics,
    });
    console.log(`${viewport.name} ${route} status=${status} overflow=${metrics.overflow} sync=${metrics.syncing} consoleErr=${consoleErrors.length} pageErr=${pageErrors.length} httpErr=${httpErrors.length} controls=${metrics.buttons}/${metrics.links}/${metrics.inputs}`);
    await context.close();
  }
}

// Keyboard navigation and focus visibility on the landing page and dashboard.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(500);
  const stops = [];
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => {
      const active = document.activeElement;
      if (!active) return null;
      const style = getComputedStyle(active);
      const rect = active.getBoundingClientRect();
      return {
        tag: active.tagName.toLowerCase(),
        text: (active.innerText || active.getAttribute('aria-label') || active.getAttribute('placeholder') || '').trim().slice(0, 60),
        href: active.getAttribute('href'),
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
        boxShadow: style.boxShadow !== 'none',
        visible: rect.width > 0 && rect.height > 0,
      };
    }));
  }
  report.interactions.keyboard = stops;
  await context.close();
}

// Reduced motion rendering.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`${BASE}/app`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  const state = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText?.slice(0, 120) ?? null,
    syncing: Boolean(document.querySelector('.live-sync')),
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }));
  report.interactions.reducedMotion = { ...state, errors };
  await context.close();
}

// Checkout rejection with an unknown 16-digit code (no funds move).
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/checkout/reel`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.fill('#payment-code', '0000 0000 0000 0000');
  await page.click('.checkout-continue');
  await page.waitForSelector('[role="alert"]', { timeout: 30000 }).catch(() => {});
  const alert = await page.locator('[role="alert"]').first().innerText().catch(() => null);
  report.interactions.checkoutRejection = { alert };
  await context.close();
}

// Initial RPC failure: abort the snapshot request, verify the honest error gate, then retry.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  let abortSnapshots = true;
  await page.route('**/api/v1/chain/snapshot', (route) => {
    if (abortSnapshots) return route.abort('failed');
    return route.continue();
  });
  await page.goto(`${BASE}/app`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.live-sync', { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => /unreachable|Retry live sync/i.test(document.body.innerText), { timeout: 30000 }).catch(() => {});
  const failureState = await page.evaluate(() => ({
    body: document.querySelector('.live-sync')?.innerText?.slice(0, 260) ?? null,
    retryVisible: Boolean(Array.from(document.querySelectorAll('button')).find((button) => /Retry live sync/i.test(button.innerText))),
  }));
  abortSnapshots = false;
  const retry = page.getByRole('button', { name: /Retry live sync/i });
  if (await retry.count()) await retry.first().click();
  await page.waitForSelector('.live-sync', { state: 'detached', timeout: 45000 }).catch(() => {});
  const recovered = await page.evaluate(() => ({
    syncing: Boolean(document.querySelector('.live-sync')),
    h1: document.querySelector('h1')?.innerText?.slice(0, 120) ?? null,
  }));
  report.interactions.syncRecovery = { failureState, recovered };
  await context.close();
}

// Refresh persistence in live mode: vault value identical before and after reload.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app/vault`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  const before = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 600));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await settle(page);
  const after = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 600));
  report.interactions.refreshPersistence = { sameVisibleText: before === after, before: before.slice(0, 200), after: after.slice(0, 200) };
  await context.close();
}

await browser.close();
report.finishedAt = new Date().toISOString();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log('\nSUMMARY');
console.log(JSON.stringify(report.interactions, null, 2));
