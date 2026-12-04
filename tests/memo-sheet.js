// 기억할 것 꺼내기(ver.60): 업무일지 > 모아보기 > 기타 폴더 → 헤더의 [기억할 것] 버튼 창(어느 탭에서든 한 번에)
const { test, summary, assert, gotoEntries, gotoQuick, gotoTodos, goTab, gotoMemos, settle, seed } = require('./lib');

const now = Date.now();
const M = (id, text, tags, ago) => ({ id, text, tags, createdAt: now - ago, updatedAt: now - ago });
const scenario = () => { const d = seed(); d['data/memos.json'] = [M('m1', '결재선에 팀장님 추가', ['구매'], 1000), M('m2', '가공 온도 상한 180도', ['A제품'], 2000)]; return d; };
const btn = page => page.locator('header').getByRole('button', { name: '기억할 것', exact: true });
const sheet = page => page.getByTestId('memo-sheet');
const isOpen = async page => (await sheet(page).isVisible());
const box = page => sheet(page).locator('textarea').first();

(async () => {
  console.log('\n[기억할 것 창: 열기·닫기]');

  for (const [label, go] of [['빠른 기록', gotoQuick], ['할 일', gotoTodos], ['업무일지', gotoEntries], ['설정', p => goTab(p, '설정')]]) {
    await test(`${label} 탭에서 헤더 [기억할 것] 한 번 → 창이 열리고 목록이 최근 것부터 보임`, async ({ page }) => {
      await go(page);
      assert.strictEqual(await isOpen(page), false, '처음엔 닫힘');
      await btn(page).click(); await page.waitForTimeout(300);
      assert.ok(await isOpen(page));
      const t = await sheet(page).innerText();
      assert.ok(t.indexOf('결재선에 팀장님 추가') < t.indexOf('가공 온도 상한 180도'), '최근 것부터');
      assert.ok(/2개/.test(t), '개수 표시');
    }, { seed: scenario });
  }

  await test('닫기: [X]·Esc·바깥 누르기 모두 닫힘, 탭은 그대로', async ({ page }) => {
    await gotoTodos(page);
    await gotoMemos(page); await sheet(page).getByRole('button', { name: '기억할 것 닫기' }).click(); await page.waitForTimeout(200);
    assert.strictEqual(await isOpen(page), false, 'X');
    await gotoMemos(page); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.strictEqual(await isOpen(page), false, 'Esc');
    await gotoMemos(page); await page.mouse.click(5, 5); await page.waitForTimeout(200);
    assert.strictEqual(await isOpen(page), false, '바깥');
    assert.ok(await page.getByPlaceholder(/할 일/).count() >= 1, '할 일 탭 그대로');
  }, { seed: scenario });

  await test('폰 뒤로 가기로 창이 닫히고 앱은 그대로', async ({ page }) => {
    await gotoMemos(page);
    await page.goBack(); await page.waitForTimeout(400);
    assert.strictEqual(await isOpen(page), false);
    assert.ok(await btn(page).isVisible(), '앱을 떠나지 않음');
  }, { seed: scenario });

  await test('쓰던 글은 창을 닫았다 다시 열어도 남아 있음(실수로 닫아도 안 사라짐)', async ({ page, fake }) => {
    await gotoMemos(page);
    await box(page).fill('쓰다 만 글');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await gotoMemos(page);
    assert.strictEqual(await box(page).inputValue(), '쓰다 만 글');
    assert.ok(!fake.get('data/memos.json').some(m => m.text === '쓰다 만 글'), '저장은 안 됨');
  }, { seed: scenario });

  await test('연타(5번 빠르게): 창은 하나만, 열린 상태', async ({ page }) => {
    for (let i = 0; i < 5; i++) await btn(page).click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    assert.strictEqual(await page.getByTestId('memo-sheet').count(), 1);
    assert.ok(await isOpen(page));
  }, { seed: scenario });

  await test('기억할 것 창이 열린 채로 / 키를 눌러도 글자로 입력됨(검색창이 안 뜸)', async ({ page }) => {
    await gotoMemos(page);
    await box(page).click(); await page.keyboard.type('a/b');
    assert.strictEqual(await box(page).inputValue(), 'a/b');
    assert.strictEqual(await page.getByLabel('통합 검색어').count(), 0);
  }, { seed: scenario });

  console.log('\n[기억할 것 창: 저장]');

  await test('추가·수정·태그 검색이 창 안에서 그대로 동작', async ({ page, fake }) => {
    await gotoMemos(page);
    await box(page).fill('새 기억'); await box(page).press('Enter'); await settle(page);
    assert.ok(fake.get('data/memos.json').some(m => m.text === '새 기억'));
    await sheet(page).locator('[aria-label="기억할 것 수정"]').first().click();
    const ed = sheet(page).locator('textarea').nth(1);
    await ed.fill('새 기억(고침)');
    await sheet(page).getByRole('button', { name: '기억할 것 수정 저장' }).click(); await settle(page);
    assert.ok(fake.get('data/memos.json').some(m => m.text === '새 기억(고침)'));
    await sheet(page).getByPlaceholder(/검색/).fill('A제품'); await page.waitForTimeout(200);
    const t = await sheet(page).innerText();
    assert.ok(t.includes('가공 온도 상한 180도') && !t.includes('결재선에 팀장님 추가'));
  }, { seed: scenario });

  await test('저장 중 서버 오류(500): 안내가 뜨고 데이터는 그대로', async ({ page, fake }) => {
    await gotoMemos(page);
    fake.failNext.push({ path: 'data/memos.json', status: 500 });
    await box(page).fill('실패할 기억'); await box(page).press('Enter'); await settle(page);
    assert.ok(await page.locator('text=/실패/').count() >= 1, '실패 안내');
    assert.strictEqual(fake.get('data/memos.json').length, 2);
  }, { seed: scenario, allowErrors: true });

  await test('다른 기기에서 먼저 바뀌었어도(409) 둘 다 남음', async ({ page, fake }) => {
    await gotoMemos(page);
    fake.conflictNext.add('data/memos.json');
    fake.externalWrite['data/memos.json'] = cur => [M('mx', '다른 기기에서 쓴 것', [], 10), ...cur];
    await box(page).fill('이 기기에서 쓴 것'); await box(page).press('Enter'); await settle(page); await settle(page);
    const texts = fake.get('data/memos.json').map(m => m.text);
    assert.ok(texts.includes('다른 기기에서 쓴 것') && texts.includes('이 기기에서 쓴 것'), texts.join(','));
  }, { seed: scenario });

  await test('창에서 삭제 → [실행취소] 토스트가 창 위에 보이고 누를 수 있음', async ({ page, fake }) => {
    await gotoMemos(page);
    await sheet(page).locator('[aria-label="기억할 것 삭제"]').first().click(); await page.waitForTimeout(300);
    const undo = page.getByRole('button', { name: '실행취소' });
    assert.ok(await undo.isVisible());
    await undo.click(); await page.waitForTimeout(5200);
    assert.strictEqual(fake.get('data/memos.json').length, 2);
    assert.strictEqual(await sheet(page).locator('[aria-label="기억할 것 삭제"]').count(), 2);
  }, { seed: scenario });

  console.log('\n[기억할 것 창: 폰 390px·다크]');

  for (const theme of ['light', 'dark']) {
    await test(`폰 390px(${theme}): 헤더 버튼 40px, 창이 화면 안에, 닫기 버튼 40px, 글자 11px 이상`, async ({ page }) => {
      const b = await btn(page).boundingBox();
      assert.ok(b.width >= 40 && b.height >= 40, JSON.stringify(b));
      await gotoMemos(page);
      const panel = await sheet(page).locator('.wj-modal-pop').boundingBox();
      assert.ok(panel.x >= 0 && panel.x + panel.width <= 390, JSON.stringify(panel));
      const c = await sheet(page).getByRole('button', { name: '기억할 것 닫기' }).boundingBox();
      assert.ok(c.height >= 40 && c.width >= 40);
      const fs = await sheet(page).evaluate(el => [...el.querySelectorAll('*')].filter(n => n.offsetParent && [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).map(n => parseFloat(getComputedStyle(n).fontSize)));
      assert.ok(Math.min(...fs) >= 11, fs.join(','));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    }, { viewport: { width: 390, height: 844 }, theme, seed: scenario });
  }

  summary();
})();
