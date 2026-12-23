// «Назад» закрывает окна. Запуск: node back_test.js <index> <host>  (host — страница-лаунчер с фреймом приложения)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const bk = p => p.evaluate(() => history.back()).catch(() => {}), fw = p => p.evaluate(() => history.forward()).catch(() => {});
  const BASE = 'http://localhost:8770/';
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, hasTouch: false }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
  // ---- внутри лаунчера (фрейм) ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + '_host_test.html'); await sleep(900);
    const f = p.frames().find(x => x !== p.mainFrame());
    const sheets = () => f.locator('.sheet').count();
    const url = () => p.url().split('/').pop();
    await f.click('#menu'); await sleep(300);
    ok(await sheets() === 1, 'фрейм: меню открыто');
    await bk(p); await sleep(500);
    ok(await sheets() === 0 && url() === '_host_test.html', 'фрейм: «Назад» закрыло меню и осталось в приложении');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'фрейм: следующее «Назад» с главного экрана — к плиткам');
    await fw(p); await sleep(900);
    const f2 = p.frames().find(x => x !== p.mainFrame());
    await f2.click('#menu'); await sleep(300);
    await f2.locator('.sheet button', { hasText: 'Закрыть' }).last().click(); await sleep(500);
    ok(await f2.locator('.sheet').count() === 0, 'фрейм: кнопка «Закрыть» закрыла меню');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'фрейм: после «Закрыть» лишней записи нет — «Назад» ведёт к плиткам');
    await fw(p); await sleep(900);
    const f3 = p.frames().find(x => x !== p.mainFrame());
    await f3.click('#menu'); await sleep(250);
    await f3.locator('.sheet .mi', { hasText: /^Данные/ }).click(); await sleep(500);   // закрыть + открыть другое
    ok(await f3.locator('.sheet').count() === 1, 'фрейм: вложенное «Данные» открыто');
    await bk(p); await sleep(500);
    ok(await f3.locator('.sheet').count() === 1 && (await f3.locator('.sheet h2').innerText()).includes('Меню') && url() === '_host_test.html', 'фрейм: «Назад» из «Данные» вернуло в меню');
    await bk(p); await sleep(500);
    ok(await f3.locator('.sheet').count() === 0 && url() === '_host_test.html', 'фрейм: следующее «Назад» закрыло меню, приложение на месте');
    // Esc — тоже на шаг назад, нажатие «Закрыть» — всё
    await f3.click('#menu'); await sleep(250); await f3.locator('.sheet .mi', { hasText: /^Данные/ }).click(); await sleep(400);
    await f3.press('body', 'Escape'); await sleep(400);
    ok((await f3.locator('.sheet h2').innerText().catch(() => '')).includes('Меню'), 'фрейм: Esc из «Данные» — в меню');
    await f3.locator('.sheet .mi', { hasText: /^Данные/ }).click(); await sleep(400);
    await f3.locator('.sheet button', { hasText: 'Закрыть' }).click(); await sleep(500);
    ok(await f3.locator('.sheet').count() === 0, 'фрейм: «Закрыть» закрыло всё');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'фрейм: после цепочки окон лишних записей нет');
    // Esc
    await fw(p); await sleep(900);
    const f4 = p.frames().find(x => x !== p.mainFrame());
    await f4.click('#menu'); await sleep(250); await p.keyboard.press('Escape'); await sleep(500);
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'фрейм: Esc тоже не оставляет записей');
    // пол при запуске во фрейме не ставится
    ok(await p.evaluate(() => history.length) <= 4, 'фрейм: история не раздута');
    ok(p.errs.length === 0, 'фрейм: нет ошибок JS ' + JSON.stringify(p.errs));
  }
  // ---- несколько окон друг на друге + правка с несохранёнными изменениями ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + '_host_test.html'); await sleep(900);
    const f = p.frames().find(x => x !== p.mainFrame());
    const url = () => p.url().split('/').pop();
    await f.click('#add'); await sleep(300);
    await f.fill('textarea.area', 'черновик'); await sleep(150);
    await bk(p); await sleep(600);
    const n = await f.locator('.sheet').count();
    console.log('после «Назад» в правке с текстом окон:', n, '| ' + (await f.locator('.sheet').last().innerText().catch(() => '')).replace(/\n/g, ' | ').slice(0, 120));
    ok(url() === '_host_test.html', 'правка: «Назад» не выходит из приложения при несохранённых изменениях');
    await bk(p); await sleep(500);
    ok(await f.locator('.sheet').count() === 1 && (await f.inputValue('textarea.area')) === 'черновик' && url() === '_host_test.html', 'правка: второе «Назад» закрывает вопрос, текст на месте');
    await bk(p); await sleep(500);
    await f.locator('.sheet button', { hasText: 'Продолжить редактирование' }).click(); await sleep(500);
    await bk(p); await sleep(500);
    await f.locator('.sheet button', { hasText: 'Не сохранять' }).click(); await sleep(600);
    ok(await f.locator('.sheet').count() === 0 && url() === '_host_test.html', 'правка: «Не сохранять» закрыло всё, приложение на месте');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'правка: дальше «Назад» ведёт к плиткам, лишних записей нет');
    ok(p.errs.length === 0, 'правка: нет ошибок JS ' + JSON.stringify(p.errs));
  }
  // ---- отдельная вкладка (без фрейма) ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + 'index.html'); await sleep(700);
    await p.click('#menu'); await sleep(300);
    await bk(p); await sleep(500);
    ok(await p.locator('.sheet').count() === 0 && p.url().endsWith('index.html'), 'вкладка: «Назад» закрыло окно, приложение на месте');
    ok(p.errs.length === 0, 'вкладка: нет ошибок JS');
  }
  console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
