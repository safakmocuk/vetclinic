import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const port = Number(process.env.VETCLINIC_TEST_PORT || 4317);
const origin = 'http://127.0.0.1:' + port;

test('clinic records, scheduling, billing, reports and care plans work offline', { timeout: 45000 }, async () => {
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
      await page.getByRole('heading', { name: 'Randevu takvimi' }).waitFor();
      const schedule = page.locator('.schedule-scroll');
      await schedule.getByText('Dr. Deniz Akın', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Ay', exact: true }).click();
      await page.getByLabel('Aylık randevu takvimi').getByRole('button', { pressed: true }).click();
      await schedule.getByRole('button', { name: /08:30 · Dr. Deniz Akın · randevu ekle/ }).click();
      assert.equal(await page.getByRole('dialog').getByLabel('Saat', { exact: true }).inputValue(), '08:30');
      assert.equal(await page.getByRole('dialog').getByLabel('Hekim', { exact: true }).inputValue(), 'Dr. Deniz Akın');
      await page.getByRole('button', { name: 'Vazgeç', exact: true }).click();
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
      const buildVersion = await page.locator('meta[name="vetklinik-version"]').getAttribute('content');
      assert.match(buildVersion, /^\d+\.\d+\.\d+$/);
      await page.getByText('Sürüm ' + buildVersion, { exact: true }).waitFor();

      await page.evaluate(async () => {
        const cacheName = (await caches.keys()).find(key => key.startsWith('vetklinik-shell:'));
        const cache = await caches.open(cacheName);
        const saved = await cache.match('/index.html');
        const html = (await saved.text()).replace('<title>', '<title>Cached test copy · ');
        await cache.put('/index.html', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      });
      await page.reload();
      assert.doesNotMatch(await page.title(), /Cached test copy/);
      await context.setOffline(true);
      await page.reload();
      assert.match(await page.title(), /Cached test copy/);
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
      await click('Klinik dosya');
      async function openClinical(kind) {
        await click('Dosya kaydı');
        await page.locator('select[name="clinicalKind"]').selectOption(kind);
      }
      await openClinical('exam');
      await page.getByLabel('Başvuru nedeni').fill('Kontrol muayenesi');
      await page.getByLabel('Bulgular').fill('Muayene bulgusu');
      await page.getByLabel('Alerji veya klinik uyarı').fill('Örnek klinik uyarı');
      await click('Kaydet');
      await page.locator('.clinical-alert').getByText('Örnek klinik uyarı', { exact: false }).waitFor();
      await openClinical('weight');
      await page.getByLabel('Kilo (kg)').fill('4.2');
      await click('Kaydet');
      await page.getByText('4,2 kg', { exact: true }).waitFor();
      await openClinical('lab');
      await page.getByLabel('Tetkik adı').fill('Hemogram');
      await click('Kaydet');
      await click('Sonuç ekle');
      await page.getByLabel('Sonuç', { exact: true }).fill('Sonuç kaydı');
      await click('Kaydet');
      await page.getByText('Sonuç kaydı', { exact: true }).waitFor();
      assert.equal(await page.getByText('Hemogram', { exact: true }).count(), 1);
      await openClinical('prescription');
      for (const [label, value] of [['İlaç', 'Örnek ilaç kaydı'], ['Doz', 'Hekim kaydı'], ['Uygulama yolu', 'Hekim kaydı'], ['Sıklık', 'Hekim kaydı'], ['Süre', 'Hekim kaydı']]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
      await click('Kaydet');
      await click('İlaç teslimi');
      await page.getByLabel('Teslim edilen miktar').fill('2');
      await click('Teslimi kaydet ve stoktan düş');
      await page.getByText('Stoktan teslim: 2', { exact: true }).waitFor();
      await openClinical('document');
      await page.locator('input[type="file"]').setInputFiles({ name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
      await click('Kaydet');
      const attachment = page.waitForEvent('download');
      await click('Dosyayı indir');
      assert.equal((await attachment).suggestedFilename(), 'test.pdf');

      await click('Randevular');
      async function addAppointment(reason) {
        await click('Yeni randevu');
        await page.locator('select[name="patient"]').selectOption({ label: 'Bulut · Zeynep Yılmaz' });
        await page.getByLabel('Hekim', { exact: true }).fill('Test hekim');
        await page.getByLabel('Oda', { exact: true }).fill('Oda 1');
        await page.getByLabel('Başvuru nedeni').fill(reason);
        await click('Kaydet');
      }
      await addAppointment('Planlanan kontrol');
      await schedule.getByRole('button', { name: /Planlanan kontrol/ }).waitFor();
      await addAppointment('Çakışan kontrol');
      await page.getByRole('alert').getByText('hekim veya oda dolu', { exact: false }).waitFor();
      await click('Vazgeç');
      await schedule.getByRole('button', { name: /Planlanan kontrol/ }).click();
      await click('Geldi olarak işaretle');
      await click('Muayenede olarak işaretle');
      await click('Tamamlandı olarak işaretle');
      await page.getByRole('dialog').getByText('Tamamlandı', { exact: true }).waitFor();
      await click('Kapat');

      await click('Hizmet ve tahsilat');
      await click('Hizmet ekle');
      await page.getByLabel('Hizmet adı').fill('Kontrol hizmeti');
      await page.getByLabel('Tutar (TL)').fill('250.50');
      await click('Kaydet');
      await click('Yeni teklif');
      await page.locator('select[name="patient"]').selectOption({ label: 'Bulut · Zeynep Yılmaz' });
      await click('Kaydet');
      await click('Bulut');
      await click('Hizmet dökümüne dönüştür');
      await click('Tahsilat ekle');
      await page.getByLabel('Tutar (TL)').fill('150.25');
      await click('Kaydet');
      await page.getByRole('dialog').getByText(/100,25/).waitFor();
      await click('Kapat');
      await click('Klinik raporları');
      await page.getByRole('row').filter({ hasText: 'Test hekim' }).waitFor();
      const report = page.waitForEvent('download');
      await click('CSV indir');
      assert.match((await report).suggestedFilename(), /^klinik-raporu-/);

      await page.reload();
      await click('Klinik dosya');
      await page.getByText('Sonuç kaydı', { exact: true }).waitFor();
      await click('Hizmet ve tahsilat');
      await page.getByRole('row').filter({ hasText: 'Bulut' }).getByText(/100,25/).waitFor();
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
