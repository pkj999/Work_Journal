// 작성 폼 줄이기(ver.61): 처음엔 날짜·프로젝트·업무명·태그·한 일·내용·사진만, 나머지(문제·해결·배운 점, 참고 링크, 카테고리, 자료 경로)는 [더보기] 한 줄 안에
const { test, summary, assert, gotoEntries, settle, seed } = require('./lib');

const form = page => page.locator('form').first();
const toggle = page => page.getByTestId('form-extra-toggle');
const sum = page => page.getByTestId('form-extra-summary');
const isOpen = async page => (await toggle(page).getAttribute('aria-expanded')) === 'true';
const TITLE = '예: ○○ 설비 트러블슈팅 대응';
const PROB = 'textarea[placeholder="어떤 문제가 있었나요?"]';
const openNew = async page => { await gotoEntries(page); await page.getByRole('button', { name: '새 일지 작성' }).click(); await page.waitForTimeout(500); };
const openEdit = async (page, title) => { await gotoEntries(page); await page.getByPlaceholder('업무명, 내용, 문제해결, 태그 검색…').fill(title); await page.waitForTimeout(400); await page.locator('[aria-label="일지 수정"]').first().click(); await page.waitForTimeout(500); };
const withExtras = () => {
  const d = seed(); const E = d['data/entries.json'];
  E[1].links = [{ label: '사양서', url: 'https://example.com/spec' }]; E[1].problem = ''; E[1].solution = ''; // 프로젝트B: 링크만
  E[2].dataPath = '\\\\서버\\자료';                                      // 프로젝트C: 자료 경로만
  return d;
};

(async () => {
  console.log('\n[작성 폼: 처음 보이는 칸]');

  await test('새 일지: 날짜·프로젝트·업무명·태그·한 일·내용·사진은 보이고, 문제·링크·카테고리·자료 경로는 [더보기] 안에 접힘', async ({ page }) => {
    await openNew(page);
    const f = form(page);
    assert.ok(await f.locator('input[type=date]').isVisible(), '날짜');
    assert.ok(await f.getByPlaceholder(TITLE).isVisible(), '업무명');
    assert.ok(await f.getByPlaceholder('예: A제품, 가공정').isVisible(), '태그');
    assert.ok(await f.getByPlaceholder('한 일을 입력하세요').first().isVisible(), '한 일');
    assert.ok(await f.getByPlaceholder('예: 사외에서 접수된 불량 건, ○○팀 요청으로 시작됨 등').isVisible(), '내용');
    assert.strictEqual(await f.locator('input[type=file][accept="image/*"]').count(), 1, '사진 칸');
    assert.ok(await f.getByText('사진', { exact: true }).isVisible());
    assert.strictEqual(await isOpen(page), false);
    assert.strictEqual(await f.locator(PROB).count(), 0, '문제 칸 접힘');
    assert.strictEqual(await f.getByRole('button', { name: '링크 추가' }).count(), 0, '링크 접힘');
    assert.strictEqual(await f.locator('select').filter({ has: page.locator('option', { hasText: '기타' }) }).count(), 0, '카테고리 접힘');
    assert.strictEqual(await f.getByPlaceholder('예: \\\\나스서버\\폴더\\파일명.jpg').count(), 0, '자료 경로 접힘');
    const t = (await toggle(page).innerText()).replace(/\s+/g, ' ');
    assert.ok(/더보기/.test(t) && /문제·해결·배운 점/.test(t) && /참고 링크/.test(t) && /카테고리 기타/.test(t), t);
  });

  await test('[더보기]를 펼치면 네 가지가 모두 나오고, 접어도 쓴 내용이 요약 줄에 보임', async ({ page }) => {
    await openNew(page);
    await toggle(page).click();
    const f = form(page);
    assert.strictEqual(await f.locator(PROB).count(), 1);
    assert.ok(await f.getByRole('button', { name: '링크 추가' }).isVisible());
    await f.locator(PROB).fill('장비 멈춤');
    await f.getByRole('button', { name: '링크 추가' }).click();
    await f.locator('input[type=url]').first().fill('https://example.com/a');
    await f.getByPlaceholder('예: \\\\나스서버\\폴더\\파일명.jpg').fill('\\\\s\\d');
    await toggle(page).click();
    const s = await sum(page).innerText();
    assert.ok(s.includes('문제 있음') && s.includes('링크 1') && s.includes('자료 경로 있음'), s);
  });

  await test('[더보기] 안에서 쓴 링크·문제가 그대로 저장됨', async ({ page, fake }) => {
    await openNew(page);
    await form(page).getByPlaceholder(TITLE).fill('더보기 저장 확인');
    await toggle(page).click();
    await form(page).locator(PROB).fill('문제 내용');
    await form(page).getByRole('button', { name: '링크 추가' }).click();
    await form(page).locator('input[type=url]').first().fill('https://example.com/b');
    await page.getByRole('button', { name: '저장', exact: true }).click(); await settle(page);
    const e = fake.get('data/entries.json').find(x => x.title === '더보기 저장 확인');
    assert.strictEqual(e.problem, '문제 내용');
    assert.deepStrictEqual(e.links, [{ label: '', url: 'https://example.com/b' }]);
  });

  await test('연타(5번): 마지막 상태(열림)가 맞고 칸이 한 벌만', async ({ page }) => {
    await openNew(page);
    for (let i = 0; i < 5; i++) await toggle(page).click();
    assert.strictEqual(await isOpen(page), true);
    assert.strictEqual(await form(page).locator(PROB).count(), 1);
  });

  console.log('\n[작성 폼: 수정으로 열 때]');

  await test('링크만 있는 일지를 수정으로 열면 펼친 채로(쓴 내용이 숨지 않음)', async ({ page }) => {
    await openEdit(page, '프로젝트B');
    assert.strictEqual(await isOpen(page), true);
    assert.strictEqual(await form(page).locator('input[type=url]').first().inputValue(), 'https://example.com/spec');
  }, { seed: withExtras });

  await test('자료 경로만 있는 일지도 펼친 채로 열림', async ({ page }) => {
    await openEdit(page, '프로젝트C');
    assert.strictEqual(await isOpen(page), true);
  }, { seed: withExtras });

  await test('더보기에 쓴 게 없는 일지는 접힌 채로, 손대지 않고 저장하면 데이터가 그대로', async ({ page, fake }) => {
    const before = JSON.parse(JSON.stringify(fake.get('data/entries.json').find(x => x.id === 'e4')));
    await openEdit(page, '프로젝트D');
    assert.strictEqual(await isOpen(page), false);
    await page.getByRole('button', { name: '수정 저장' }).click(); await settle(page);
    const after = fake.get('data/entries.json').find(x => x.id === 'e4');
    for (const k of ['title', 'category', 'problem', 'solution', 'lesson', 'links', 'dataPath', 'tags', 'bullets', 'overview', 'importance']) assert.deepStrictEqual(after[k] ?? '', before[k] ?? '', k); // 없던 칸은 빈 값으로 저장됨(예전부터 같음)
  });

  await test('저장 서버 오류(500): 폼이 그대로 열려 있고 [더보기]에 쓴 내용·펼침 상태 유지', async ({ page, fake }) => {
    await openNew(page);
    await form(page).getByPlaceholder(TITLE).fill('실패할 일지');
    await toggle(page).click();
    await form(page).locator(PROB).fill('남아야 할 문제');
    fake.failNext.push({ path: 'data/entries.json', status: 500 });
    await page.getByRole('button', { name: '저장', exact: true }).click(); await settle(page);
    assert.ok(await form(page).isVisible(), '폼 유지');
    assert.strictEqual(await isOpen(page), true);
    assert.strictEqual(await form(page).locator(PROB).inputValue(), '남아야 할 문제');
  }, { allowErrors: true });

  console.log('\n[작성 폼: 폰 390px·다크]');

  for (const theme of ['light', 'dark']) {
    await test(`폰 390px(${theme}): 폼 높이가 줄고(900px 이하), [더보기] 줄 40px 이상·화면 안, 글자 11px 이상, 가로 넘침 없음`, async ({ page }) => {
      await openNew(page);
      const h = await page.locator('form .overflow-y-auto').first().evaluate(el => el.scrollHeight);
      assert.ok(h <= 900, '폼 높이 ' + h);
      await toggle(page).scrollIntoViewIfNeeded();
      const b = await toggle(page).boundingBox();
      assert.ok(b.height >= 40 && b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b));
      const fs = await toggle(page).evaluate(el => [el, ...el.querySelectorAll('*')].filter(n => [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).map(n => parseFloat(getComputedStyle(n).fontSize)));
      assert.ok(Math.min(...fs) >= 11, fs.join(','));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    }, { viewport: { width: 390, height: 844 }, theme });
  }

  summary();
})();
