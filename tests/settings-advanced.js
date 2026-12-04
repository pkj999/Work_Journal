// 설정 정리(ver.58): 자주 안 쓰는 것(엑셀 가져오기·저장소 사용량·저장소 교체)은 접힌 [고급] 칸 안으로, 할 일 알림 권한 요청은 없앰
const { test, summary, assert, goTab, settle, seed } = require('./lib');

const ARCH = { archives: [{ owner: 'o', repo: 'r-old', branch: 'main', label: '옛날', archivedAt: 1 }] };
const adv = page => page.getByTestId('settings-advanced');
const usageReqs = page => { const list = []; page.on('request', r => { if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(r.url())) list.push(r.url()); }); return list; };
const mkXlsx = rows => { const XLSX = require('xlsx'); const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.json_to_sheet(rows), '업무일지'); return Buffer.from(XLSX.write(w, { type: 'buffer', bookType: 'xlsx' })); };

(async () => {
  console.log('\n[설정: 접힌 [고급] 칸]');

  await test('처음엔 [고급]이 접혀 있음: 엑셀 가져오기·저장소 용량·저장소 교체가 안 보이고, 내보내기·백업 불러오기는 그대로 보임', async ({ page }) => {
    await goTab(page, '설정');
    assert.strictEqual(await adv(page).getAttribute('aria-expanded'), 'false');
    assert.strictEqual(await page.locator('input[type=file][accept=".xlsx"]').count(), 0, '엑셀 가져오기 숨김');
    assert.strictEqual(await page.locator('text=데이터 저장소 용량').count(), 0, '용량 숨김');
    assert.strictEqual(await page.locator('text=데이터 저장소 관리').count(), 0, '저장소 교체 숨김');
    assert.ok(await page.getByRole('button', { name: /엑셀\(\.xlsx\)/ }).isVisible(), '엑셀 내보내기는 보임');
    assert.strictEqual(await page.locator('input[type=file][accept=".json"]').count(), 1, '백업 불러오기는 보임');
    const label = (await adv(page).innerText()).replace(/\s+/g, ' ');
    assert.ok(/고급/.test(label) && /엑셀 가져오기/.test(label) && /사용량/.test(label) && /교체/.test(label), label);
  });

  await test('[고급]을 열면 세 칸이 나오고 aria-expanded=true, 다시 누르면 닫힘', async ({ page }) => {
    await goTab(page, '설정');
    await adv(page).click(); await settle(page);
    assert.strictEqual(await adv(page).getAttribute('aria-expanded'), 'true');
    assert.strictEqual(await page.locator('input[type=file][accept=".xlsx"]').count(), 1);
    assert.ok(await page.getByRole('button', { name: '엑셀 파일에서 가져오기' }).isVisible());
    assert.ok(await page.locator('text=데이터 저장소 용량').isVisible());
    assert.ok(await page.locator('text=데이터 저장소 관리').isVisible());
    await adv(page).click(); await settle(page);
    assert.strictEqual(await adv(page).getAttribute('aria-expanded'), 'false');
    assert.strictEqual(await page.locator('text=데이터 저장소 용량').count(), 0);
  });

  await test('저장소 용량 조회는 [고급]을 열 때만 함(설정 탭만 열면 조회 안 함)', async ({ page }) => {
    const reqs = usageReqs(page);
    await goTab(page, '설정'); await settle(page);
    assert.strictEqual(reqs.length, 0, '닫혀 있을 땐 조회 0번');
    await adv(page).click(); await settle(page);
    assert.strictEqual(reqs.length, 1, '열면 1번');
    assert.ok(await page.locator('text=/MB/').first().isVisible(), '용량 숫자 표시');
  });

  await test('연타(5번 빠르게): 마지막 상태(열림)가 맞고, 오류 없음', async ({ page }) => {
    await goTab(page, '설정');
    for (let i = 0; i < 5; i++) await adv(page).click();
    await settle(page);
    assert.strictEqual(await adv(page).getAttribute('aria-expanded'), 'true');
    assert.strictEqual(await page.locator('text=데이터 저장소 용량').count(), 1, '용량 칸 하나만');
  });

  await test('다른 탭에 갔다 오면 [고급]은 열린 그대로(같은 실행 안에서는 기억)', async ({ page }) => {
    await goTab(page, '설정');
    await adv(page).click(); await settle(page);
    await goTab(page, '업무일지'); await goTab(page, '설정');
    assert.strictEqual(await adv(page).getAttribute('aria-expanded'), 'true');
  });

  await test('[고급] 안에서 엑셀 가져오기가 실제로 저장됨', async ({ page, fake }) => {
    await goTab(page, '설정');
    await adv(page).click(); await settle(page);
    const before = fake.get('data/entries.json').length;
    await page.locator('input[type=file][accept=".xlsx"]').setInputFiles({ name: 'a.xlsx', mimeType: 'application/octet-stream', buffer: mkXlsx([{ 날짜: '2026-09-03', 프로젝트: '', 업무명: '고급에서 가져온 업무', 내용: '본문' }]) });
    await settle(page); await settle(page);
    const es = fake.get('data/entries.json');
    assert.strictEqual(es.length, before + 1);
    assert.ok(es.find(e => e.title === '고급에서 가져온 업무'));
  });

  await test('용량 조회가 서버 오류여도 화면이 깨지지 않고 오류 문구만 보임', async ({ page }) => {
    await page.route(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+$/, r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }));
    await goTab(page, '설정');
    await adv(page).click(); await settle(page);
    assert.ok(await page.locator('text=데이터 저장소 용량').isVisible());
    assert.ok(await page.getByRole('button', { name: '엑셀 파일에서 가져오기' }).isVisible(), '다른 칸은 그대로');
  }, { allowErrors: true });

  console.log('\n[설정: 보관 저장소가 이미 있을 때]');

  await test('보관 저장소가 있으면 저장소 관리는 [데이터 관리]에 바로 보이고, [고급] 안에는 중복으로 안 나옴', async ({ page }) => {
    await goTab(page, '설정');
    assert.ok(await page.locator('text=데이터 저장소 관리 (보관 1개)').isVisible(), '바로 보임');
    const label = (await adv(page).innerText()).replace(/\s+/g, ' ');
    assert.ok(!/교체/.test(label), '고급 설명에서 교체 빠짐: ' + label);
    await adv(page).click(); await settle(page);
    assert.strictEqual(await page.locator('text=데이터 저장소 관리').count(), 1, '한 번만');
  }, { cfg: ARCH });

  console.log('\n[설정: 할 일 알림 권한 요청 없앰]');

  await test('설정에 "할 일 알림"·"권한 요청" 버튼이 없고, 마감 지난 할 일이 있어도 브라우저 알림을 만들지 않음', async ({ page }) => {
    await page.addInitScript(() => { window.__notes = 0; window.Notification = function () { window.__notes++; }; window.Notification.permission = 'granted'; window.Notification.requestPermission = async () => 'granted'; });
    await page.reload(); await page.waitForTimeout(1200);
    await goTab(page, '설정');
    const body = await page.locator('body').innerText();
    assert.ok(!/할 일 알림/.test(body) && !/권한 요청/.test(body), '알림 칸 없음');
    await goTab(page, '할 일'); await settle(page); await goTab(page, '설정'); await settle(page);
    assert.strictEqual(await page.evaluate(() => window.__notes), 0);
  }, { seed: () => { const d = seed(); d['data/todos.json'] = [{ id: 't1', text: '마감 지난 일', done: false, due: '2026-01-01', createdAt: 1, updatedAt: 1 }]; return d; } });

  console.log('\n[설정: 폰 390px·다크]');

  for (const theme of ['light', 'dark']) {
    await test(`폰 390px(${theme}): [고급] 버튼 40px 이상, 글자 11px 이상, 연 칸이 화면 밖으로 안 나감`, async ({ page }) => {
      await goTab(page, '설정');
      const box = await adv(page).boundingBox();
      assert.ok(box.height >= 40, '높이 ' + box.height);
      const fs = await adv(page).evaluate(el => [...el.querySelectorAll('*'), el].filter(n => n.childNodes && [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).map(n => parseFloat(getComputedStyle(n).fontSize)));
      assert.ok(Math.min(...fs) >= 11, '글자 ' + fs.join(','));
      await adv(page).click(); await settle(page);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(sw <= 390, '가로 넘침 ' + sw);
      const color = await adv(page).evaluate(el => getComputedStyle(el).color);
      assert.ok(!/rgb\(148, 163, 184\)|rgb\(203, 213, 225\)/.test(color) || theme === 'dark', '라이트에서 slate-400/300 글자 금지: ' + color);
    }, { viewport: { width: 390, height: 844 }, theme });
  }

  summary();
})();
