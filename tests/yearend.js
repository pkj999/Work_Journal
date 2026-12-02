// 연말 정리 알림: 12월 1일 ~ 1월 31일에 모아보기 맨 위 알림 → 정리 창에서 완료 / 폐기 / 그대로 두기
// 날짜에 따라 달라지는 기능이라 브라우저 시각을 고정해서 확인함(harness의 fixedTime)
const { test, summary, assert, gotoEntries, seed } = require('./lib');

const DEC = '2026-12-10T10:00:00', JAN = '2027-01-15T10:00:00', JUN = '2026-06-10T10:00:00', NOV30 = '2026-11-30T23:00:00', JAN31 = '2027-01-31T20:00:00', FEB1 = '2027-02-01T08:00:00';
const ms = s => new Date(s).getTime();
const P = (id, name, status, created, extra = {}) => ({ id, name, purpose: '', status, deadline: null, createdAt: ms(created), updatedAt: ms(created), ...extra });
const E = (id, date, projectId) => ({ id, date, title: id, category: '개발', importance: '중', bullets: [id + ' 한 일'], overview: '', problem: '', solution: '', lesson: '', tags: [], links: [], images: [], projectId, createdAt: ms(date + 'T09:00:00'), updatedAt: ms(date + 'T09:00:00') });

const scenario = () => {
  const d = seed();
  d['data/projects.json'] = [
    P('r1', '상부전극 개선', '진행중', '2026-03-02T09:00:00'),
    P('r2', '치구 검토', '보류', '2026-05-02T09:00:00'),
    P('r3', '새해 과제', '진행중', '2027-01-05T09:00:00'), // 정리할 해(2026)보다 뒤에 만든 것 → 1월 정리 목록에서 빠짐
    P('c1', '끝난 과제', '완료', '2026-02-02T09:00:00', { completedAt: '2026-08-01' }),
    P('x1', '지운 과제', '진행중', '2026-02-02T09:00:00', { deleted: true }),
  ];
  d['data/entries.json'] = [E('e1', '2026-11-20', 'r1'), E('e2', '2026-04-01', 'r1'), E('e3', '2027-01-08', 'r3')];
  return d;
};
const decSeed = () => { const d = scenario(); d['data/projects.json'] = d['data/projects.json'].filter(p => p.id !== 'r3'); d['data/entries.json'] = d['data/entries.json'].filter(e => e.id !== 'e3'); return d; };
const open = async page => { await gotoEntries(page); await page.getByRole('button', { name: '모아보기' }).click(); await page.waitForTimeout(400); };
const banner = page => page.getByTestId('year-end-banner');
const sheet = page => page.getByRole('dialog', { name: /프로젝트 정리/ });
const yrow = (page, name) => page.getByTestId('year-end-row').filter({ hasText: name });
const proj = (fake, id) => fake.get('data/projects.json').find(x => x.id === id);
const flat = s => s.replace(/\s+/g, ' ').trim();
const openSheet = async page => { await open(page); await banner(page).getByRole('button', { name: '정리하기' }).click(); await sheet(page).waitFor(); };

(async () => {
  console.log('\n[연말 정리: 알림이 뜨는 때]');

  await test('12월: 모아보기 맨 위에 "2026년 정리" 알림(진행중·보류 개수, 완료·삭제한 건 빼고)', async ({ page }) => {
    await open(page);
    const t = flat(await banner(page).innerText());
    assert.ok(t.includes('2026년 정리') && t.includes('아직 끝나지 않은 프로젝트가 2개') && t.includes('(진행중 1 · 보류 1)'), t);
  }, { seed: decSeed, fixedTime: DEC });

  await test('1월: 지난해(2026년) 정리 알림. 올해 새로 만든 프로젝트는 빠짐', async ({ page }) => {
    await open(page);
    const t = flat(await banner(page).innerText());
    assert.ok(t.includes('2026년 정리') && t.includes('2개'), t);
    await banner(page).getByRole('button', { name: '정리하기' }).click();
    const names = await page.getByTestId('year-end-row').allInnerTexts();
    assert.strictEqual(names.length, 2);
    assert.ok(!names.join('|').includes('새해 과제'), names.join('|'));
  }, { seed: scenario, fixedTime: JAN });

  for (const [label, t] of [['6월', JUN], ['11월 30일', NOV30], ['2월 1일', FEB1]]) {
    await test(`정리 기간 밖(${label})에는 알림이 없음`, async ({ page }) => {
      await open(page);
      assert.strictEqual(await banner(page).count(), 0);
      assert.ok(await page.getByTestId('project-card').count() >= 1, '모아보기는 정상');
    }, { seed: scenario, fixedTime: t });
  }

  await test('1월 31일 밤까지는 알림이 뜸', async ({ page }) => {
    await open(page);
    assert.strictEqual(await banner(page).count(), 1);
  }, { seed: scenario, fixedTime: JAN31 });

  await test('정리할 게 없으면(모두 완료) 알림이 없음', async ({ page }) => {
    await open(page);
    assert.strictEqual(await banner(page).count(), 0);
  }, { seed: () => { const d = decSeed(); d['data/projects.json'] = d['data/projects.json'].filter(p => p.status === '완료'); return d; }, fixedTime: DEC });

  console.log('\n[연말 정리: 정리 창]');

  await test('12월에 [완료]: 오늘 날짜로 완료 → "2026년 폴더로 옮겼어요", 결과 한 줄 저장, 알림 개수 줄어듦', async ({ page, fake }) => {
    await openSheet(page);
    const st = flat(await sheet(page).innerText());
    assert.ok(st.includes('마지막 기록 2026.11.20') && st.includes('기록 없음') && st.includes('남은 것 2개'), st);
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(st), 'ISO 날짜 없음');
    await yrow(page, '상부전극 개선').getByRole('button', { name: '완료', exact: true }).click();
    await page.waitForTimeout(600);
    assert.strictEqual(proj(fake, 'r1').status, '완료');
    assert.strictEqual(proj(fake, 'r1').completedAt, '2026-12-10');
    assert.ok(flat(await yrow(page, '상부전극 개선').innerText()).includes('2026년 폴더로 옮겼어요'));
    const input = page.getByRole('textbox', { name: '상부전극 개선 결과' });
    await input.fill('전극 수명 20% 개선');
    await input.press('Enter');
    await page.waitForTimeout(600);
    assert.strictEqual(proj(fake, 'r1').result, '전극 수명 20% 개선');
    assert.ok(flat(await sheet(page).innerText()).includes('남은 것 1개'));
    await sheet(page).getByRole('button', { name: '닫기', exact: true }).click();
    assert.ok(flat(await banner(page).innerText()).includes('1개'));
  }, { seed: decSeed, fixedTime: DEC });

  await test('1월에 [완료]·[폐기]: 지난해 마지막 기록 날짜(없으면 12월 31일)로 저장 → 2026년·폐기 폴더로', async ({ page, fake }) => {
    await openSheet(page);
    await yrow(page, '상부전극 개선').getByRole('button', { name: '완료', exact: true }).click();
    await page.waitForTimeout(500);
    await yrow(page, '치구 검토').getByRole('button', { name: '폐기', exact: true }).click();
    await page.waitForTimeout(600);
    assert.strictEqual(proj(fake, 'r1').completedAt, '2026-11-20');
    assert.strictEqual(proj(fake, 'r2').status, '폐기');
    assert.strictEqual(proj(fake, 'r2').completedAt, '2026-12-31');
    assert.ok(flat(await yrow(page, '치구 검토').innerText()).includes('폐기 폴더로 옮겼어요'));
    assert.strictEqual(await page.getByRole('textbox', { name: '치구 검토 폐기 사유' }).count(), 1);
    assert.ok(flat(await sheet(page).innerText()).includes('모두 정리했어요.'));
    await page.keyboard.press('Escape');
    assert.strictEqual(await sheet(page).count(), 0, 'Esc로 닫힘');
    assert.strictEqual(await banner(page).count(), 0, '다 정리하면 알림이 사라짐');
    const chips = (await page.getByTestId('archive-folder').allInnerTexts()).map(flat);
    assert.ok(chips.includes('2026년 2') && chips.includes('폐기 1'), chips.join('|'));
  }, { seed: scenario, fixedTime: JAN });

  await test('[되돌리기]: 완료·폐기를 원래 상태(보류)로, 완료일도 지움', async ({ page, fake }) => {
    await openSheet(page);
    await yrow(page, '치구 검토').getByRole('button', { name: '폐기', exact: true }).click();
    await page.waitForTimeout(500);
    await yrow(page, '치구 검토').getByRole('button', { name: '되돌리기' }).click();
    await page.waitForTimeout(600);
    assert.strictEqual(proj(fake, 'r2').status, '보류');
    assert.strictEqual(proj(fake, 'r2').completedAt, null);
    assert.strictEqual(await yrow(page, '치구 검토').getByRole('button', { name: '그대로 두기' }).count(), 1, '다시 고를 수 있음');
  }, { seed: decSeed, fixedTime: DEC });

  await test('[그대로 두기]: 저장소는 그대로, 이 기기에 기억해서 다시 열어도 알림 개수에서 빠짐. 되돌리기 가능', async ({ page, fake }) => {
    await openSheet(page);
    const before = fake.puts.length;
    await yrow(page, '치구 검토').getByRole('button', { name: '그대로 두기' }).click();
    await page.waitForTimeout(400);
    assert.strictEqual(fake.puts.length, before, '저장소에 쓰지 않음');
    assert.strictEqual(proj(fake, 'r2').status, '보류');
    assert.ok(flat(await yrow(page, '치구 검토').innerText()).includes('그대로 두기로 했어요.'));
    assert.ok(flat(await sheet(page).innerText()).includes('남은 것 1개'));
    await page.keyboard.press('Escape');
    await page.reload(); await page.waitForTimeout(1200);
    await open(page);
    assert.ok(flat(await banner(page).innerText()).includes('1개 있어요'), '다시 열어도 빠져 있음');
    await banner(page).getByRole('button', { name: '정리하기' }).click();
    assert.strictEqual(await yrow(page, '치구 검토').count(), 0, '정리 창에도 안 나옴');
    // 같은 창 안에서는 되돌리기
    await yrow(page, '상부전극 개선').getByRole('button', { name: '그대로 두기' }).click();
    await yrow(page, '상부전극 개선').getByRole('button', { name: '되돌리기' }).click();
    assert.strictEqual(await yrow(page, '상부전극 개선').getByRole('button', { name: '완료', exact: true }).count(), 1);
  }, { seed: decSeed, fixedTime: DEC });

  await test('알림 [닫기]: 올해는 다시 안 뜸(다시 열어도), 저장소는 그대로', async ({ page, fake }) => {
    await open(page);
    const before = fake.puts.length;
    await banner(page).getByRole('button', { name: '연말 정리 알림 닫기' }).click();
    assert.strictEqual(await banner(page).count(), 0);
    await page.reload(); await page.waitForTimeout(1200);
    await open(page);
    assert.strictEqual(await banner(page).count(), 0);
    assert.strictEqual(fake.puts.length, before);
  }, { seed: decSeed, fixedTime: DEC });

  await test('작년 12월에 닫은 기록은 올해 12월 알림을 막지 않음(해마다 따로)', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('workjournal.yearEnd.v1', JSON.stringify({ year: 2025, dismissed: true, kept: ['r2'] })));
    await page.reload(); await page.waitForTimeout(1200);
    await open(page);
    assert.ok(flat(await banner(page).innerText()).includes('2개'));
  }, { seed: decSeed, fixedTime: DEC });

  await test('저장 실패(서버 오류): 오류 토스트, 상태는 그대로이고 버튼도 남아 다시 할 수 있음', async ({ page, fake }) => {
    await openSheet(page);
    fake.failNext.push({ path: 'data/projects.json', status: 500 });
    await yrow(page, '상부전극 개선').getByRole('button', { name: '완료', exact: true }).click();
    await page.waitForTimeout(800);
    assert.ok(await page.getByText(/저장 실패/).count() >= 1, '오류 토스트');
    assert.strictEqual(proj(fake, 'r1').status, '진행중');
    assert.strictEqual(await yrow(page, '상부전극 개선').getByRole('button', { name: '완료', exact: true }).count(), 1);
  }, { seed: decSeed, fixedTime: DEC, allowErrors: true });

  await test('폰 390px: 알림·정리 창이 화면 안에, 버튼 40px 이상, 글자 11px 이상', async ({ page }) => {
    await openSheet(page);
    await page.waitForTimeout(600); // 팝업이 열릴 때 살짝 커지는 효과가 끝난 뒤에 잼
    const r = await page.evaluate(() => {
      const out = { overflow: document.documentElement.scrollWidth > window.innerWidth, small: [], tiny: [] };
      document.querySelectorAll('[role=dialog] button, [data-testid=year-end-banner] button').forEach(b => { const h = b.getBoundingClientRect().height; if (h && h < 40) out.small.push(b.textContent + ':' + h); });
      document.querySelectorAll('[role=dialog] *, [data-testid=year-end-banner] *').forEach(el => { if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const f = parseFloat(getComputedStyle(el).fontSize); if (f < 11) out.tiny.push(el.textContent.slice(0, 20) + ':' + f); } });
      return out;
    });
    assert.ok(!r.overflow, '가로 넘침 없음');
    assert.deepStrictEqual(r.small, [], JSON.stringify(r.small));
    assert.deepStrictEqual(r.tiny, [], JSON.stringify(r.tiny));
    await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/yearend-390.png' : '/dev/null' }).catch(() => {});
  }, { seed: decSeed, fixedTime: DEC, viewport: { width: 390, height: 844 } });

  summary();
})();
