// Одна кнопка «Экспорт»: Сохранить как… → Поделиться → скачивание. Подменяются showSaveFilePicker, navigator.share/canShare.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const URL = 'http://localhost:8770/index.html';
  const seed = () => { try { if (!localStorage.getItem('my-templates-v1')) localStorage.setItem('my-templates-v1', JSON.stringify({ active: 't1', trash: [], tabs: [{ id: 't1', name: 'Р', groups: [], items: [{ id: 'a', title: 'Один', text: 'текст', group: null }] }] })); } catch (e) {} };
  // stubs: строка кода, выполняемая до загрузки страницы
  const run = async (label, stubs, fn) => {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript(seed); await ctx.addInitScript(stubs);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(URL); await sleep(500);
    const menuExports = async () => { await p.click('#menu'); await sleep(250); await p.locator('.sheet .mi', { hasText: /^Данные/ }).first().click(); await sleep(250); return p.locator('.sheet .mi', { hasText: /^Экспорт$/ }).count(); };
    const doExport = async () => { await p.locator('.sheet .mi', { hasText: /^Экспорт$/ }).click(); await sleep(700); };
    const last = () => p.evaluate(() => (JSON.parse(localStorage.getItem('my-templates-v1:meta') || '{}')).lastExport || 0);
    await fn(p, { menuExports, doExport, last }); ok(p.errs.length === 0, label + ': нет ошибок JS ' + JSON.stringify(p.errs)); await ctx.close();
  };
  const NAME = /^shablony-\d{4}-\d\d-\d\d_\d\d-\d\d\.json$/;
  // 1. Сохранить как…
  await run('picker', `window.__w=[];window.showSaveFilePicker=async o=>{window.__name=o.suggestedName;return{createWritable:async()=>({write:async t=>{window.__w.push(t)},close:async()=>{}})}};`, async (p, x) => {
    ok(await x.menuExports() === 1, 'в меню одна кнопка экспорта копии');
    let dl = false; p.on('download', () => dl = true);
    await x.doExport();
    const r = await p.evaluate(() => ({ n: window.__name, w: window.__w }));
    ok(NAME.test(r.n), 'Сохранить как…: имя с датой и временем: ' + r.n);
    const j = r.w.length === 1 && JSON.parse(r.w[0]);
    ok(j && j.app === 'my-templates' && j.appVersion && j.exportedAt && JSON.stringify(j.tabs).includes('текст'), 'Сохранить как…: корректный файл');
    ok(!dl && await x.last() > 0, 'Сохранить как…: без скачивания, дата экспорта обновлена');
  });
  // 2. только Поделиться
  await run('share', `window.showSaveFilePicker=undefined;window.__s=[];navigator.canShare=()=>true;navigator.share=async d=>{const f=d.files[0];window.__s.push({n:f.name,t:await f.text()})};`, async (p, x) => {
    let dl = false; p.on('download', () => dl = true);
    await x.menuExports(); await x.doExport();
    const s = await p.evaluate(() => window.__s);
    ok(s.length === 1 && NAME.test(s[0].n) && JSON.parse(s[0].t).app === 'my-templates', 'Поделиться: файл с именем с датой и корректным содержимым');
    ok(!dl && await x.last() > 0, 'Поделиться: без скачивания, дата обновлена');
  });
  // 3. ничего нет — скачивание
  await run('download', `window.showSaveFilePicker=undefined;navigator.canShare=undefined;navigator.share=undefined;`, async (p, x) => {
    await x.menuExports();
    const [d] = await Promise.all([p.waitForEvent('download'), x.doExport()]);
    ok(NAME.test(d.suggestedFilename()), 'скачивание: имя ' + d.suggestedFilename());
    ok(await x.last() > 0, 'скачивание: дата обновлена');
  });
  // 4. отмена окна
  await run('abort', `window.showSaveFilePicker=async()=>{throw new DOMException('x','AbortError')};`, async (p, x) => {
    let dl = false; p.on('download', () => dl = true);
    await x.menuExports(); await x.doExport();
    ok(!dl && await x.last() === 0, 'отмена: тишина, скачивания нет, дата не меняется');
    ok(!((await p.locator('#toast').innerText().catch(() => '')).includes('Экспорт')), 'отмена: уведомления нет');
  });
  // 5. сбой окна — скачивание
  await run('pickfail', `window.showSaveFilePicker=async()=>{throw new DOMException('нельзя','SecurityError')};`, async (p, x) => {
    await x.menuExports();
    const [d] = await Promise.all([p.waitForEvent('download'), x.doExport()]);
    ok(NAME.test(d.suggestedFilename()), 'сбой окна: файл скачан');
    ok((await p.locator('#toast').innerText()).includes('скачан'), 'сбой окна: сказано об этом');
  });
  // 6. сбой «Поделиться» — скачивание
  await run('sharefail', `window.showSaveFilePicker=undefined;navigator.canShare=()=>true;navigator.share=async()=>{throw new DOMException('x','NotAllowedError')};`, async (p, x) => {
    await x.menuExports();
    const [d] = await Promise.all([p.waitForEvent('download'), x.doExport()]);
    ok(NAME.test(d.suggestedFilename()), 'сбой «Поделиться»: файл скачан');
  });
  // 7. ошибка записи в выбранное место — диалог с причиной
  await run('writefail', `window.showSaveFilePicker=async()=>({createWritable:async()=>{throw new Error('диск полон')}});`, async (p, x) => {
    let dl = false; p.on('download', () => dl = true);
    await x.menuExports(); await x.doExport();
    const t = await p.locator('.sheet').last().innerText();
    ok(t.includes('Не удалось записать') && t.includes('диск полон'), 'ошибка записи: диалог с причиной');
    ok(!dl && await x.last() === 0, 'ошибка записи: без скачивания и без даты, пока не выбрано');
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.sheet button', { hasText: 'Скачать' }).click()]);
    ok(NAME.test(d.suggestedFilename()) && await x.last() > 0, 'ошибка записи: можно скачать в «Загрузки»');
  });
  console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
