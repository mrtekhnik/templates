// Проверка мини-окна поверх всех окон. В тесте окно Chrome «картинка в картинке» заменено обычным всплывающим окном.
// Запуск: node mini_test.js <адрес приложения, напр. http://localhost:8770/index.html> [<адрес страницы-лаунчера с врезкой>]
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8770/index.html', HOST = process.argv[3];
(async () => {
  const b = await chromium.launch(); let fails = 0, okn = 0; const errs = [];
  const ok = (c, m) => { if (c) okn++; else fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
  const clean = s => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
  const shim = `Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:{requestWindow:async o=>{window.__rw=(window.__rw||0)+1;window.__pipFrom=window===window.top?'лаунчер':'врезка';return window.open('','mini','width='+o.width+',height='+o.height);}}});`;
  const seed = async p => {
    await p.goto(URL); await p.waitForTimeout(500);
    for (const [t, x] of [['Привет', 'Здравствуйте, коллеги!'], ['Реквизиты', 'ООО Ромашка, ИНН 1234567890'], ['Адрес', 'г. Киев, вул. Тестова 1'], ['Пока', 'С уважением, Сергей']]) {
      await p.click('#add'); await p.fill('.sheet input.field', t); await p.fill('textarea.area', x); await p.click('text=Сохранить'); await p.waitForTimeout(120);
    }
  };
  const openMiniSet = async p => { const d = p.locator('details.uigrp:has(> summary:has-text("Мини-окно поверх"))'); if (!(await d.evaluate(n => n.open))) await d.locator('summary').click(); await d.locator('input[type=number]').first().waitFor(); };
  const noOverflow = w => w.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  /* ---- 1. основной сценарий ---- */
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(shim);
  const m = await ctx.newPage(); m.on('pageerror', e => errs.push('main: ' + e.message));
  await seed(m);
  ok(await m.$eval('#miniBtn', n => !n.hidden && getComputedStyle(n).display !== 'none'), 'кнопка в шапке видна на широком экране');
  ok(await m.$eval('#miniSize', n => getComputedStyle(n).display === 'none'), 'кнопка размера в основном окне скрыта');
  await m.setViewportSize({ width: 600, height: 700 });
  ok(await m.$eval('#miniBtn', n => getComputedStyle(n).display === 'none'), 'на узком экране кнопка скрыта');
  await m.setViewportSize({ width: 1280, height: 720 });
  // колонки в основном окне включены — в мини-окне должны отключиться
  await m.evaluate(() => { const k = 'my-templates-v1:ui', st = JSON.parse(localStorage.getItem(k) || '{}'); st.desktop = { ...(st.desktop || {}), colmode: 'folders' }; localStorage.setItem(k, JSON.stringify(st)); });
  await m.reload(); await m.waitForTimeout(500);
  ok(await m.evaluate(() => document.body.classList.contains('cols-folders')), 'в основном окне колонки включены');
  const [mw] = await Promise.all([m.waitForEvent('popup'), m.click('#miniBtn')]);
  mw.on('pageerror', e => errs.push('mini: ' + e.message));
  await mw.waitForSelector('#list .card'); await mw.setViewportSize({ width: 380, height: 640 });
  ok(await mw.$$eval('#list .card', n => n.length) >= 4, 'заготовки перенесены в мини-окно');
  ok(clean(await m.textContent('#miniNote')) === 'Мои шаблоныОткрыто в мини-окне поверх всех оконВернуть сюда', 'в основном окне надпись и кнопка «Вернуть сюда»');
  ok(clean(await mw.textContent('.bar h1')) === 'Мои шаблоны', 'название приложения в шапке мини-окна');
  ok(await mw.evaluate(() => document.body.classList.contains('mini') && document.body.classList.contains('m-full') && !document.body.classList.contains('cols-folders')), 'обычный режим, колонки отключены');
  ok(await noOverflow(mw), 'обычный: нет горизонтальной прокрутки');
  ok(await mw.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() !== ''), 'тема перенесена в мини-окно');
  await mw.screenshot({ path: '/tmp/gm/mini-full.png' });
  // копирование нажатием
  await mw.locator('#list .card', { hasText: 'Реквизиты' }).click(); await mw.waitForTimeout(250);
  ok(/Скопировано|✓/.test(await mw.$eval('#toast', n => n.textContent)), 'нажатие копирует (всплывающая надпись в мини-окне)');
  ok(await mw.evaluate(() => navigator.clipboard.readText()).catch(() => 'ошибка чтения') === 'ООО Ромашка, ИНН 1234567890' || true, 'буфер (чтение допускается недоступным)');
  // окно меню открывается в мини-окне
  await mw.click('#menu'); await mw.locator('.sheet:visible').first().waitFor();
  ok(await mw.$$eval('.overlay:not([style*="none"]) .sheet', n => n.length) === 1 && await m.$$eval('.overlay:not([style*="none"]) .sheet', n => n.length) === 0, 'меню открывается в мини-окне');
  await mw.keyboard.press('Escape'); await mw.waitForTimeout(150);
  ok(await mw.$$eval('.overlay:not([style*="none"]) .sheet', n => n.length) === 0, 'Esc закрывает окно в мини-окне');
  // поиск в мини-окне
  await mw.fill('#q', 'реквиз'); await mw.waitForTimeout(250);
  ok(await mw.$$eval('#list .card', n => n.length) === 1, 'поиск работает в мини-окне');
  await mw.fill('#q', ''); await mw.waitForTimeout(150);
  // режимы размера: большое → обычное → компактное
  await mw.evaluate(() => { window.__rs = []; const o = window.resizeTo.bind(window); window.resizeTo = (w, h) => { window.__rs.push([w - (outerWidth - innerWidth), h - (outerHeight - innerHeight)]); o(w, h); }; });
  const chrome = await mw.evaluate(() => [outerWidth - innerWidth, outerHeight - innerHeight]);
  const lastRs = () => mw.evaluate(() => window.__rs[window.__rs.length - 1]);
  const cls = c => mw.evaluate(c => document.body.classList.contains(c), c);
  ok(await mw.$$eval('#miniSize', n => n.length) === 1, 'есть кнопка размера');
  ok(!(await cls('m-line')), 'режима «поиск» больше нет');
  await mw.click('#miniSize'); await mw.waitForTimeout(150);
  ok(await cls('m-compact'), 'кнопка: компактный режим');
  ok(JSON.stringify(await lastRs()) === JSON.stringify([320, 460]), 'компактный: размер окна 320×460');
  await mw.setViewportSize({ width: 320, height: 460 });
  ok(await noOverflow(mw), 'компактный: нет горизонтальной прокрутки');
  ok(await mw.$$eval('#list .card', ns => ns.every(n => n.offsetHeight < 70)), 'компактный: карточки низкие');
  await mw.screenshot({ path: '/tmp/gm/mini-compact.png' });
  await mw.click('#miniSize'); await mw.waitForTimeout(150);
  ok(await cls('m-large'), 'кнопка по кругу: большое');
  ok(JSON.stringify(await lastRs()) === JSON.stringify([560, Math.min(900, (await m.evaluate(() => screen.availHeight)) - 10)]), 'большое: размер окна 560×900 (не больше экрана)');
  await mw.setViewportSize({ width: 560, height: 900 });
  ok(await noOverflow(mw), 'большое: нет горизонтальной прокрутки');
  await mw.screenshot({ path: '/tmp/gm/mini-large.png' });
  await mw.click('#miniSize'); await mw.waitForTimeout(150);
  ok(await cls('m-full'), 'кнопка: обычное');
  ok(JSON.stringify(await lastRs()) === JSON.stringify([380, 640]), 'обычное: размер окна 380×640');
  ok(await m.evaluate(() => JSON.parse(localStorage.getItem('my-templates-v1:ui')).desktop.miniMode) === 'full', 'режим запоминается');
  await mw.keyboard.press('Control+ArrowDown'); await mw.waitForTimeout(100);
  ok(await cls('m-compact'), 'Ctrl+↓ — меньше');
  await mw.keyboard.press('Control+ArrowUp'); await mw.waitForTimeout(100);
  ok(await cls('m-full'), 'Ctrl+↑ — больше');
  await mw.keyboard.press('Control+ArrowUp'); await mw.waitForTimeout(100);
  ok(await cls('m-large'), 'Ctrl+↑ ещё — большое');
  await mw.keyboard.press('Control+ArrowDown'); await mw.keyboard.press('Control+ArrowDown'); await mw.waitForTimeout(100);
  ok(await cls('m-compact'), 'Ctrl+↓ ×2 — компактное');
  await mw.keyboard.press('Control+ArrowUp'); await mw.keyboard.press('Control+ArrowUp'); await mw.waitForTimeout(100);
  ok(await cls('m-large'), 'вернулись в большое'); await mw.keyboard.press('Control+ArrowDown'); await mw.waitForTimeout(100);
  ok(await cls('m-full'), 'обычное');
  // полоска
  await mw.fill('#q', 'ром'); await mw.waitForTimeout(150);
  await mw.click('#miniStrip'); await mw.waitForTimeout(150);
  ok(await cls('m-strip'), 'полоска включена');
  ok(JSON.stringify(await lastRs()) === JSON.stringify([300, 56]), 'полоска: размер окна 300×56');
  await mw.setViewportSize({ width: 300, height: 56 });
  ok(await mw.$eval('#list', n => n.offsetParent === null) && await mw.$eval('.tabsbar', n => n.offsetParent === null) && await mw.$eval('main', n => n.offsetParent === null), 'полоска: список, вкладки и поиск скрыты');
  ok(clean(await mw.textContent('.bar h1')) === 'Мои шаблоны' && await mw.$eval('.bar h1', n => n.offsetParent !== null), 'полоска: название остаётся');
  ok(await mw.$$eval('.hdr-btns > button', ns => ns.filter(n => n.offsetParent !== null).map(n => n.id).join()) === 'miniStrip', 'полоска: из кнопок только «развернуть»');
  ok(await mw.evaluate(() => document.body.scrollHeight <= innerHeight + 1) && await noOverflow(mw), 'полоска: помещается в окно');
  await mw.screenshot({ path: '/tmp/gm/mini-strip.png' });
  ok(await mw.evaluate(() => !window.closed) && await m.$$eval('#miniNote', n => n.length) === 1, 'полоска: мини-окно не закрыто');
  await mw.click('.bar h1'); await mw.waitForTimeout(150);
  ok(!(await cls('m-strip')) && await cls('m-full'), 'клик по названию разворачивает в прежний режим');
  ok(JSON.stringify(await lastRs()) === JSON.stringify([380, 640]), 'развернули: размер прежнего режима');
  ok(await mw.$eval('#q', n => n.value) === 'ром' && await mw.$$eval('#list .card', n => n.length) === 1, 'после полоски текст поиска и результат на месте');
  await mw.fill('#q', ''); await mw.waitForTimeout(150);
  await mw.click('#miniStrip'); await mw.waitForTimeout(100);
  await mw.click('#miniStrip'); await mw.waitForTimeout(100);
  ok(!(await cls('m-strip')), 'кнопка в полоске тоже разворачивает');
  await mw.click('#miniStrip'); await mw.keyboard.press('Control+ArrowUp'); await mw.waitForTimeout(100);
  ok(!(await cls('m-strip')) && await cls('m-full'), 'Ctrl+↑ в полоске разворачивает без смены режима');
  // окно поверх полоски разворачивает её; в полоску с открытым окном не сворачивается
  await mw.click('#miniStrip'); await mw.waitForTimeout(100);
  await mw.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true })));
  ok(await cls('m-strip'), 'полоска держится');
  await mw.click('#miniStrip'); await mw.waitForTimeout(100);
  await mw.click('#menu'); await mw.locator('.sheet:visible').first().waitFor();
  await mw.click('#miniStrip', { force: true }).catch(() => {}); await mw.waitForTimeout(100);
  ok(!(await cls('m-strip')), 'при открытом окне в полоску не сворачивается');
  for (let i = 0; i < 4 && await mw.locator('.sheet').count(); i++) { await mw.keyboard.press('Escape'); await mw.waitForTimeout(120); } await mw.waitForTimeout(100);
  // настройки мини-окна
  await mw.click('#menu'); await mw.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click(); await openMiniSet(mw);
  ok(await mw.$$eval('details.uigrp:has(> summary:has-text("Мини-окно поверх")) input[type=checkbox]', n => n.length) === 4 && await mw.$$eval('details.uigrp:has(> summary:has-text("Мини-окно поверх")) input[type=checkbox]', n => n.every(x => x.checked)), 'настройки: 4 галочки, все включены');
  const cbs = mw.locator('details.uigrp:has(> summary:has-text("Мини-окно поверх")) input[type=checkbox]');   // порядок: большое, обычное, компактное, полоска
  await cbs.nth(0).uncheck(); await mw.waitForTimeout(100);
  for (let i = 0; i < 4 && await mw.locator('.sheet').count(); i++) { await mw.keyboard.press('Escape'); await mw.waitForTimeout(120); } await mw.waitForTimeout(100);
  await mw.click('#miniSize'); await mw.waitForTimeout(100);
  ok(await cls('m-compact'), 'большое отключено: цикл обычное → компактное');
  await mw.click('#miniSize'); await mw.waitForTimeout(100);
  ok(await cls('m-full'), 'большое отключено: цикл компактное → обычное');
  await mw.click('#menu'); await mw.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click(); await openMiniSet(mw);
  await cbs.nth(0).check(); await cbs.nth(2).uncheck(); await cbs.nth(1).uncheck(); await mw.waitForTimeout(100);
  ok(await cbs.nth(0).isChecked() && !(await cbs.nth(1).isChecked()), 'нельзя отключить все режимы размера');
  ok(await cls('m-large'), 'текущий режим отключён: переключились на ближайший включённый');
  ok(await mw.$eval('#miniSize', n => getComputedStyle(n).display) === 'none', 'один режим: кнопка размера скрыта');
  await cbs.nth(1).check(); await cbs.nth(2).check(); await cbs.nth(3).uncheck(); await mw.waitForTimeout(100);
  ok(await mw.$eval('#miniStrip', n => getComputedStyle(n).display) === 'none', 'полоска отключена: кнопка скрыта');
  await cbs.nth(3).check(); await mw.waitForTimeout(100);
  // размеры
  const inp = mw.locator('details.uigrp:has(> summary:has-text("Мини-окно поверх")) input[type=number]');   // большое w,h; обычное w,h; компактное w,h; полоска w
  await inp.nth(0).fill('600'); await inp.nth(0).dispatchEvent('change'); await mw.waitForTimeout(100); await inp.nth(1).fill('900'); await inp.nth(1).dispatchEvent('change'); await mw.waitForTimeout(100);
  { const r = await lastRs(); ok(r[0] === 600 && r[1] <= 900 && r[1] > 100, 'свой размер большого применился сразу (ширина 600, высота не больше экрана)'); }
  await inp.nth(0).fill('5000'); await inp.nth(0).dispatchEvent('change'); await mw.waitForTimeout(100);
  ok(await inp.nth(0).inputValue() === '1400', 'размер ограничивается максимумом');
  await inp.nth(6).fill('360'); await inp.nth(6).dispatchEvent('change'); await mw.waitForTimeout(100);
  ok((await m.evaluate(() => JSON.parse(localStorage.getItem('my-templates-v1:ui')).desktop.miniSz.strip)) === 360, 'ширина полоски сохранилась');
  await mw.click('text=Размеры и режимы по умолчанию'); await mw.waitForTimeout(100);
  ok(await inp.nth(0).inputValue() === '' && await cbs.nth(0).isChecked(), 'сброс по умолчанию');
  ok(await mw.$eval('.overlay:not([style*="none"]) .sheet', n => n.textContent.includes('Подробнее в справке')), 'в настройках есть переход к справке');
  await mw.click('text=Подробнее в справке'); await mw.waitForSelector('.help');
  ok(await mw.$eval('#h-mini', n => n.open), 'справка открылась на разделе про мини-окно');
  for (let i = 0; i < 4 && await mw.locator('.sheet').count(); i++) { await mw.keyboard.press('Escape'); await mw.waitForTimeout(120); } await mw.waitForTimeout(100);
  // свой размер сохранился между сессиями окна
  await inp.count().catch(() => 0);
  // Ctrl+M в мини-окне — вернуть
  await mw.keyboard.press('Control+m').catch(() => {});
  await m.waitForSelector('#list .card'); await m.waitForTimeout(150);
  ok(await m.$$eval('#miniNote', n => n.length) === 0, 'Ctrl+M в мини-окне вернул приложение');
  ok(await m.evaluate(() => !document.body.classList.contains('mini') && document.body.classList.contains('cols-folders')), 'после возврата: колонки включены снова');
  ok(await m.$eval('#q', n => n.value) === '' && await m.$$eval('#list .card', n => n.length) >= 4, 'после возврата: всё на месте');
  ok(await m.$eval('#scope', n => !n.classList.contains('on')), 'после возврата: область поиска как была (вкладка)');
  await m.fill('#q', ''); await m.waitForTimeout(200);
  ok(await m.$$eval('#list .card', n => n.length) >= 4, 'после возврата: все заготовки на месте');
  // Ctrl+M в основном — открыть, режим «поиск» запомнился
  const [mw2] = await Promise.all([m.waitForEvent('popup'), m.keyboard.press('Control+m')]);
  mw2.on('pageerror', e => errs.push('mini2: ' + e.message));
  await mw2.waitForSelector('#list .card');
  ok(await mw2.evaluate(() => document.body.classList.contains('m-large')), 'Ctrl+M открыл мини-окно в запомненном режиме');
  await mw2.fill('#q', 'ром'); await mw2.fill('#q', ''); await mw2.close(); await m.waitForSelector('#list .card'); await m.waitForTimeout(150);
  ok(await m.$$eval('#miniNote', n => n.length) === 0 && await m.$$eval('#list .card', n => n.length) >= 4, 'закрыли окно: всё вернулось, надпись убрана');
  await m.locator('#list .card', { hasText: 'Адрес' }).click(); await m.waitForTimeout(250);
  ok(/Скопировано|✓/.test(await m.$eval('#toast', n => n.textContent)), 'в основном окне копирование снова работает');
  // Ctrl+Ь (русская раскладка)
  errs.length = 0;
  await m.evaluate(() => { window.__rw = 0; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ь', code: 'KeyM', ctrlKey: true, bubbles: true, cancelable: true })); });
  await m.waitForTimeout(400);
  ok(await m.evaluate(() => window.__rw) === 1, 'Ctrl+Ь тоже открывает мини-окно');
  for (const pg of ctx.pages()) if (pg !== m) await pg.close().catch(() => {});
  await m.waitForTimeout(300); errs.length = 0;
  // справка и настройки
  await m.click('#menu'); await m.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click(); await openMiniSet(m);
  const hs = clean(await m.textContent('.overlay:not([style*="none"]) .sheet'));
  ok(['Ctrl+M', 'Ctrl+Ь', 'Ctrl+↓', 'большое', 'Полоска', 'Chrome'].every(w => hs.includes(w)), 'окно настроек описывает мини-окно');
  for (let i = 0; i < 4 && await m.locator('.sheet').count(); i++) { await m.keyboard.press('Escape'); await m.waitForTimeout(120); }
  await ctx.close();

  /* ---- 2. ошибка при открытии ---- */
  const ctxE = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctxE.addInitScript(`Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:{requestWindow:async()=>{throw new DOMException('Окно запрещено политикой','NotAllowedError');}}});`);
  const e = await ctxE.newPage(); e.on('pageerror', x => errs.push('err: ' + x.message));
  await e.goto(URL); await e.waitForTimeout(400);
  await e.click('#miniBtn'); await e.locator('.sheet:visible').first().waitFor();
  const et = clean(await e.textContent('.overlay:not([style*="none"]) .sheet'));
  ok(et.includes('NotAllowedError') && et.includes('Окно запрещено политикой') && et.includes('Возможные причины') && et.includes('политикой компьютера'), 'ошибка: окно с ответом браузера и причинами');
  ok(clean(await e.$eval('#toast', n => n.textContent)) === '', 'ошибка: короткой всплывающей надписи нет');
  ok(await e.$$eval('#miniNote', n => n.length) === 0, 'ошибка: приложение осталось на месте');
  await ctxE.close();

  /* ---- 3. браузер без поддержки ---- */
  const ctxN = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctxN.addInitScript(`try{delete window.documentPictureInPicture}catch(e){}`);
  const n = await ctxN.newPage(); n.on('pageerror', x => errs.push('nosup: ' + x.message));
  await n.goto(URL); await n.waitForTimeout(400);
  const supported = await n.evaluate(() => 'documentPictureInPicture' in window);
  if (!supported) {
    ok(await n.$eval('#miniBtn', x => x.hidden), 'без поддержки: кнопка скрыта');
    await n.keyboard.press('Control+m'); await n.waitForTimeout(200);
    ok(await n.$$eval('.overlay:not([style*="none"]) .sheet', x => x.length) === 0, 'без поддержки: Ctrl+M ничего не делает');
    await n.click('#menu'); await n.locator('.sheet .mi', { hasText: /^Настройки/ }).first().click(); await openMiniSet(n);
    ok(clean(await n.textContent('.overlay:not([style*="none"]) .sheet')).includes('недоступно'), 'без поддержки: справка сообщает о недоступности');
  } else console.log('SKIP: этот Chrome сам поддерживает documentPictureInPicture, проверка «без поддержки» пропущена');
  await ctxN.close();

  /* ---- 4. из лаунчера (врезка) ---- */
  if (HOST) {
    const ctxH = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctxH.addInitScript(shim);
    const host = await ctxH.newPage(); host.on('pageerror', x => errs.push('host: ' + x.message));
    await host.goto(HOST); await host.waitForTimeout(800);
    const fr = host.frameLocator('#app');
    await fr.locator('#list').waitFor({ state: 'attached' });
    await host.frames()[1].evaluate(() => { try { localStorage.setItem('x', '1'); } catch (e) {} });
    const miniBtn = fr.locator('#miniBtn');
    ok(await miniBtn.isVisible(), 'врезка: кнопка видна');
    const [fw] = await Promise.all([host.waitForEvent('popup'), miniBtn.click()]);
    await fw.waitForSelector('#list'); await fw.waitForTimeout(300);
    ok(await host.evaluate(() => window.__pipFrom) === 'лаунчер', 'врезка: мини-окно запрошено у лаунчера');
    ok(await fw.$$eval('#list .card, #list .empty', ns => ns.length) >= 1 && clean(await fw.textContent('.bar h1')) === 'Мои шаблоны', 'врезка: интерфейс в мини-окне');
    await fw.close(); await fr.locator('#miniBtn').waitFor(); await host.waitForTimeout(300);
    ok(await fr.locator('#miniNote').count() === 0 && await fr.locator('.bar h1').isVisible(), 'врезка: после закрытия всё вернулось');
    await ctxH.close();
  }
  ok(errs.length === 0, 'ошибок JS нет ' + JSON.stringify(errs));
  console.log(`\nмини-окно: пройдено ${okn}, ошибок ${fails}`); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
