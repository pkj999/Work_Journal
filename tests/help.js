// 도움말(ver.62): 설정 맨 아래 [이렇게 쓰면 좋아요] → 주제별로 접었다 펴는 창. 문구가 실제 화면 이름과 어긋나지 않는지도 감시
const fs = require('fs');
const path = require('path');
const { test, summary, assert, goTab, seed } = require('./lib');

const openBtn = page => page.getByTestId('settings-help');
const sheet = page => page.getByTestId('help-sheet');
const sections = page => page.getByTestId('help-section');
const head = (page, i) => sections(page).nth(i).getByRole('button');
const openHelp = async page => { await goTab(page, '설정'); await openBtn(page).click(); await page.waitForTimeout(300); };
const expandedList = async page => sections(page).evaluateAll(els => els.map(e => e.querySelector('button').getAttribute('aria-expanded')));

(async () => {
  console.log('\n[도움말: 열기·닫기]');

  await test('설정에 [이렇게 쓰면 좋아요] 버튼이 있고, 누르면 도움말 창이 열림(주제 7개, 첫 주제만 펼침)', async ({ page }) => {
    await goTab(page, '설정');
    assert.ok(await openBtn(page).isVisible());
    assert.strictEqual(await sheet(page).count(), 0, '처음엔 닫힘');
    await openBtn(page).click(); await page.waitForTimeout(300);
    assert.ok(await sheet(page).isVisible());
    assert.strictEqual(await sections(page).count(), 7);
    assert.deepStrictEqual(await expandedList(page), ['true', 'false', 'false', 'false', 'false', 'false', 'false']);
    assert.ok((await sheet(page).innerText()).includes('일지로 정리하기'));
  });

  await test('주제를 누르면 펼쳐지고 다시 누르면 접힘, 여러 주제를 같이 펼칠 수 있음', async ({ page }) => {
    await openHelp(page);
    await head(page, 2).click();
    assert.strictEqual(await head(page, 2).getAttribute('aria-expanded'), 'true');
    assert.ok((await sections(page).nth(2).innerText()).includes('프로젝트'));
    assert.strictEqual(await head(page, 0).getAttribute('aria-expanded'), 'true', '첫 주제도 그대로');
    await head(page, 2).click();
    assert.strictEqual(await head(page, 2).getAttribute('aria-expanded'), 'false');
  });

  await test('연타(주제 5번, 버튼 5번): 상태가 맞고 창은 하나', async ({ page }) => {
    await goTab(page, '설정');
    for (let i = 0; i < 5; i++) await openBtn(page).click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    assert.strictEqual(await sheet(page).count(), 1);
    for (let i = 0; i < 5; i++) await head(page, 1).click();
    assert.strictEqual(await head(page, 1).getAttribute('aria-expanded'), 'true');
  });

  await test('닫기: [X]·Esc·바깥 누르기·뒤로 가기 모두 닫히고, 다시 열면 첫 주제만 펼친 처음 상태', async ({ page }) => {
    await openHelp(page); await head(page, 3).click();
    await sheet(page).getByRole('button', { name: '도움말 닫기' }).click(); await page.waitForTimeout(200);
    assert.strictEqual(await sheet(page).count(), 0, 'X');
    await openBtn(page).click(); await page.waitForTimeout(200);
    assert.deepStrictEqual((await expandedList(page)).slice(0, 4), ['true', 'false', 'false', 'false'], '처음 상태로');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.strictEqual(await sheet(page).count(), 0, 'Esc');
    await openBtn(page).click(); await page.waitForTimeout(200);
    await page.mouse.click(5, 5); await page.waitForTimeout(200);
    assert.strictEqual(await sheet(page).count(), 0, '바깥');
    await openBtn(page).click(); await page.waitForTimeout(200);
    await page.goBack(); await page.waitForTimeout(400);
    assert.strictEqual(await sheet(page).count(), 0, '뒤로 가기');
    assert.ok(await openBtn(page).isVisible(), '설정 화면 그대로');
  });

  await test('도움말을 열고 닫아도 서버에 아무것도 저장하지 않음', async ({ page, fake }) => {
    await openHelp(page);
    for (let i = 1; i < 7; i++) await head(page, i).click();
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    assert.strictEqual(fake.puts.length, 0);
  });

  console.log('\n[도움말: 문구 감시]');

  await test('도움말에 나오는 [버튼 이름]은 모두 실제 앱에 있는 이름(기능을 바꾸면 도움말도 같이 고치게)', async ({ page }) => {
    await openHelp(page);
    for (let i = 1; i < 7; i++) await head(page, i).click();
    const text = await sheet(page).innerText();
    const names = [...new Set([...text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1].replace(/\s*▾$/, '').trim()))];
    assert.ok(names.length >= 10, names.join(','));
    const given = process.env.INDEX && fs.readFileSync(process.env.INDEX, 'utf8');
    const src = given && given.includes('const HELP_SECTIONS') ? given : fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
    const rest = src.slice(0, src.indexOf('const HELP_SECTIONS')) + src.slice(src.indexOf('function HelpSheet'));
    const missing = names.filter(n => !rest.includes(n));
    assert.deepStrictEqual(missing, [], '앱에 없는 이름: ' + missing.join(', '));
  });

  await test('용어집을 따름: "메모"·"위젯"·ISO 날짜를 쓰지 않고, 해요체로 끝남', async ({ page }) => {
    await openHelp(page);
    for (let i = 1; i < 7; i++) await head(page, i).click();
    const items = await sheet(page).locator('li').allInnerTexts();
    assert.ok(items.length >= 25, String(items.length));
    const all = items.join('\n');
    assert.ok(!/메모|위젯|\b20\d\d-\d\d-\d\d\b/.test(all), all.match(/메모|위젯|20\d\d-\d\d-\d\d/));
    const bad = items.filter(t => !/(요|세요)[.)]?$/.test(t.trim()));
    assert.deepStrictEqual(bad, [], '해요체가 아닌 줄');
  });

  console.log('\n[도움말: 폰 390px·다크]');

  for (const theme of ['light', 'dark']) {
    await test(`폰 390px(${theme}): 설정 버튼·주제 버튼·닫기 40px 이상, 창이 화면 안, 글자 11px 이상, 가로 넘침 없음`, async ({ page }) => {
      await goTab(page, '설정');
      await openBtn(page).scrollIntoViewIfNeeded();
      assert.ok((await openBtn(page).boundingBox()).height >= 40);
      await openBtn(page).click(); await page.waitForTimeout(300);
      for (let i = 1; i < 7; i++) await head(page, i).click();
      const boxes = await sheet(page).locator('button').evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
      assert.ok(boxes.every(h => h >= 40), boxes.join(','));
      const panel = await sheet(page).locator('.wj-modal-pop').boundingBox();
      assert.ok(panel.x >= 0 && panel.x + panel.width <= 390, JSON.stringify(panel));
      const fsz = await sheet(page).evaluate(el => [...el.querySelectorAll('*')].filter(n => [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).map(n => parseFloat(getComputedStyle(n).fontSize)));
      assert.ok(Math.min(...fsz) >= 11, fsz.join(','));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    }, { viewport: { width: 390, height: 844 }, theme });
  }

  summary();
})();
