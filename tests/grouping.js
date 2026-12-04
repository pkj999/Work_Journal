// 묶는 방법 역할 정리(ver.57): 여러 날 업무=프로젝트, 주제 찾기=태그, 종류=카테고리.
// 작성 폼 안내 문구, 카테고리·자료 경로 접기(기본 카테고리 '기타'), 분류는 지난 프로젝트가 있을 때만 보임
const { test, summary, assert, gotoEntries, goTab, settle, seed } = require('./lib');

const TITLE = '예: ○○ 설비 트러블슈팅 대응';
const openNew = async page => { await gotoEntries(page); await page.getByRole('button', { name: '새 일지 작성' }).click(); await page.waitForTimeout(500); };
const toggle = page => page.getByTestId('form-extra-toggle');
const catSelect = page => page.locator('form select').filter({ has: page.locator('option', { hasText: '사내issue' }) });
const pathInput = page => page.getByPlaceholder('예: \\\\나스서버\\폴더\\파일명.jpg');
const entries = fake => fake.get('data/entries.json');
const P = (id, name, status, extra = {}) => ({ id, name, purpose: '', status, deadline: null, createdAt: 1, updatedAt: 1, ...extra });
const withProjects = list => () => { const d = seed(); d['data/projects.json'] = list; return d; };
const groupBox = page => page.locator('text=프로젝트 분류');

(async () => {
  console.log('묶는 방법 역할 정리');

  await test('새 일지: 카테고리·자료 경로는 접혀 있고(접힌 줄에 "카테고리 기타"), 그대로 저장하면 카테고리 기타', async ({ page, fake }) => {
    await openNew(page);
    assert.strictEqual(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.strictEqual(await catSelect(page).count(), 0, '접힌 동안 카테고리 칸 없음');
    assert.strictEqual(await pathInput(page).count(), 0);
    assert.ok((await toggle(page).innerText()).includes('카테고리 기타'));
    await page.getByPlaceholder(TITLE).fill('기본 카테고리 확인');
    await page.getByRole('button', { name: '저장', exact: true }).click(); await settle(page);
    assert.strictEqual(entries(fake).find(e => e.title === '기본 카테고리 확인').category, '기타');
  });

  await test('펼쳐서 카테고리·자료 경로를 넣으면 접어도 요약에 보이고 그대로 저장(연타해도 상태 일관)', async ({ page, fake }) => {
    await openNew(page);
    await page.getByPlaceholder(TITLE).fill('펼쳐서 입력');
    for (let i = 0; i < 4; i++) await toggle(page).click(); // 짝수 번 → 닫힘
    assert.strictEqual(await toggle(page).getAttribute('aria-expanded'), 'false');
    await toggle(page).click();
    await catSelect(page).selectOption('개발');
    await pathInput(page).fill('\\\\서버\\자료');
    await toggle(page).click();
    const t = await toggle(page).innerText();
    assert.ok(t.includes('카테고리 개발') && t.includes('자료 경로 있음'), t);
    await page.getByRole('button', { name: '저장', exact: true }).click(); await settle(page);
    const e = entries(fake).find(x => x.title === '펼쳐서 입력');
    assert.strictEqual(e.category, '개발'); assert.strictEqual(e.dataPath, '\\\\서버\\자료');
  });

  await test('수정: 저장된 카테고리가 접힌 줄에 보이고, 안 건드리면 그대로 저장', async ({ page, fake }) => {
    await gotoEntries(page);
    await page.locator('[aria-label="일지 수정"]').first().click(); await page.waitForTimeout(500); // 프로젝트B(사내issue, 즐겨찾기라 맨 위)
    assert.ok((await toggle(page).innerText()).includes('카테고리 사내issue'));
    await page.getByPlaceholder(TITLE).fill('프로젝트B 고침');
    await page.getByRole('button', { name: '수정 저장' }).click(); await settle(page);
    assert.strictEqual(entries(fake).find(x => x.id === 'e2').category, '사내issue');
  });

  await test('업무명·태그 안내가 역할을 말함(업무명=그날 제목, 여러 날=프로젝트, 태그=주제 찾기)', async ({ page }) => {
    await openNew(page);
    const t = await page.locator('form').innerText();
    assert.ok(t.includes('그날 한 일의 제목이에요'), '업무명 안내');
    assert.ok(t.includes('[프로젝트]에서 골라 묶어요'));
    assert.ok(t.includes('나중에 주제로 찾을 때'), '태그 안내');
    assert.ok(!t.includes('여러 날에 걸친 일을 묶어 볼 때'), '태그가 프로젝트 역할을 말하면 안 됨');
    assert.ok(!t.includes('오타가 나면 다른 프로젝트로'), '옛 업무명 안내');
  });

  await test('390px: 작성 폼이 가로로 넘치지 않고 접기 버튼은 40px 이상', async ({ page }) => {
    await openNew(page);
    await toggle(page).click();
    const over = await page.evaluate(() => [...document.querySelectorAll('form button, form input, form select')].filter(el => { const r = el.getBoundingClientRect(); return r.width && r.right > innerWidth + 0.5; }).length);
    assert.strictEqual(over, 0);
    assert.ok((await toggle(page).boundingBox()).height >= 40);
  }, { viewport: { width: 390, height: 844 } });

  await test('설정: 지난 프로젝트도 분류도 없으면 "프로젝트 분류" 칸을 안 보여줌', async ({ page }) => {
    await goTab(page, '설정');
    assert.strictEqual(await groupBox(page).count(), 0);
  }, { seed: withProjects([P('p1', '진행 중', '진행중')]) });

  await test('설정: 완료한 프로젝트가 있으면 "프로젝트 분류" 칸이 보임', async ({ page }) => {
    await goTab(page, '설정');
    assert.ok(await groupBox(page).first().isVisible());
  }, { seed: withProjects([P('p1', '끝난 일', '완료', { completedAt: '2026-11-01' })]) });

  await test('설정: 분류가 이미 있으면(지난 프로젝트가 없어도) 칸이 보임', async ({ page }) => {
    await goTab(page, '설정');
    assert.ok(await groupBox(page).first().isVisible());
  }, { seed: () => { const d = withProjects([P('p1', '진행 중', '진행중')])(); d['data/project-groups.json'] = [{ id: 'g1', name: '도면', createdAt: 1 }]; return d; } });

  await test('진행 중 프로젝트를 완료로 바꾸면 상세에 분류 고르기가 나타나고, 되돌리면 사라짐', async ({ page, fake }) => {
    await gotoEntries(page);
    await page.getByRole('button', { name: '모아보기', exact: true }).click(); await page.waitForTimeout(300);
    await page.getByTestId('project-card').filter({ hasText: '진행 중' }).click(); await page.waitForTimeout(300);
    assert.strictEqual(await page.getByLabel(/^분류/).count(), 0);
    await page.getByRole('button', { name: '완료', exact: true }).click(); await settle(page);
    assert.strictEqual(fake.get('data/projects.json')[0].status, '완료');
    assert.ok(await page.getByLabel(/^분류/).isVisible(), '완료하면 분류 고르기');
    await page.getByRole('button', { name: '진행중', exact: true }).click(); await settle(page);
    assert.strictEqual(await page.getByLabel(/^분류/).count(), 0, '되돌리면 다시 숨김');
  }, { seed: withProjects([P('p1', '진행 중', '진행중')]) });

  summary();
})();
