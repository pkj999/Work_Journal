// 스티커 창 기능 제거(ver.59): 헤더 버튼·별도 창이 없고, 예전 기기 설정이 남아 있어도 문제없음. 빠른 기록 저장 실패 시 [다시 시도]는 그대로
const { test, summary, assert, gotoQuick, settle } = require('./lib');

const headerBtns = page => page.locator('header button');

(async () => {
  console.log('\n[스티커 창 제거]');

  await test('PC 넓은 화면: 헤더에 스티커 버튼이 없고 [통합 검색][기억할 것][새로고침][다크 모드]만, 새 창을 열지 않음', async ({ page }) => {
    await page.evaluate(() => { window.__opened = 0; window.open = () => { window.__opened++; return null; }; });
    assert.strictEqual(await page.locator('[aria-label*="스티커"]').count(), 0);
    const names = await headerBtns(page).evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
    assert.deepStrictEqual(names, ['통합 검색', '기억할 것', '새로고침', '다크 모드로 전환'], names.join(','));
    assert.ok(!/스티커/.test(await page.locator('body').innerText()));
    assert.strictEqual(await page.evaluate(() => window.__opened), 0);
  }, { viewport: { width: 1440, height: 900 } });

  await test('예전에 쓰던 스티커 창 크기 기록이 기기에 남아 있어도 앱이 오류 없이 열림', async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem('workjournal.sticky.size.v1', JSON.stringify({ width: 340, height: 560 })); } catch (e) {} });
    await page.reload(); await page.waitForTimeout(1200);
    assert.ok(await page.getByRole('button', { name: '통합 검색' }).isVisible());
  });

  await test('빠른 기록 저장 서버 오류(500): 실패 안내 + [다시 시도] → 누르면 한 번만 저장', async ({ page, fake }) => {
    await gotoQuick(page);
    fake.failNext.push({ path: 'data/quick-notes.json', status: 500 });
    await page.getByPlaceholder('보고 들은 걸 바로 적어두세요…').fill('실패할 글');
    await page.getByRole('button', { name: '기록', exact: true }).click(); await settle(page);
    assert.ok(await page.locator('text=저장 실패').count() >= 1);
    assert.strictEqual((fake.get('data/quick-notes.json') || []).filter(n => n.text === '실패할 글').length, 0);
    await page.getByRole('button', { name: '다시 시도' }).click(); await settle(page);
    assert.strictEqual(fake.get('data/quick-notes.json').filter(n => n.text === '실패할 글').length, 1);
  });

  for (const theme of ['light', 'dark']) {
    await test(`폰 390px(${theme}): 헤더 버튼 40px 이상·겹치지 않음, 가로 넘침 없음`, async ({ page }) => {
      const boxes = await headerBtns(page).evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; }));
      assert.strictEqual(boxes.length, 4);
      boxes.forEach(b => assert.ok(b.h >= 40 && b.w >= 40, JSON.stringify(b)));
      for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i].x >= boxes[i - 1].x + boxes[i - 1].w - 0.5, '겹침');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    }, { viewport: { width: 390, height: 844 }, theme });
  }

  summary();
})();
