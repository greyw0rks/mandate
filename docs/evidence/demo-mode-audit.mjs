// Run with a demo-mode server: MANDATE_CHAIN_MODE=demo npx next start -p 3100, then:
// PLAYWRIGHT_PATH=/path/to/playwright/index.mjs node docs/evidence/demo-mode-audit.mjs
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || "playwright");
const B = process.env.BASE || "http://127.0.0.1:3100";
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

const status = await (await fetch(`${B}/api/v1/chain/status`)).json();
console.log(`${status.mode === 'demo' ? 'PASS' : 'FAIL'}  chain status reports demo mode — ${status.mode}`);

await page.goto(`${B}/checkout/reel`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(800);
const demoHeading = await page.evaluate(() => document.body.innerText.slice(0, 120));
console.log(`${/Demo|demo/i.test(demoHeading) ? 'PASS' : 'FAIL'}  checkout labels demo mode`);
await page.fill('#payment-code', '8392 7192 4821 9302');
await page.click('.checkout-continue');
await page.waitForSelector('.checkout-charge-box', { timeout: 15000 });
console.log('PASS  seeded ReelRank code resolves to an active mandate');

// Submit a legitimate 15.00 charge.
await page.locator('.checkout-charge-box button').click();
await page.waitForSelector('.charge-result, [role="status"]', { timeout: 15000 });
await page.waitForTimeout(700);
let text = await page.evaluate(() => document.body.innerText);
console.log(`${/approved|confirmed|success/i.test(text) ? 'PASS' : 'FAIL'}  legitimate 15.00 charge succeeds in fallback ledger`);

// Attempt 40.00 above the 15.00 limit.
const before = await page.evaluate(() => JSON.parse(localStorage.getItem('mandate-ledger-v1') || 'null'));
const attempt = page.locator('.checkout-test--danger');
if (await attempt.count()) {
  await attempt.first().click();
  await page.waitForTimeout(1200);
  text = await page.evaluate(() => document.body.innerText);
  const declined = /limit exceeded|declined|exceeds/i.test(text);
  console.log(`${declined ? 'PASS' : 'FAIL'}  40.00 attempt is declined with a visible reason`);
} else {
  console.log('FAIL  over-limit attempt control not found');
}

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(600);
const afterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('mandate-ledger-v1') || 'null'));
const chargesBefore = before?.charges?.length ?? 0;
const chargesAfter = afterReload?.charges?.length ?? 0;
const declinedStored = (afterReload?.charges ?? []).some((c) => c.status === 'declined' && c.amount === 40);
console.log(`${(chargesAfter > chargesBefore || chargesAfter > 0) && declinedStored ? 'PASS' : 'FAIL'}  fallback ledger persists after reload — charges ${chargesBefore} -> ${chargesAfter}, declined 40 stored=${declinedStored}`);
console.log(`${errors.length === 0 ? 'PASS' : 'FAIL'}  no console/page errors in demo mode — ${errors.length}`);
if (errors.length) console.log(errors);
await browser.close();
