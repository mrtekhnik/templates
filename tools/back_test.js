// «Назад» закрывает окна. Запуск: node back_test.js <index> <host>  (host — страница-лаунчер с фреймом приложения)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const bk = p => p.evaluate(() => history.back()).catch(() => {}), fw = p => p.evaluate(() => history.forward()).catch(() => {});
  const BASE = 'http://localhost:8770/';
  // ловушка Chrome: pushState во время обработки «Назад» (popstate) или сразу после неё — следующая «Назад» закрыла бы приложение
  const TRAP = () => { let last = -1e9; window.__trap = 0; window.__pushes = 0;
    addEventListener('popstate', () => { last = performance.now(); }, true);
    const ps = history.pushState.bind(history);
    history.pushState = function (...a) { if (performance.now() - last < 400) { try { sessionStorage.setItem('trap', +(sessionStorage.getItem('trap') || 0) + 1); } catch (e) {} } return ps(...a); }; };
  const trap = pg => pg.evaluate(() => +(sessionStorage.getItem('trap') || 0));
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, hasTouch: false }); await ctx.addInitScript(TRAP); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
  // ---- внутри лаунчера (фрейм) ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + '_host_test.html'); await sleep(900);
    const f = p.frames().find(x => x !== p.mainFrame());
    const sheets = () => f.locator('.sheet:visible').count();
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
    await f2.locator('.sheet:visible button', { hasText: 'Закрыть' }).last().click(); await sleep(500);
    ok(await f2.locator('.sheet:visible').count() === 0, 'фрейм: кнопка «Закрыть» закрыла меню');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'фрейм: после «Закрыть» лишней записи нет — «Назад» ведёт к плиткам');
    await fw(p); await sleep(900);
    const f3 = p.frames().find(x => x !== p.mainFrame());
    await f3.click('#menu'); await sleep(250);
    await f3.locator('.sheet:visible .mi', { hasText: /^Данные/ }).click(); await sleep(500);   // закрыть + открыть другое
    ok(await f3.locator('.sheet:visible').count() === 1, 'фрейм: вложенное «Данные» открыто');
    await bk(p); await sleep(500);
    ok(await f3.locator('.sheet:visible').count() === 1 && (await f3.locator('.sheet:visible h2').innerText()).includes('Меню') && url() === '_host_test.html', 'фрейм: «Назад» из «Данные» вернуло в меню');
    await bk(p); await sleep(500);
    ok(await f3.locator('.sheet:visible').count() === 0 && url() === '_host_test.html', 'фрейм: следующее «Назад» закрыло меню, приложение на месте');
    // Esc — тоже на шаг назад, нажатие «Закрыть» — всё
    await f3.click('#menu'); await sleep(250); await f3.locator('.sheet:visible .mi', { hasText: /^Данные/ }).click(); await sleep(400);
    await f3.press('body', 'Escape'); await sleep(400);
    ok((await f3.locator('.sheet:visible h2').innerText().catch(() => '')).includes('Меню'), 'фрейм: Esc из «Данные» — в меню');
    await f3.locator('.sheet:visible .mi', { hasText: /^Данные/ }).click(); await sleep(400);
    await f3.locator('.sheet:visible button', { hasText: 'Закрыть' }).click(); await sleep(500);
    ok(await f3.locator('.sheet:visible').count() === 0, 'фрейм: «Закрыть» закрыло всё');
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
    ok(await trap(p) === 0, 'фрейм: ни одного pushState во время обработки «Назад»');
    ok(p.errs.length === 0, 'фрейм: нет ошибок JS ' + JSON.stringify(p.errs));
  }
  // ---- вложенные окна: Меню → Данные → Хранилище и Меню → Настройки → Защита входом ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + '_host_test.html'); await sleep(900);
    const f = p.frames().find(x => x !== p.mainFrame());
    const url = () => p.url().split('/').pop();
    const title = async () => (await f.locator('.sheet:visible h2').last().innerText().catch(() => '—')).trim();
    const vis = () => f.locator('.sheet:visible').count();
    const mi = t => f.locator('.sheet:visible .mi', { hasText: new RegExp('^' + t) }).first().click();
    await f.click('#menu'); await sleep(250); await mi('Данные'); await sleep(300); await mi('Хранилище'); await sleep(400);
    ok(await title() === 'Хранилище' && await vis() === 1, 'вложенные: открыто «Хранилище»');
    await bk(p); await sleep(500);
    ok(await title() === 'Данные' && url() === '_host_test.html', 'вложенные: «Назад» из «Хранилище» — «Данные»');
    await bk(p); await sleep(500);
    ok(await title() === 'Меню', 'вложенные: «Назад» из «Данные» — «Меню»');
    await bk(p); await sleep(500);
    ok(await vis() === 0 && url() === '_host_test.html', 'вложенные: «Назад» закрыло меню, приложение на месте');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'вложенные: следующее «Назад» — к плиткам (записи не размножились)');
    ok(await trap(p) === 0, 'вложенные: ни одного pushState во время обработки «Назад»');
    // «‹» и Esc — тоже на шаг; «Закрыть» — вся цепочка за один раз
    await fw(p); await sleep(900);
    const g = p.frames().find(x => x !== p.mainFrame());
    const gmi = t => g.locator('.sheet:visible .mi', { hasText: new RegExp('^' + t) }).first().click();
    const gtitle = async () => (await g.locator('.sheet:visible h2').last().innerText().catch(() => '—')).trim();
    await g.click('#menu'); await sleep(250); await gmi('Настройки'); await sleep(300);
    await g.evaluate(() => { const d = [...document.querySelectorAll('.sheet details')].find(x => x.querySelector('summary').textContent === 'Защита входом'); d.open = true; });
    await g.locator('.sheet:visible details', { has: g.locator('summary', { hasText: 'Защита входом' }) }).locator('button', { hasText: 'Настроить…' }).click(); await sleep(500);
    ok(await gtitle() === 'Защита входом', 'вложенные: открыта «Защита входом» из «Настроек»');
    await g.click('.sheet:visible .navback'); await sleep(500);
    ok(await gtitle() === 'Настройки', 'вложенные: «‹» — назад в «Настройки»');
    await p.keyboard.press('Escape'); await sleep(500);
    ok(await gtitle() === 'Меню', 'вложенные: Esc — назад в «Меню»');
    await gmi('Данные'); await sleep(300); await gmi('Хранилище'); await sleep(400);
    await g.locator('.sheet:visible button', { hasText: 'Закрыть' }).last().click(); await sleep(700);
    ok(await g.locator('.sheet').count() === 0, 'вложенные: «Закрыть» закрыло всю цепочку (и спрятанные родители)');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'вложенные: после «Закрыть» лишних записей нет — «Назад» к плиткам');
    ok(await trap(p) === 0, 'вложенные: ни одного pushState во время обработки «Назад» («‹», Esc, «Закрыть»)');
    ok(p.errs.length === 0, 'вложенные: нет ошибок JS ' + JSON.stringify(p.errs));
  }
  // ---- перезагрузка (обновление приложения) с открытыми окнами: старые записи снимаются сами ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + '_host_test.html'); await sleep(900);
    let f = p.frames().find(x => x !== p.mainFrame());
    const url = () => p.url().split('/').pop();
    await f.click('#menu'); await sleep(250); await f.locator('.sheet:visible .mi', { hasText: /^Данные/ }).click(); await sleep(400);
    await f.evaluate(() => location.reload()); await sleep(1500);
    f = p.frames().find(x => x !== p.mainFrame());
    ok(await f.locator('.sheet').count() === 0, 'перезагрузка: окон нет');
    ok(await f.evaluate(() => !(history.state && history.state.tplm)), 'перезагрузка: старые записи окон сняты');
    await bk(p); await sleep(700);
    ok(url() === '_tiles.html', 'перезагрузка: первое же «Назад» — к плиткам, без холостых нажатий');
    ok(await trap(p) === 0, 'перезагрузка: ни одного pushState во время обработки «Назад»');
    ok(p.errs.length === 0, 'перезагрузка: нет ошибок JS ' + JSON.stringify(p.errs));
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
    const n = await f.locator('.sheet:visible').count();
    console.log('после «Назад» в правке с текстом окон:', n, '| ' + (await f.locator('.sheet:visible').last().innerText().catch(() => '')).replace(/\n/g, ' | ').slice(0, 120));
    ok(url() === '_host_test.html', 'правка: «Назад» не выходит из приложения при несохранённых изменениях');
    await bk(p); await sleep(500);
    ok(await f.locator('.sheet:visible').count() === 1 && (await f.inputValue('textarea.area')) === 'черновик' && url() === '_host_test.html', 'правка: второе «Назад» закрывает вопрос, текст на месте');
    await f.click('textarea.area'); await sleep(200);   // касание — запись окна правки ставится снова
    await bk(p); await sleep(500);
    await f.locator('.sheet:visible button', { hasText: 'Продолжить редактирование' }).click(); await sleep(500);
    await bk(p); await sleep(500);
    await f.locator('.sheet:visible button', { hasText: 'Не сохранять' }).click(); await sleep(600);
    ok(await f.locator('.sheet:visible').count() === 0 && url() === '_host_test.html', 'правка: «Не сохранять» закрыло всё, приложение на месте');
    await bk(p); await sleep(600);
    ok(url() === '_tiles.html', 'правка: дальше «Назад» ведёт к плиткам, лишних записей нет');
    ok(await trap(p) === 0, 'правка: ни одного pushState во время обработки «Назад»');
    ok(p.errs.length === 0, 'правка: нет ошибок JS ' + JSON.stringify(p.errs));
  }
  // ---- отдельная вкладка (без фрейма) ----
  {
    const p = await mk();
    await p.goto(BASE + '_tiles.html'); await p.goto(BASE + 'index.html'); await sleep(700);
    await p.click('#menu'); await sleep(300);
    await bk(p); await sleep(500);
    ok(await p.locator('.sheet:visible').count() === 0 && p.url().endsWith('index.html'), 'вкладка: «Назад» закрыло окно, приложение на месте');
    ok(p.errs.length === 0, 'вкладка: нет ошибок JS');
  }
  console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
