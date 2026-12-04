// 업무일지 탭 상단 정리: 보기 전환이 맨 위, 검색·필터는 목록 보기에서만, 개수·[요약]·[선택]·[휴지통]은 도구 줄 한 줄,
// 통계(전체 일지/이번 달/즐겨찾기)는 접힌 [요약] 안으로, '이번 달' 거르기는 필터 안으로
const { test, summary, assert, gotoEntries, settle, seed } = require('./lib');

const SEARCH = '업무명, 내용, 문제해결, 태그 검색…';
const searchBox = page => page.getByPlaceholder(SEARCH);
const count = async page => (await page.getByTestId('entries-count').innerText()).trim();
const summaryBtn = page => page.getByRole('button', { name: /^요약/ });
const view = (page, name) => page.getByRole('button', { name, exact: true });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 이번 달 3건(e1~e3 오늘), 옛 일지 1건(e4) — 달이 바뀌는 날에도 숫자가 흔들리지 않게
const monthSeed = () => { const d = seed(); const E = d['data/entries.json']; const t = iso(new Date());
  E[0].date = t; E[1].date = t; E[2].date = t; E[3].date = '2020-01-05'; return d; };
const top = async loc => (await loc.boundingBox()).y;

(async () => {
  console.log('업무일지 탭 상단 정리');

  await test('순서: 보기 전환 → 검색 → 도구 줄 → 첫 일지, 첫 일지가 화면 위쪽(390px에서 300px 안)에 보임', async ({ page }) => {
    await gotoEntries(page);
    const yView = await top(view(page, '목록')), ySearch = await top(searchBox(page)), yBar = await top(page.getByTestId('entries-count'));
    const yCard = await top(page.locator('[aria-label="일지 수정"]').first());
    assert.ok(yView < ySearch && ySearch < yBar && yBar < yCard, JSON.stringify({ yView, ySearch, yBar, yCard }));
    assert.ok(yCard < 300, '첫 일지 위치 ' + yCard);
    assert.strictEqual(await count(page), '4건');
    assert.strictEqual(await page.locator('text=전체 일지').count(), 0, '통계는 처음엔 접혀 있음');
    assert.strictEqual(await page.locator('text=표시 중').count(), 0, '필터가 없으면 "표시 중" 줄을 따로 안 둠');
  }, { viewport: { width: 390, height: 844 } });

  await test('검색·필터는 목록 보기에서만, 도구 줄([요약][휴지통])은 모든 보기에서 보임', async ({ page }) => {
    await gotoEntries(page);
    for (const v of ['달력', '모아보기', '하이라이트']) {
      await view(page, v).click(); await page.waitForTimeout(300);
      assert.strictEqual(await searchBox(page).count(), 0, v + ': 검색칸이 없어야 함');
      assert.strictEqual(await page.getByRole('button', { name: '필터', exact: true }).count(), 0, v + ': 필터 버튼 없음');
      assert.ok(await summaryBtn(page).isVisible(), v + ': 요약 버튼');
      assert.ok(await page.getByRole('button', { name: /^휴지통/ }).isVisible(), v + ': 휴지통 버튼');
      assert.strictEqual(await page.getByRole('button', { name: '선택', exact: true }).count(), 0, v + ': [선택]은 목록에서만');
    }
    await view(page, '목록').click(); await page.waitForTimeout(300);
    assert.ok(await searchBox(page).isVisible());
  });

  await test('다른 보기에 다녀와도 검색어·필터는 그대로 유지', async ({ page }) => {
    await gotoEntries(page);
    await searchBox(page).fill('zebra'); await settle(page);
    assert.strictEqual(await count(page), '1건 표시 중 (전체 4건)');
    await view(page, '달력').click(); await page.waitForTimeout(300);
    assert.strictEqual(await count(page), '4건', '달력에서는 전체 개수');
    await view(page, '목록').click(); await page.waitForTimeout(300);
    assert.strictEqual(await searchBox(page).inputValue(), 'zebra');
    assert.strictEqual(await count(page), '1건 표시 중 (전체 4건)');
  });

  await test('[요약]: 통계와 주간·월간 요약이 펼쳐지고, 다시 누르면 접힘(연타해도 짝수면 닫힘)', async ({ page }) => {
    await gotoEntries(page);
    const btn = summaryBtn(page);
    assert.strictEqual(await btn.getAttribute('aria-expanded'), 'false');
    await btn.click(); await page.waitForTimeout(300);
    assert.strictEqual(await btn.getAttribute('aria-expanded'), 'true');
    const box = page.getByTestId('entries-summary');
    assert.ok(await box.locator('text=전체 일지').isVisible());
    assert.ok(await box.locator('text=이번 주 요약').isVisible());
    for (let i = 0; i < 6; i++) await btn.click();
    await page.waitForTimeout(300);
    assert.strictEqual(await box.count(), 1, '6번 더 눌러도(짝수) 열린 상태 그대로');
    await btn.click(); await page.waitForTimeout(300);
    assert.strictEqual(await box.count(), 0);
  });

  await test('요약 안의 통계를 누르면 그 조건으로 거른 목록 보기로 이동(모아보기에서 눌러도)', async ({ page }) => {
    await gotoEntries(page);
    await view(page, '모아보기').click(); await page.waitForTimeout(300);
    await summaryBtn(page).click(); await page.waitForTimeout(300);
    await page.getByTestId('entries-summary').getByRole('button', { name: /즐겨찾기/ }).click(); await settle(page);
    assert.ok(await searchBox(page).isVisible(), '목록 보기로 와야 함');
    assert.strictEqual(await count(page), '1건 표시 중 (전체 4건)');
    assert.strictEqual(await page.locator('text=프로젝트B >> visible=true').count(), 1);
    await page.getByTestId('entries-summary').getByRole('button', { name: /전체 일지/ }).click(); await settle(page);
    assert.strictEqual(await count(page), '4건');
  });

  await test('필터 안의 [이번 달]: 켜면 이번 달 일지만, 필터 개수·[필터 초기화]가 나오고 초기화로 풀림', async ({ page }) => {
    await gotoEntries(page);
    await page.getByRole('button', { name: '필터', exact: true }).click();
    const month = page.getByRole('button', { name: '이번 달' });
    assert.strictEqual(await month.getAttribute('aria-pressed'), 'false');
    await month.click(); await settle(page);
    assert.strictEqual(await month.getAttribute('aria-pressed'), 'true');
    assert.strictEqual(await count(page), '3건 표시 중 (전체 4건)');
    assert.strictEqual(await page.locator('text=프로젝트D >> visible=true').count(), 0, '옛 일지는 안 보여야 함');
    assert.ok(await page.getByRole('button', { name: '필터 1', exact: true }).isVisible());
    await page.getByRole('button', { name: '필터 초기화' }).click(); await settle(page);
    assert.strictEqual(await count(page), '4건');
    assert.strictEqual(await month.getAttribute('aria-pressed'), 'false');
    assert.strictEqual(await page.getByRole('button', { name: '필터 초기화' }).count(), 0);
  }, { seed: monthSeed });

  await test('390px: 검색어+필터가 걸려도 가로로 넘치지 않고, [필터 초기화]·[요약]은 40px 이상', async ({ page }) => {
    await gotoEntries(page);
    await searchBox(page).fill('프로젝트');
    await page.getByRole('button', { name: '필터', exact: true }).click();
    await page.getByRole('button', { name: '이번 달' }).click();
    await page.getByRole('button', { name: '즐겨찾기' }).first().click();
    await settle(page);
    const over = await page.evaluate(() => [...document.querySelectorAll('button, input')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map(el => el.textContent || el.placeholder));
    assert.deepStrictEqual(over, [], '화면 밖으로 나간 버튼: ' + over);
    for (const b of [page.getByRole('button', { name: '필터 초기화' }), summaryBtn(page)]) {
      const r = await b.boundingBox(); assert.ok(r.height >= 40, '높이 ' + r.height);
    }
    // 개수·요약·선택·휴지통이 한 줄(두 줄로 밀리면 첫 일지가 그만큼 내려감)
    const yc = await top(page.getByTestId('entries-count')), yt = await top(page.getByRole('button', { name: /^휴지통/ }));
    assert.ok(Math.abs(yc - yt) < 16, JSON.stringify({ yc, yt }));
  }, { viewport: { width: 390, height: 844 }, seed: monthSeed });

  await test('휴지통 보기: 보기 전환·검색 없이 [목록으로]만, 돌아오면 원래 보기', async ({ page }) => {
    await gotoEntries(page);
    await view(page, '달력').click(); await page.waitForTimeout(300);
    await page.getByRole('button', { name: /^휴지통/ }).click(); await page.waitForTimeout(300);
    assert.strictEqual(await view(page, '달력').count(), 0);
    assert.strictEqual(await searchBox(page).count(), 0);
    assert.strictEqual(await summaryBtn(page).count(), 0, '휴지통에서는 요약 없음');
    assert.ok(await page.locator('text=휴지통 1건').isVisible());
    await page.getByRole('button', { name: '목록으로' }).click(); await page.waitForTimeout(300);
    assert.ok(await page.locator('text=2026년').count() + await page.getByRole('button', { name: '이전 달' }).count() >= 1, '달력 보기로 돌아옴');
  });

  await test('일지가 하나도 없으면 도구 줄 없이 빈 안내와 [첫 일지 작성하기]', async ({ page }) => {
    await gotoEntries(page);
    assert.strictEqual(await page.getByTestId('entries-count').count(), 0);
    assert.ok(await page.getByRole('button', { name: /첫 일지 작성하기/ }).isVisible());
    assert.ok(await view(page, '목록').isVisible());
  }, { seed: () => { const d = seed(); d['data/entries.json'] = []; return d; } });

  await test('다크 모드에서도 같은 배치(오류 없음)', async ({ page }) => {
    await gotoEntries(page);
    await summaryBtn(page).click(); await page.waitForTimeout(300);
    assert.ok(await page.getByTestId('entries-summary').isVisible());
  }, { theme: 'dark', viewport: { width: 390, height: 844 } });

  summary();
})();
