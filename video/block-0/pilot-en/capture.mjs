import puppeteer from 'puppeteer-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [endpoint, site, output] = process.argv.slice(2);
if (!endpoint?.startsWith('ws://127.0.0.1:') || new URL(site).hostname !== '127.0.0.1' || !output) {
  throw new Error('Use the standalone agent-browser profile, a local course preview and a capture directory');
}
await mkdir(output, { recursive: true });
const browser = await puppeteer.connect({ browserWSEndpoint: endpoint });
const page = await browser.newPage();
try {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.goto(new URL('/en/examples/credit-calculator.html', site).href, { waitUntil: 'networkidle0' });
  await page.addStyleTag({ content: `
    body * { visibility: hidden; }
    .calculator-layout, .calculator-layout * { visibility: visible; }
    body { background: #fbfaf5 !important; }
    .calculator-layout {
      position: fixed; top: 295px; left: 80px; width: 1760px;
      display: grid; grid-template-columns: 1fr 1fr; align-items: start; gap: 30px;
      z-index: 200; padding: 0; margin: 0;
    }
    .calculator-layout .proof { display: none; }
    .calculator-layout .result { grid-column: 2; grid-row: 1; }
    #calculator { grid-column: 1; grid-row: 1; }
    *, *::before, *::after { transition: none !important; animation: none !important; }
  ` });
  await page.evaluate(() => document.fonts.ready);
  const snap = (name) => page.screenshot({ path: join(output, name + '.png') });
  await snap('initial');
  await page.click('#calculator button[type=submit]');
  const payment = await page.$eval('#payment', (element) => element.textContent);
  if (!payment.replace(/\D/g, '').startsWith('41738')) throw new Error(`Unexpected payment: ${payment}`);
  await snap('calculated');
  await page.$eval('#months', (input) => {
    input.value = '1.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await snap('invalid-term');
  await page.click('#calculator button[type=submit]');
  const retained = await page.$eval('#payment', (element) => element.textContent);
  const error = await page.$eval('#form-error', (element) => element.textContent);
  if (retained !== payment || !error.trim()) throw new Error('The calculator did not retain the payment on invalid input');
  await page.evaluate(() => document.activeElement?.blur());
  await snap('error');
  const rects = await page.evaluate(() => Object.fromEntries(
    Object.entries({ form: '#calculator', result: '.result', button: '#calculator button[type=submit]',
      term: '#months', payment: '#payment', error: '#form-error' }).map(([key, selector]) => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return [key, { x, y, w: width, h: height }];
    }),
  ));
  await writeFile(join(output, 'geometry.json'), JSON.stringify({ rects, payment, error }, null, 2) + '\n');
} finally {
  await page.close();
  browser.disconnect();
}
