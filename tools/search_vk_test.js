// 1) настройка «Показывать строку поиска»; 2) окно правки во фрейме лаунчера подгоняется под экранную клавиатуру (её видит только верхнее окно)
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8770/index.html';
const HOST = process.argv[3] || 'http://localhost:8770/_host_test.html';
(async () => {
  const b = await chromium.launch(); let f = 0, n = 0; const errs = [];
  const ok = (c, m) => { c ? n++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
  // ---- поиск
  let ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  let p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForSelector('#list .card, #list .grp, #list'); await p.waitForTimeout(400);
  ok(await p.$eval('.search', e => e.offsetParent !== null), 'по умолчанию строка поиска видна');
  await p.fill('#q', 'ром'); await p.waitForTimeout(150);
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click();
  await p.locator('details.uigrp:has(> summary:has-text("Новый шаблон и архив")) summary').click();
  const cb = p.locator('label.chk:has-text("Показывать строку поиска") input');
  ok(await cb.isChecked(), 'галочка включена по умолчанию');
  await cb.uncheck(); await p.waitForTimeout(150);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(await p.$eval('.search', e => e.offsetParent === null), 'строка поиска скрыта');
  ok(await p.$eval('#q', e => e.value) === '', 'текст поиска сброшен, список не отфильтрован');
  ok((await p.$eval('#list', e => e.innerText.length)) > 40, 'список на месте');
  await p.keyboard.press('/'); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.activeElement.id !== 'q'), '«/» не фокусирует скрытый поиск');
  await p.reload(); await p.waitForTimeout(500);
  ok(await p.$eval('.search', e => e.offsetParent === null), 'после перезагрузки поиск по-прежнему скрыт');
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click();
  await p.locator('details.uigrp:has(> summary:has-text("Новый шаблон и архив")) summary').click();
  await p.locator('label.chk:has-text("Показывать строку поиска") input').check(); await p.waitForTimeout(150);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(await p.$eval('.search', e => e.offsetParent !== null), 'включили обратно — поиск виден');
  await ctx.close();
  // ---- клавиатура: приложение открыто во фрейме лаунчера, клавиатуру «видит» только верхнее окно
  ctx = await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    if (window.top !== window) return;
    let kb = 0; const et = new EventTarget(), vv = { get width() { return innerWidth; }, get height() { return innerHeight - kb; }, offsetTop: 0, scale: 1, addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a) };
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    window.__setKb = h => { kb = h; et.dispatchEvent(new Event('resize')); };
  });
  p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(HOST); await p.waitForTimeout(700);
  const fr = p.frames().find(x => x !== p.mainFrame());
  await fr.click('#add'); await fr.waitForSelector('.sheet.editor'); await fr.waitForTimeout(200);
  const bottom = () => fr.$eval('.sheet.editor', e => Math.round(e.getBoundingClientRect().bottom));
  const b0 = await bottom();
  await p.evaluate(() => window.__setKb(320)); await p.waitForTimeout(150);
  const b1 = await bottom();
  ok(b1 <= 780 - 320 + 1 && b1 < b0, 'во фрейме с клавиатурой 320 px окно правки заканчивается над ней (' + b0 + ' → ' + b1 + ')');
  const btnsBottom = await fr.evaluate(() => Math.max(...[...document.querySelectorAll('.sheet.editor button')].map(x => x.getBoundingClientRect().bottom)));
  ok(btnsBottom <= 780 - 320 + 1, 'кнопки окна правки видны над клавиатурой (' + Math.round(btnsBottom) + ')');
  await p.evaluate(() => window.__setKb(0)); await p.waitForTimeout(150);
  ok(Math.abs(await bottom() - b0) <= 1, 'клавиатуру убрали — окно вернулось');
  ok(errs.length === 0, 'ошибок JS нет ' + JSON.stringify(errs));
  console.log(`\nпройдено ${n}, ошибок ${f}`); await b.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
