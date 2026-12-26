// Справка: файл help.part открывается из меню и описывает все пункты меню и все подписи настроек оформления.
// Запуск: node help_test.js <адрес приложения>
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8770/index.html';
(async () => {
  const b = await chromium.launch(); let fails = 0, okn = 0; const errs = [];
  const ok = (c, m) => { if (c) okn++; else { fails++; } console.log((c ? 'PASS ' : 'FAIL ') + m); };
  const norm = s => s.replace(/[  ]/g, ' ').replace(/[▸▾▴⟳🔒⚠↕]/g, '').replace(/\(\d+\)/g, '').replace(/\s*[—-]\s*включена/i, '').replace(/…/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(500);
  await p.click('#menu'); await p.locator('.sheet:visible').first().waitFor();
  await p.locator('.sheet .mi', { hasText: /^Справка/ }).click(); await p.waitForSelector('.help details');
  const sections = await p.$$eval('.help details', n => n.length);
  ok(sections >= 15, 'справка открылась, разделов: ' + sections);
  ok(await p.$eval('#h-new', n => n.open), 'раздел «Что нового» раскрыт');
  const help = norm(await p.$eval('.help', n => n.textContent));
  await p.evaluate(() => document.querySelectorAll('.help details').forEach(d => d.open = false));
  await p.click('.help summary >> nth=1'); ok(await p.$eval('.help details:nth-of-type(2)', n => n.open), 'раздел раскрывается по нажатию');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok((await p.$$eval('.sheet h2', n => n.map(x => x.textContent).join('|'))).includes('Меню'), 'Esc из справки — назад в меню');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok(await p.$$eval('.sheet', n => n.length) === 0, 'второй Esc закрывает меню');
  // пункты главного меню и вложенного «Данные»
  const grab = () => p.$$eval('.sheet .btns > button', ns => ns.map(n => (n.querySelector('span') || n).textContent));
  await p.click('#menu'); await p.locator('.sheet:visible').first().waitFor();
  let items = await grab();
  await p.locator('.sheet .mi', { hasText: /^Данные/ }).click(); await p.waitForTimeout(200);
  items = items.concat(await grab()).map(norm).filter(t => t && !['закрыть', 'назад'].includes(t));
  const miss = items.filter(t => !help.includes(t));
  ok(items.length >= 12, 'пунктов меню найдено: ' + items.length);
  ok(miss.length === 0, 'все пункты меню описаны в справке' + (miss.length ? ' — нет: ' + JSON.stringify(miss) : ''));
  ok(!items.some(t => t.includes('ещё') || t.includes('github')), 'в меню нет блоков «Ещё…» и «GitHub»');
  for (let i = 0; i < 4 && await p.locator('.sheet').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(120); }
  // настройки оформления
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Настройки/ }).click(); await p.locator('.sheet:visible').first().waitFor();
  await p.evaluate(() => document.querySelectorAll('.sheet details').forEach(d => d.open = true));
  const labels = (await p.$$eval('.sheet .uilbl, .sheet .uitop > span:first-child, .sheet .chk > span, .sheet summary', ns => ns.map(n => n.textContent))).map(t => norm(t.split(' (')[0])).filter(t => t.length > 2);
  const missL = [...new Set(labels)].filter(t => !help.includes(t));
  ok(labels.length >= 15, 'подписей настроек найдено: ' + labels.length);
  ok(missL.length === 0, 'все подписи настроек описаны в справке' + (missL.length ? ' — нет: ' + JSON.stringify(missL) : ''));
  for (let i = 0; i < 4 && await p.locator('.sheet').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(120); }
  // без сети справка берётся из кэша (проверяется отдельно heal/offline тестом); здесь — файл доступен
  const r = await p.evaluate(async () => (await fetch('help.part')).status);
  ok(r === 200, 'help.part доступен');
  ok(errs.length === 0, 'ошибок JS нет ' + JSON.stringify(errs));
  console.log(`\nсправка: пройдено ${okn}, ошибок ${fails}`); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
