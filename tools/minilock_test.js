const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(`Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:{requestWindow:async o=>window.open('','mini','width='+o.width+',height='+o.height)}});`);
  const m = await ctx.newPage(); const errs = []; let f = 0; m.on('pageerror', e => errs.push(e.message));
  const ok = (c, t) => { console.log((c ? 'PASS ' : 'FAIL ') + t); if (!c) f++; };
  await m.goto('http://localhost:8770/index.html'); await m.waitForTimeout(400);
  await m.click('#menu'); await m.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click(); await m.evaluate(t => { const d = [...document.querySelectorAll('.sheet details')].find(x => x.querySelector('summary').textContent === t); d.open = true; }, 'Защита входом'); await m.locator('.sheet details', { has: m.locator('summary', { hasText: 'Защита входом' }) }).locator('button', { hasText: 'Настроить…' }).click(); await m.waitForTimeout(300);
  await m.click('text=Задать пароль…'); const pw = m.locator('.sheet input.pwmask');
  await pw.nth(0).fill('abcd'); await pw.nth(1).fill('abcd'); await m.click('.sheet >> text=Сохранить'); await m.waitForTimeout(500);
  await m.locator('.sheet:visible button', { hasText: 'Закрыть' }).last().click(); await m.waitForTimeout(200);
  const [mw] = await Promise.all([m.waitForEvent('popup'), m.click('#miniBtn')]);
  mw.on('pageerror', e => errs.push('mini: ' + e.message));
  await mw.waitForSelector('#list'); await mw.setViewportSize({ width: 380, height: 640 });
  // сворачивание основного окна не блокирует, пока открыто мини-окно
  await m.evaluate(() => { const k = 'my-templates-v1:lock', c = JSON.parse(localStorage.getItem(k)); c.auto = 0; localStorage.setItem(k, JSON.stringify(c)); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await mw.waitForTimeout(200);
  ok(!(await mw.evaluate(() => document.documentElement.classList.contains('locked'))), 'основное окно свернуто, мини-окно в работе — не блокируется');
  await m.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
  // блокировка из меню в мини-окне
  await mw.click('#menu'); await mw.locator('.sheet .mi', { hasText: /^Заблокировать/ }).click(); await mw.waitForTimeout(200);
  ok(await mw.evaluate(() => document.documentElement.classList.contains('locked')), 'блокировка действует в мини-окне');
  ok(await mw.$eval('#lockscreen input.pwmask', n => n.offsetParent !== null), 'экран пароля показан в мини-окне');
  ok(await mw.$eval('#list', n => getComputedStyle(n).display) === 'none' || await mw.$eval('main', n => getComputedStyle(n).display) === 'none', 'заготовки скрыты');
  await mw.fill('#lockscreen input.pwmask', 'abcd'); await mw.press('#lockscreen input.pwmask', 'Enter'); await mw.waitForTimeout(600);
  ok(!(await mw.evaluate(() => document.documentElement.classList.contains('locked'))), 'пароль в мини-окне снимает блокировку');
  // блокировка во время мини-окна, закрытие — основное окно остаётся заблокированным
  await mw.click('#menu'); await mw.locator('.sheet .mi', { hasText: /^Заблокировать/ }).click(); await mw.waitForTimeout(200);
  await mw.close(); await m.waitForTimeout(400);
  ok(await m.evaluate(() => document.documentElement.classList.contains('locked')), 'закрыли мини-окно при блокировке — основное окно заблокировано');
  ok(await m.$eval('#lockscreen input.pwmask', n => n.offsetParent !== null), 'экран пароля показан в основном окне');
  await m.fill('#lockscreen input.pwmask', 'abcd'); await m.press('#lockscreen input.pwmask', 'Enter'); await m.waitForTimeout(600);
  ok(!(await m.evaluate(() => document.documentElement.classList.contains('locked'))) && await m.$$eval('#list .card', n => n.length) >= 1, 'пароль в основном окне — всё на месте');
  ok(errs.length === 0, 'ошибок JS нет ' + JSON.stringify(errs));
  console.log(f ? 'FAILS' : 'ALL OK'); await b.close();
})();
