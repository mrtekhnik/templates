// 1) настройка «Показывать строку поиска»; 2) окно правки подгоняется под экранную клавиатуру, о высоте которой сообщает браузер (VirtualKeyboard API)
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8770/index.html';
(async () => {
  const b = await chromium.launch(); let f = 0, n = 0; const errs = [];
  const ok = (c, m) => { c ? n++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
  // ---- поиск
  let ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  let p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForSelector('#list .card, #list .grp, #list'); await p.waitForTimeout(400);
  ok(await p.$eval('.search', e => e.offsetParent !== null), 'по умолчанию строка поиска видна');
  await p.fill('#q', 'ром'); await p.waitForTimeout(150);
  await p.click('#menu'); await p.click('text=Оформление и размеры');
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
  await p.click('#menu'); await p.click('text=Оформление и размеры');
  await p.locator('details.uigrp:has(> summary:has-text("Новый шаблон и архив")) summary').click();
  await p.locator('label.chk:has-text("Показывать строку поиска") input').check(); await p.waitForTimeout(150);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(await p.$eval('.search', e => e.offsetParent !== null), 'включили обратно — поиск виден');
  await ctx.close();
  // ---- клавиатура
  ctx = await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    const vk = new EventTarget(); vk.overlaysContent = false; vk.boundingRect = { height: 0 };
    Object.defineProperty(navigator, 'virtualKeyboard', { value: vk, configurable: true });
    window.__setKb = h => { vk.boundingRect = { height: h }; vk.dispatchEvent(new Event('geometrychange')); };
  });
  p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(500);
  ok(await p.evaluate(() => navigator.virtualKeyboard.overlaysContent === true), 'приложение берёт управление клавиатурой на себя');
  await p.click('#add'); await p.waitForSelector('.sheet.editor'); await p.waitForTimeout(200);
  const bottom = () => p.$eval('.sheet.editor', e => Math.round(e.getBoundingClientRect().bottom));
  const b0 = await bottom();
  await p.evaluate(() => window.__setKb(320)); await p.waitForTimeout(150);
  const b1 = await bottom();
  ok(b1 <= 780 - 320 + 1 && b1 < b0, 'с клавиатурой 320 px окно правки заканчивается над ней (' + b0 + ' → ' + b1 + ')');
  const btnsBottom = await p.evaluate(() => { const bs = [...document.querySelectorAll('.sheet.editor button')].map(x => x.getBoundingClientRect().bottom); return Math.max(...bs); });
  ok(btnsBottom <= 780 - 320 + 1, 'кнопки окна правки видны над клавиатурой (' + Math.round(btnsBottom) + ')');
  await p.evaluate(() => window.__setKb(0)); await p.waitForTimeout(150);
  ok(Math.abs(await bottom() - b0) <= 1, 'клавиатуру убрали — окно вернулось');
  ok(errs.length === 0, 'ошибок JS нет ' + JSON.stringify(errs));
  console.log(`\nпройдено ${n}, ошибок ${f}`); await b.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
