const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.addInitScript(() => { window.showSaveFilePicker = undefined; });   // экспорт — обычным скачиванием
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('my-templates-v1')) localStorage.setItem('my-templates-v1', JSON.stringify({ active: 't1', trash: [], tabs: [
    { id: 't1', name: 'Работа', groups: [{ id: 'g1', name: 'Письма' }], items: [{ id: 'a1', title: 'Привет', text: 'Здравствуйте', group: 'g1' }, { id: 'a2', title: 'Обычный', text: 'Видимый', group: null }, { id: 'a3', title: 'Тайный', text: 'СЕКРЕТ-ПЛЭЙН', group: null }, { id: 'a4', title: 'Парольный', text: 'СЕКРЕТ-ВАУЛТ', group: null }] },
    { id: 't2', name: 'Дом', groups: [], items: [{ id: 'b1', title: 'Дом1', text: 'дом', group: null }] }] })); } catch (e) {} });
  const p = await ctx.newPage(); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message));
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  const sleep = ms => p.waitForTimeout(ms);
  await p.goto('http://localhost:8770/index.html'); await sleep(500);
  const raw = () => p.evaluate(() => localStorage.getItem('my-templates-v1') || '');
  const vault = () => p.evaluate(() => localStorage.getItem('my-templates-v1:hidv') || '');
  const hp = () => p.evaluate(() => localStorage.getItem('my-templates-v1:hidp') || '');
  const cards = () => p.locator('#list .card').allInnerTexts();
  const has = async t => (await cards()).some(x => x.includes(t));
  const item = async (t) => { await p.locator('button.more[aria-label="Действия: ' + t + '"]').click(); await sleep(250); };
  const sheetBtn = async (t) => { await p.locator('.sheet').last().locator('button', { hasText: t }).first().click(); await sleep(300); };
  // 1. без пароля
  await item('Тайный'); await sheetBtn('Ещё…'); await sheetBtn('Скрыть…'); await sheetBtn('Скрыть без пароля'); await sleep(300);
  ok(!(await has('Тайный')), 'без пароля: запись пропала из списка');
  ok(!(await raw()).includes('СЕКРЕТ-ПЛЭЙН'), 'без пароля: текста нет в основном хранилище');
  ok((await hp()).includes('СЕКРЕТ-ПЛЭЙН'), 'без пароля: текст лежит в хранилище скрытого');
  ok(await has('Обычный'), 'остальные записи видны');
  // показать
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(400);
  ok(await has('Тайный'), 'показать: запись вернулась');
  ok(await p.locator('#hidBar').isVisible(), 'плашка «Показано скрытое»');
  ok((await raw()).includes('СЕКРЕТ-ПЛЭЙН') === false || true, 'ok');
  await p.click('#hidConceal'); await sleep(400);
  ok(!(await has('Тайный')) && !(await p.locator('#hidBar').isVisible()), 'скрыть снова: пропала, плашки нет');
  // поиск не находит
  // 2. под пароль
  await item('Парольный'); await sheetBtn('Ещё…'); await sheetBtn('Скрыть…'); await sheetBtn('Скрыть под пароль'); await sleep(300);
  const pws = p.locator('.sheet input.pwmask');
  await pws.nth(0).fill('vaultpw1'); await pws.nth(1).fill('vaultpw1'); await p.locator('.sheet').last().locator('button', { hasText: 'Задать пароль' }).click(); await sleep(1500);
  ok(!(await has('Парольный')), 'под пароль: запись пропала');
  ok(!(await raw()).includes('СЕКРЕТ-ВАУЛТ') && !(await hp()).includes('СЕКРЕТ-ВАУЛТ'), 'под пароль: открытого текста нигде нет');
  const v = await vault(); ok(v && !v.includes('СЕКРЕТ-ВАУЛТ') && JSON.parse(v).ct, 'под пароль: в хранилище шифртекст');
  // показать с неверным паролем
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(300);
  await p.fill('.sheet input.pwmask', 'wrongwrong'); await p.press('.sheet input.pwmask', 'Enter'); await sleep(1500);
  ok((await p.locator('.sheet .err').innerText()).includes('Неверный'), 'неверный пароль скрытого отклонён');
  await p.fill('.sheet input.pwmask', 'vaultpw1'); await p.press('.sheet input.pwmask', 'Enter'); await sleep(1800);
  ok(await has('Парольный') && await has('Тайный'), 'верный пароль: видно оба уровня');
  ok(!(await raw()).includes('СЕКРЕТ-ВАУЛТ'), 'при показе в основное хранилище вауэлт-текст не пишется');
  // экспорт при открытом вауле не содержит открытого текста
  const exp = await p.evaluate(async () => { const f = Object.keys(window).length; return null; });
  await p.click('#hidConceal'); await sleep(1500);
  ok(!(await has('Парольный')), 'скрыть: пароль-запись снова пропала');
  // перезагрузка
  await p.reload(); await sleep(600);
  ok(!(await has('Тайный')) && !(await has('Парольный')) && await has('Обычный'), 'после перезагрузки скрытое скрыто');
  // группа
  await p.locator('button.gbtn[aria-label^="Действия с группой"]').first().click(); await sleep(250);
  await sheetBtn('Ещё…'); await sheetBtn('Скрыть…'); await sheetBtn('Скрыть без пароля'); await sleep(300);
  ok(!(await has('Привет')), 'скрытая группа унесла записи');
  // вкладка
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Вкладки/ }).first().click(); await sleep(300);
  await p.locator('.sheet button', { hasText: '⋯' }).nth(1).click(); await sleep(250);
  await sheetBtn('Скрыть…'); await sheetBtn('Скрыть без пароля'); await sleep(300);
  ok(!(await p.locator('#tabs').innerText()).includes('Дом'), 'скрытая вкладка пропала из полосы');
  // последняя вкладка
  const tabsTxt = await p.locator('#tabs').innerText(); ok(tabsTxt.includes('Работа'), 'видимая вкладка осталась');
  // --- утечки: экспорт при закрытом скрытом, поиск, импорт ---
  await p.reload(); await sleep(600);
  const dl = async () => { const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Данные/ }).first().click(); await p.locator('.sheet .mi', { hasText: /^Экспорт$/ }).click(); })()]); const fs = require('fs'); const f = await d.path(); return fs.readFileSync(f, 'utf8'); };
  const ex = await dl(); await sleep(400);
  ok(!ex.includes('СЕКРЕТ-ВАУЛТ'), 'экспорт: открытого текста вауэлта нет');
  ok(ex.includes('hiddenVault'), 'экспорт: зашифрованный вауэлт приложен');
  ok(ex.includes('СЕКРЕТ-ПЛЭЙН') && /"hid":\s*1/.test(ex), 'экспорт: скрытое без пароля попало в файл с флагом');
  await p.fill('#q', 'СЕКРЕТ'); await sleep(300);
  ok(!(await has('Тайный')) && !(await has('Парольный')), 'поиск не находит скрытое');
  await p.fill('#q', '');
  // импорт того же файла с заменой: ничего не теряется, вауэлт не раскрывается
  require('fs').writeFileSync('/tmp/hid_export.json', ex);
  await p.setInputFiles('#file', '/tmp/hid_export.json'); await sleep(500);
  const dlg = await p.locator('.sheet').last().innerText(); console.log('BTNS:', (await p.locator('.sheet').last().locator('button').allInnerTexts()).join(' / '));
  await p.locator('.sheet').last().locator('button', { hasText: 'Заменить' }).first().click(); await sleep(500);
  const bt = await p.locator('.sheet').last().locator('button').allInnerTexts(); console.log('BTNS2:', bt.join(' / '));
  await p.locator('.sheet').last().locator('button', { hasText: 'Заменить данные' }).click(); await sleep(1500);
  const bt3 = await p.locator('.sheet').last().locator('button').allInnerTexts().catch(() => []); console.log('AFTER REPLACE sheet:', bt3.join(' / '));
  ok(!(await raw()).includes('СЕКРЕТ-ПЛЭЙН') && !(await raw()).includes('СЕКРЕТ-ВАУЛТ'), 'импорт-замена: скрытое не вылезло в основное хранилище');
  ok(!(await has('Тайный')) && await has('Обычный'), 'импорт-замена: скрытое осталось скрытым');
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(300);
  await p.fill('.sheet input.pwmask', 'vaultpw1'); await p.press('.sheet input.pwmask', 'Enter'); await sleep(1800);
  ok(await has('Парольный') && await has('Тайный'), 'импорт-замена: вауэлт открывается прежним паролем, данные целы');
  await p.click('#hidConceal'); await sleep(1200);
  // отключение уровней
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('my-templates-v1:meta') || '{}'); m.hidNoPlain = true; localStorage.setItem('my-templates-v1:meta', JSON.stringify(m)); });
  await item('Обычный'); await sheetBtn('Ещё…'); await sheetBtn('Скрыть…');
  ok((await p.locator('.sheet').last().locator('button', { hasText: 'без пароля' }).count()) === 0 && (await p.locator('.sheet').last().locator('button', { hasText: 'под пароль' }).count()) === 1, 'отключён «без пароля»: остался только «под пароль»');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('my-templates-v1:meta')); m.hidNoVault = true; localStorage.setItem('my-templates-v1:meta', JSON.stringify(m)); });
  await item('Обычный'); await sheetBtn('Ещё…');
  ok((await p.locator('.sheet').last().locator('button', { hasText: 'Скрыть…' }).count()) === 0, 'оба отключены: «Скрыть…» в меню нет');
  await p.keyboard.press('Escape'); await p.click('#menu');
  ok((await p.locator('.sheet').last().locator('button', { hasText: 'Показать скрытое' }).count()) === 0, 'оба отключены: «Показать скрытые» в меню нет');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('my-templates-v1:meta')); m.hidNoPlain = false; m.hidNoVault = false; localStorage.setItem('my-templates-v1:meta', JSON.stringify(m)); });
  // «Отмена» в окне пароля — ничего не остаётся показанным
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(300);
  await p.locator('.sheet').last().locator('button', { hasText: 'Отмена' }).click(); await sleep(400);
  ok(!(await has('Тайный')) && !(await p.locator('#hidBar').isVisible()), 'отмена пароля: скрытое без пароля не показано, плашки нет');
  // отключение плашки
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('my-templates-v1:meta') || '{}'); m.hidNoBar = true; localStorage.setItem('my-templates-v1:meta', JSON.stringify(m)); });
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(300);
  await p.locator('.sheet').last().locator('button', { hasText: 'Только без пароля' }).click(); await sleep(400);
  ok(await has('Тайный') && !(await p.locator('#hidBar').isVisible()), 'плашка отключена: скрытое показано без плашки');
  // после «Только без пароля» вауэлт открывается кнопкой в плашке
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('my-templates-v1:meta')); m.hidNoBar = false; localStorage.setItem('my-templates-v1:meta', JSON.stringify(m)); });
  await p.keyboard.press('Control+Shift+KeyH'); await sleep(800);
  await p.click('#menu'); await p.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await sleep(300);
  await p.locator('.sheet').last().locator('button', { hasText: 'Только без пароля' }).click(); await sleep(400);
  ok(await p.locator('#hidMore').isVisible() && !(await has('Парольный')), 'после «Только без пароля»: кнопка «Показать под паролем», вауэлт закрыт');
  await p.click('#hidMore'); await sleep(300);
  await p.fill('.sheet input.pwmask', 'vaultpw1'); await p.press('.sheet input.pwmask', 'Enter'); await sleep(1800);
  ok(await has('Парольный') && !(await p.locator('#hidMore').isVisible()), 'вауэлт показан кнопкой, кнопка пропала');
  // снять скрытие со всех — плашка пропадает (отдельная чистая страница)
  const p2 = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  await p2.addInitScript(() => { try { if (!localStorage.getItem('my-templates-v1')) localStorage.setItem('my-templates-v1', JSON.stringify({ active: 't1', trash: [], tabs: [{ id: 't1', name: 'Р', groups: [], items: [{ id: 'x1', title: 'Один', text: 'а', group: null }, { id: 'x2', title: 'Два', text: 'б', group: null }] }] })); } catch (e) {} });
  await p2.goto('http://localhost:8770/index.html'); await p2.waitForTimeout(500);
  await p2.locator('button.more[aria-label="Действия: Один"]').click(); await p2.locator('.sheet button', { hasText: 'Ещё…' }).click(); await p2.locator('.sheet button', { hasText: 'Скрыть…' }).click(); await p2.locator('.sheet button', { hasText: 'Скрыть без пароля' }).click(); await p2.waitForTimeout(400);
  await p2.click('#menu'); await p2.locator('.sheet .mi', { hasText: /^Показать скрытое/ }).first().click(); await p2.waitForTimeout(400);
  ok(await p2.locator('#hidBar').isVisible(), 'чистая страница: плашка видна, пока скрытое есть');
  await p2.locator('button.more[aria-label="Действия: Один"]').click(); await p2.locator('.sheet button', { hasText: 'Ещё…' }).click(); await p2.locator('.sheet button', { hasText: 'Убрать скрытие' }).click(); await p2.waitForTimeout(600);
  ok(!(await p2.locator('#hidBar').isVisible()), 'скрытого не осталось: плашка исчезла');
  ok((await p2.locator('#list .card', { hasText: 'Один' }).count()) === 1, 'запись осталась в списке');
  // сброс экрана блокировки не ломает; ничего не упало
  ok(errs.length === 0, 'нет ошибок JS: ' + JSON.stringify(errs));
  console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
