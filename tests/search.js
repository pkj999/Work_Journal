// 기억할 것 → 업무일지 > 모아보기 > 기타 폴더로 이동, 헤더 통합 검색(기억할 것 먼저 → 프로젝트 → 일지 → 빠른 기록)
const { test, summary, assert, gotoEntries, gotoTodos, gotoQuick, gotoMemos, settle, seed } = require('./lib');

const day = 86400000, now = Date.now();
const Y = new Date().getFullYear();
const M = (id, text, tags, ago) => ({ id, text, tags, createdAt: now - ago, updatedAt: now - ago });
const scenario = () => {
  const d = seed();
  d['data/memos.json'] = [M('m1', '지게차 구역 출입 전 무전 확인\n둘째 줄 메모 내용', ['안전'], 1000), M('m2', '가공정 온도 상한 180도', ['A제품'], 2000), M('m3', '사내 PLM 접속 주소는 설정 문서 참고', [], 3000)];
  d['data/project-groups.json'] = [{ id: 'g1', name: '도면', createdAt: 1 }];
  d['data/projects.json'] = [
    { id: 'pa', name: '지게차 동선 개선', purpose: '안전 통로 확보', status: '진행중', deadline: null, createdAt: 1, updatedAt: 1 },
    { id: 'pd', name: '표준화 도면', purpose: '도면 통일', result: '온도 기준 반영', status: '완료', completedAt: `${Y}-02-01`, groupId: 'g1', deadline: null, createdAt: 1, updatedAt: 1 },
    { id: 'px', name: '폐기된 것', status: '폐기', completedAt: `${Y}-01-01`, deadline: null, createdAt: 1, updatedAt: 1 },
  ];
  d['data/entries.json'] = [
    ...d['data/entries.json'],
    { id: 'se1', date: '2026-10-01', title: '지게차 점검', category: '개발', importance: '중', bullets: ['무전기 배터리 교체'], overview: '', problem: '', solution: '', lesson: '', tags: [], links: [], images: [], createdAt: 1, updatedAt: 1 },
    { id: 'se2', date: '2026-10-02', title: '휴지통 지게차', category: '개발', importance: '중', bullets: [], overview: '', problem: '', solution: '', lesson: '', tags: [], links: [], images: [], createdAt: 1, updatedAt: 1, deleted: true, deletedAt: now },
  ];
  d['data/quick-notes.json'] = [...d['data/quick-notes.json'], { id: 'sq1', text: '지게차 후진 경보음 작음', imageRefs: [], processed: false, linkedEntryId: null, createdAt: now - 3600e3 }];
  return d;
};
const openSearch = async page => { await page.getByRole('button', { name: '통합 검색' }).click(); await page.waitForTimeout(300); };
const type = async (page, q) => { await page.getByLabel('통합 검색어').fill(q); await page.waitForTimeout(200); };
const results = page => page.getByTestId('search-results');

(async () => {
  console.log('\n[기억할 것 → 기타 폴더]');

  await test('할 일 탭에는 할 일만, 기억할 것 칸(전환 버튼)이 없음', async ({ page }) => {
    await gotoTodos(page);
    assert.strictEqual(await page.getByRole('button', { name: /기억할 것/ }).count(), 0);
    assert.ok(await page.getByPlaceholder(/할 일/).count() >= 1);
  }, { seed: scenario });

  await test('업무일지 > 모아보기의 폴더 줄: 연도 → "기타 · 기억할 것" → 폐기 순, 개수 표시', async ({ page }) => {
    await gotoEntries(page); await page.getByRole('button', { name: '모아보기' }).click(); await page.waitForTimeout(300);
    const t = (await page.getByTestId('archive-folder').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim());
    assert.deepStrictEqual(t, [`${Y}년 1`, '기타 · 기억할 것 3', '폐기 1']);
  }, { seed: scenario });

  await test('기타 폴더를 열면 지금의 기억할 것 화면 그대로(입력칸·목록·태그 검색), 추가하면 저장됨', async ({ page, fake }) => {
    await gotoMemos(page);
    const panel = page.getByTestId('archive-panel');
    assert.ok((await panel.innerText()).includes('지게차 구역 출입 전 무전 확인'));
    assert.strictEqual(await panel.locator('[aria-label="기억할 것 삭제"]').count(), 3);
    const box = panel.locator('textarea, input').first();
    await box.fill('새로 기억할 것');
    await box.press('Enter'); await settle(page);
    if (!fake.get('data/memos.json').some(m => m.text === '새로 기억할 것')) { await panel.getByRole('button', { name: /추가|저장/ }).first().click(); await settle(page); }
    assert.ok(fake.get('data/memos.json').some(m => m.text === '새로 기억할 것'));
  }, { seed: scenario });

  await test('일지·프로젝트가 하나도 없어도 기타 폴더로 기억할 것을 쓸 수 있음', async ({ page }) => {
    await gotoEntries(page); await page.getByRole('button', { name: '모아보기' }).click(); await page.waitForTimeout(300);
    assert.ok(await page.locator('text=아직 모아볼 일지가 없어요.').count() === 1);
    await page.getByTestId('archive-folder').filter({ hasText: '기억할 것' }).click();
    assert.ok(await page.locator('text=아직 기억할 것이 없어요.').count() === 1);
  }, { seed: () => { const d = seed(); d['data/entries.json'] = []; d['data/memos.json'] = []; return d; } });

  console.log('\n[통합 검색]');

  await test('헤더 [통합 검색] → 검색창에 바로 커서, 빈 상태 안내', async ({ page }) => {
    await gotoQuick(page);
    await openSearch(page);
    assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), '통합 검색어');
    assert.ok((await results(page).innerText()).includes('기억할 것을 먼저'));
  }, { seed: scenario });

  await test('검색 결과 순서: 기억할 것 → 프로젝트 → 일지 → 빠른 기록, 기억할 것은 전체 내용(여러 줄)과 태그를 그 자리에서 보여줌', async ({ page }) => {
    await openSearch(page); await type(page, '지게차');
    const t = (await results(page).innerText());
    const pos = ['기억할 것 ·', '프로젝트 ·', '일지 ·', '빠른 기록 ·'].map(h => t.indexOf(h));
    assert.ok(pos.every(x => x >= 0) && pos.every((x, i) => i === 0 || x > pos[i - 1]), JSON.stringify(pos) + t);
    const memo = await page.getByTestId('search-memo').first().innerText();
    assert.ok(memo.includes('둘째 줄 메모 내용') && memo.includes('#안전'), memo);
    assert.ok(await page.getByTestId('search-memo').first().locator('mark').count() >= 1, '검색어 표시');
  }, { seed: scenario });

  await test('여러 단어는 모두 들어간 것만(AND), 태그로도 찾음, 휴지통 일지는 안 나옴', async ({ page }) => {
    await openSearch(page); await type(page, '지게차 무전');
    assert.strictEqual(await page.getByTestId('search-memo').count(), 1);
    assert.strictEqual(await page.getByTestId('search-entry').count(), 1, '불릿의 "무전기"로 일지 1건');
    await type(page, 'a제품');
    assert.ok((await page.getByTestId('search-memo').innerText()).includes('가공정 온도'));
    await type(page, '휴지통 지게차');
    assert.strictEqual(await page.getByTestId('search-entry').count(), 0);
  }, { seed: scenario });

  await test('결과가 없으면 "찾는 내용이 없어요."', async ({ page }) => {
    await openSearch(page); await type(page, '없는단어조합');
    assert.ok((await results(page).innerText()).includes('찾는 내용이 없어요.'));
  }, { seed: scenario });

  await test('프로젝트를 누르면 업무일지 > 모아보기로 가서 그 프로젝트 상세가 열림(지난 프로젝트면 폴더도 열림)', async ({ page }) => {
    await gotoQuick(page);
    await openSearch(page); await type(page, '온도 기준');
    await page.getByTestId('search-project').filter({ hasText: '표준화 도면' }).click(); await page.waitForTimeout(500);
    assert.strictEqual(await page.getByRole('dialog', { name: '통합 검색' }).count(), 0, '검색창은 닫힘');
    assert.strictEqual(await page.getByTestId('project-detail').count(), 1);
    assert.strictEqual(await page.getByLabel('프로젝트 이름').inputValue(), '표준화 도면');
    assert.ok(await page.getByTestId('archive-folder').filter({ hasText: `${Y}년` }).getAttribute('aria-expanded') === 'true');
  }, { seed: scenario });

  await test('일지를 누르면 일지 미리보기, 빠른 기록을 누르면 빠른 기록 미리보기가 뜸', async ({ page }) => {
    await openSearch(page); await type(page, '무전기');
    await page.getByTestId('search-entry').first().click(); await page.waitForTimeout(400);
    assert.ok(await page.locator('text=무전기 배터리 교체').count() >= 1);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await openSearch(page); await type(page, '경보음');
    await page.getByTestId('search-note').first().click(); await page.waitForTimeout(400);
    assert.ok(await page.getByTestId('note-stamp').count() >= 1);
  }, { seed: scenario });

  await test('/ 키로 열리고(입력칸에 쓰는 중에는 안 열림) Esc로 닫힘, Ctrl+K로도 열림', async ({ page }) => {
    await gotoQuick(page);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('/'); await page.waitForTimeout(300);
    assert.strictEqual(await page.getByRole('dialog', { name: '통합 검색' }).count(), 1);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    assert.strictEqual(await page.getByRole('dialog', { name: '통합 검색' }).count(), 0);
    await page.getByPlaceholder('보고 들은 걸 바로 적어두세요…').click();
    await page.keyboard.type('a/b'); await page.waitForTimeout(200);
    assert.strictEqual(await page.getByRole('dialog', { name: '통합 검색' }).count(), 0, '입력 중 /는 글자');
    assert.strictEqual(await page.getByPlaceholder('보고 들은 걸 바로 적어두세요…').inputValue(), 'a/b');
    await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
    assert.strictEqual(await page.getByRole('dialog', { name: '통합 검색' }).count(), 1);
  }, { seed: scenario });

  await test('결과가 많으면 앞의 8건만 보이고 "위 8건만 보여요" 안내', async ({ page }) => {
    await openSearch(page); await type(page, '반복');
    assert.strictEqual(await page.getByTestId('search-memo').count(), 8);
    assert.ok((await results(page).innerText()).includes('12 (위 8건만 보여요)'));
  }, { seed: () => { const d = seed(); d['data/memos.json'] = Array.from({ length: 12 }, (_, i) => M('r' + i, '반복 메모 ' + i, [], i * 1000)); return d; } });

  await test('모바일(390px): 검색창이 화면 안에 들어오고 가로 스크롤 없음', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openSearch(page); await type(page, '지게차'); await page.waitForTimeout(300);
    const b = await page.getByRole('dialog', { name: '통합 검색' }).locator('> div').last().boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b));
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    assert.ok(w.sw <= w.cw);
  }, { seed: scenario });

  summary();
})();
