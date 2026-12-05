import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const port = Number(process.env.VETCLINIC_TEST_PORT || 4317);
const origin = 'http://127.0.0.1:' + port;

test('owner cards, care calendar and reminders persist offline', { timeout: 45000 }, async () => {
  const server = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let diagnostics = '';
  server.stderr.on('data', chunk => { diagnostics += chunk.toString(); });
  try {
    for (let attempt = 0; ; attempt++) {
      if (server.exitCode !== null) throw new Error('Preview server stopped before readiness. ' + diagnostics);
      const response = await fetch(origin, { signal: AbortSignal.timeout(500) }).catch(() => null);
      if (response?.ok && (await response.text()).includes('VetKlinik')) break;
      if (attempt === 50) throw new Error('Preview server did not start.');
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE,
    });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin);
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
      await context.setOffline(true);
      const click = name => page.getByRole('button', { name, exact: true }).click();
      const owners = async () => {
        await click('Hasta sahipleri');
        const owner = page.locator('details').filter({ hasText: 'Zeynep Yılmaz' });
        await owner.locator('summary').click();
        return owner;
      };
      const owner = await owners();
      await owner.getByRole('button', { name: /^Luna/ }).waitFor();
      await owner.getByRole('button', { name: /^Badem/ }).waitFor();
      await click('Bu sahibe hayvan ekle');
      await page.getByLabel('Hasta adı', { exact: true }).fill('Bulut');
      await page.locator('select[name="species"]').selectOption('Kedi');
      await page.getByLabel('Doğum tarihi', { exact: true }).fill('2024-01-01');
      await page.getByLabel('Hayvanın özellikleri').fill('Beyaz patili');
      await click('Kaydet');
      await owner.getByText('3 hayvan', { exact: true }).waitFor();
      await owner.getByRole('button', { name: /^Bulut/ }).click();
      await page.getByRole('dialog').getByText('Beyaz patili', { exact: true }).waitFor();
      await click('Klinik kayıt');
      await page.locator('select[name="kind"]').selectOption('İç parazit');
      await page.getByLabel('Not', { exact: true }).fill('Uygulama kaydedildi');
      await click('Kaydet');
      await page.getByRole('dialog').getByText('Uygulama kaydedildi', { exact: true }).waitFor();
      await click('Kapat');
      await click('Bakım takvimi');
      await page.locator('button[aria-current="date"]').click();
      await page.getByText('Bulut · İç parazit · Uygulama kaydedildi').waitFor();

      const date = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date(Date.now() + 86400000)));
      async function plan(kind, label, channels) {
        await click('Uygulama planla');
        await page.locator('select[name="patient"]').selectOption({ label: 'Bulut · Zeynep Yılmaz' });
        await page.locator('select[name="careKind"]').selectOption(kind);
        await page.getByLabel('Uygulama adı').fill(label);
        await page.getByLabel('Uygulama tarihi', { exact: true }).fill(date);
        if (channels) {
          await page.getByLabel('Sahibin onayıyla e-posta').check();
          await page.getByLabel('Sahip e-postası').fill('owner@example.com');
          await page.getByLabel('Mobil bildirim', { exact: true }).check();
          await page.getByLabel('Hatırlatma tarihi', { exact: true }).fill(date);
        }
        await click('Kaydet');
        await page.getByText(kind + ' · ' + label, { exact: true }).waitFor();
      }
      await plan('İç parazit', 'İç parazit kontrolü', true);
      await plan('Dış parazit', 'Dış parazit kontrolü', false);
      await page.reload();
      await click('Bakım takvimi');
      await page.getByRole('row').filter({ hasText: 'İç parazit kontrolü' }).getByText('E-posta + Mobil').waitFor();
      await page.getByText('Dış parazit · Dış parazit kontrolü').waitFor();
      const reopened = await owners();
      await reopened.getByRole('button', { name: /^Bulut/ }).waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + '/sahip');
      await page.getByRole('button', { name: /^Badem/ }).click();
      await page.getByRole('heading', { name: 'Badem' }).waitFor();
      assert.equal(await page.getByText('Bulut', { exact: true }).count(), 0);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const exit = once(server, 'exit');
      server.kill();
      await exit;
    }
  }
});
