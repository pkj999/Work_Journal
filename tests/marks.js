// 표시 방법 일원화(ver.56): 중요도(상/중/하) 입력·표시를 빼고 즐겨찾기(★)만 남김.
// 저장된 중요도 값은 지우지 않고(수정해도 그대로), 예전에 '상'으로 저장한 일지는 하이라이트에 계속 나옴
const { test, summary, assert, gotoEntries, settle, seed } = require('./lib');

const openNew = async page => { await gotoEntries(page); await page.getByRole('button', { name: '새 일지 작성' }).click(); await page.waitForTimeout(500); };
const save = async page => { await page.getByRole('button', { name: '저장', exact: true }).click(); await settle(page); };
const entries = fake => fake.get('data/entries.json');
const view = (page, name) => page.getByRole('button', { name, exact: true });
// 기본 seed: e1 중요도 상·즐겨찾기 아님 / e2 즐겨찾기 / e3·e4 둘 다 아님

(async () => {
  console.log('표시 방법: 즐겨찾기만');

  await test('작성 폼에 중요도 칸이 없고, 새 일지는 호환용 값(중)으로 저장', async ({ page, fake }) => {
    await openNew(page);
    assert.strictEqual(await page.locator('form').getByText('중요도', { exact: true }).count(), 0);
    await page.getByPlaceholder('예: ○○ 설비 트러블슈팅 대응').fill('새 일지 중요도 확인');
    await save(page);
    const e = entries(fake).find(x => x.title === '새 일지 중요도 확인');
    assert.ok(e, '저장돼야 함');
    assert.strictEqual(e.importance, '중');
  });

  await test('예전에 "상"으로 저장한 일지를 수정해도 중요도 값은 그대로 남음', async ({ page, fake }) => {
    await gotoEntries(page);
    await page.locator('[aria-label="일지 수정"]').nth(1).click(); await page.waitForTimeout(500); // 목록 2번째 = 프로젝트A(즐겨찾기가 먼저 옴)
    const title = page.getByPlaceholder('예: ○○ 설비 트러블슈팅 대응');
    assert.strictEqual(await title.inputValue(), '프로젝트A');
    await title.fill('프로젝트A 고침');
    await page.getByRole('button', { name: '수정 저장' }).click(); await settle(page);
    const e = entries(fake).find(x => x.id === 'e1');
    assert.strictEqual(e.title, '프로젝트A 고침');
    assert.strictEqual(e.importance, '상');
  });

  await test('카드·필터·선택 모드에 중요도가 안 보임', async ({ page }) => {
    await gotoEntries(page);
    assert.strictEqual(await page.locator('[title^="중요도"]').count(), 0, '카드의 중요도 막대');
    await page.getByRole('button', { name: '필터', exact: true }).click(); await page.waitForTimeout(300);
    assert.strictEqual(await page.locator('option', { hasText: '전체 중요도' }).count(), 0);
    await page.getByRole('button', { name: '선택', exact: true }).click(); await page.waitForTimeout(300);
    assert.strictEqual(await page.locator('select[aria-label="중요도 변경"]').count(), 0);
  });

  await test('요약 통계: 전체·이번 달·즐겨찾기 3칸, 즐겨찾기를 누르면 ★ 일지만(달력 보기에서 눌러도 목록으로)', async ({ page }) => {
    await gotoEntries(page);
    await view(page, '달력').click(); await page.waitForTimeout(300);
    await page.getByRole('button', { name: /^요약/ }).click(); await page.waitForTimeout(300);
    const box = page.getByTestId('entries-summary');
    assert.strictEqual(await box.locator('text=/중요도/').count(), 0);
    const fav = box.getByRole('button', { name: /즐겨찾기/ });
    assert.strictEqual((await fav.innerText()).replace(/\s+/g, ' ').trim(), '1 즐겨찾기');
    await fav.click(); await settle(page);
    assert.strictEqual((await page.getByTestId('entries-count').innerText()).trim(), '1건 표시 중 (전체 4건)');
    assert.ok(await page.getByRole('button', { name: '즐겨찾기 해제' }).first().isVisible(), '★ 일지가 보여야 함');
  });

  await test('하이라이트: ★ 일지와 예전 "상" 일지가 같이 나오고, ★를 끄면 그 일지는 빠짐', async ({ page, fake }) => {
    await gotoEntries(page);
    await view(page, '하이라이트').click(); await page.waitForTimeout(400);
    assert.ok(await page.locator('text=즐겨찾기(★)한 일지를 모아서').isVisible());
    const titles = async () => (await page.locator('[aria-label="일지 수정"]').count());
    assert.strictEqual(await titles(), 2, '프로젝트B(★) + 프로젝트A(예전 상)');
    await page.getByRole('button', { name: '즐겨찾기 해제' }).first().click(); await settle(page);
    assert.strictEqual(entries(fake).find(x => x.id === 'e2').favorite, false);
    assert.strictEqual(await titles(), 1, '★를 끈 프로젝트B는 빠짐');
  });

  await test('하이라이트에서 ★ 저장 실패: 안내+다시 시도, 화면은 그대로', async ({ page, fake }) => {
    await gotoEntries(page);
    await view(page, '하이라이트').click(); await page.waitForTimeout(400);
    fake.failNext.push({ path: 'data/entries.json', status: 500 });
    await page.getByRole('button', { name: '즐겨찾기 해제' }).first().click(); await settle(page);
    assert.ok(await page.locator('text=저장 실패').count() >= 1);
    assert.ok(await page.getByRole('button', { name: '다시 시도' }).isVisible());
    assert.strictEqual(await page.locator('[aria-label="일지 수정"]').count(), 2, '실패하면 그대로 남음');
    await page.getByRole('button', { name: '다시 시도' }).click(); await settle(page);
    assert.strictEqual(entries(fake).find(x => x.id === 'e2').favorite, false);
  }, { allowErrors: true });

  await test('★ 하나도 없고 예전 "상"도 없으면 하이라이트에 안내 문구', async ({ page }) => {
    await gotoEntries(page);
    await view(page, '하이라이트').click(); await page.waitForTimeout(400);
    assert.ok(await page.locator('text=즐겨찾기한 일지가 없어요').isVisible());
  }, { seed: () => { const d = seed(); d['data/entries.json'].forEach(e => { e.favorite = false; e.importance = '중'; }); return d; } });

  await test('JSON 백업에는 중요도 값이 그대로 들어감(데이터는 안 지움)', async ({ page }) => {
    await page.locator('nav button, button').filter({ hasText: '설정' }).last().click(); await page.waitForTimeout(400);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /JSON/ }).first().click()]);
    const data = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    assert.strictEqual(data.entries.find(e => e.id === 'e1').importance, '상');
  });

  summary();
})();
