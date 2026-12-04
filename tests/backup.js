// 백업(JSON·엑셀)에 기억할 것과 직접 만든 카테고리가 들어가고, JSON 가져오기로 되살아나는지
const fs = require('fs');
const { test, summary, assert, goTab, gotoMemos, settle, seed } = require('./lib');

const M = (id, text, tags = [], t = 1) => ({ id, text, tags, createdAt: Date.UTC(2026, 9, t), updatedAt: Date.UTC(2026, 9, t) });
const scenario = () => {
  const d = seed();
  d['data/memos.json'] = [M('m1', '서버 경로는 \\\\fs01\\설계', ['경로'], 2), M('m2', '냉각수 압력 기준 3bar', ['기준', '냉각'], 5)];
  d['data/categories.json'] = [{ label: '도면검토', color: '#8B7CF6' }];
  return d;
};
const toSettings = page => goTab(page, '설정');
const exportJson = async page => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON 백업', exact: true }).click()]);
  return JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
};
const importJson = async (page, payload) => {
  await page.locator('input[type=file][accept=".json"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)) });
  await settle(page); await settle(page);
};
const E = (id, title, category) => ({ id, date: '2026-10-07', title, category, importance: '중', bullets: [], overview: '', problem: '', solution: '', lesson: '', tags: [], links: [], images: [], createdAt: 1, updatedAt: 1 });

(async () => {
  console.log('\n[백업: 내보내기]');

  await test('JSON 백업에 기억할 것(태그 포함)과 직접 만든 카테고리가 들어감', async ({ page }) => {
    await toSettings(page);
    const body = await exportJson(page);
    assert.deepStrictEqual(body.memos.map(m => m.id), ['m1', 'm2']);
    assert.deepStrictEqual(body.memos[1].tags, ['기준', '냉각']);
    assert.deepStrictEqual(body.categories, [{ label: '도면검토', color: '#8B7CF6' }]);
  }, { seed: scenario });

  await test('엑셀에 기억할것·카테고리 시트(최근 것부터, 날짜는 2026-10-05 꼴), 앞쪽 시트 순서는 그대로', async ({ page }) => {
    await toSettings(page);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /엑셀\(\.xlsx\)/ }).click()]);
    const XLSX = require('xlsx');
    const wb = XLSX.readFile(await dl.path());
    assert.deepStrictEqual(wb.SheetNames, ['업무일지', '프로젝트', '빠른기록', '할일', '기억할것', '카테고리']);
    const ms = XLSX.utils.sheet_to_json(wb.Sheets['기억할것']);
    assert.strictEqual(ms[0]['내용'], '냉각수 압력 기준 3bar');
    assert.strictEqual(ms[0]['태그'], '기준, 냉각');
    assert.strictEqual(ms[0]['만든날짜'], '2026-10-05');
    const cs = XLSX.utils.sheet_to_json(wb.Sheets['카테고리']);
    assert.deepStrictEqual(cs, [{ 카테고리: '도면검토', 색: '#8B7CF6' }]);
  }, { seed: scenario });

  await test('설정의 백업 안내에 기억할 것·카테고리도 들어간다고 적혀 있음', async ({ page }) => {
    await toSettings(page);
    assert.strictEqual(await page.getByText('기억할 것과 직접 만든 카테고리까지 들어가고').count(), 1);
  });

  console.log('\n[백업: JSON 가져오기]');

  await test('가져오기: 새 기억할 것·카테고리 추가, 같은 내용·이름은 건너뜀, 확인창과 토스트에 개수', async ({ page, fake, dialogs }) => {
    await toSettings(page);
    await importJson(page, {
      memos: [M('m1', '서버 경로는 \\\\fs01\\설계', ['경로']), M('x1', ' 금형 업체 담당 김과장 ', ['연락처']), M('x2', '', [])],
      categories: [{ label: '도면검토', color: '#000000' }, { label: '개발', color: '#111111' }, { label: '고객대응', color: '#45C4B0' }, { label: '색없음' }],
    });
    const ms = fake.get('data/memos.json');
    assert.strictEqual(ms.length, 3, '같은 내용(m1)·빈 내용은 건너뜀');
    const x1 = ms.find(m => m.id === 'x1');
    assert.ok(x1 && x1.text === '금형 업체 담당 김과장' && x1.tags[0] === '연락처', JSON.stringify(x1));
    const cs = fake.get('data/categories.json');
    assert.deepStrictEqual(cs.map(c => c.label), ['도면검토', '고객대응', '색없음'], '기본 카테고리(개발)·이미 있는 이름은 건너뜀');
    assert.strictEqual(cs[0].color, '#8B7CF6', '이미 있는 것은 그대로');
    assert.ok(/^#[0-9A-F]{6}$/i.test(cs[2].color), '색이 없으면 기본 색');
    assert.ok(dialogs.some(d => d.includes('기억할 것 1건') && d.includes('카테고리 2개')), dialogs.join('|'));
    assert.ok(await page.getByText(/가져왔어요 .*기억할 것 1건 · 카테고리 2개/).count() >= 1);
    await gotoMemos(page);
    assert.ok(await page.getByText('금형 업체 담당 김과장').count() >= 1, '기억할 것 창에서 바로 보임');
  }, { seed: scenario });

  await test('가져오기: 직접 만든 카테고리를 쓴 일지가 "기타"로 바뀌지 않음(카테고리를 먼저 추가)', async ({ page, fake }) => {
    await toSettings(page);
    await importJson(page, { categories: [{ label: '고객대응', color: '#45C4B0' }], entries: [E('i1', '고객사 방문', '고객대응'), E('i2', '모르는 카테고리', '없는것')] });
    const es = fake.get('data/entries.json');
    assert.strictEqual(es.find(e => e.id === 'i1').category, '고객대응');
    assert.strictEqual(es.find(e => e.id === 'i2').category, '기타', '백업에도 없는 카테고리는 기타');
    await toSettings(page);
    assert.ok(await page.getByText('고객대응').count() >= 1, '설정 카테고리 목록에 바로 보임');
  });

  await test('가져오기: 기억할 것만 / 카테고리만 들어 있는 백업도 받아짐', async ({ page, fake }) => {
    await toSettings(page);
    await importJson(page, { memos: [M('o1', '기억할 것만')] });
    assert.ok(fake.get('data/memos.json').find(m => m.text === '기억할 것만'));
    await importJson(page, { categories: [{ label: '카테고리만', color: '#5B9DF9' }] });
    assert.ok(fake.get('data/categories.json').find(c => c.label === '카테고리만'));
  });

  await test('되살리기: 내보낸 백업을 빈 저장소에 가져오면 기억할 것·카테고리가 그대로', async ({ page, fake }) => {
    await toSettings(page);
    const body = await exportJson(page);
    fake.set('data/memos.json', []); fake.set('data/categories.json', []);
    await page.reload(); await page.waitForTimeout(1200);
    await toSettings(page);
    await importJson(page, body);
    assert.deepStrictEqual(fake.get('data/memos.json').map(m => m.text).sort(), ['냉각수 압력 기준 3bar', '서버 경로는 \\\\fs01\\설계'].sort());
    assert.deepStrictEqual(fake.get('data/categories.json'), [{ label: '도면검토', color: '#8B7CF6' }]);
  }, { seed: scenario });

  await test('가져오기 중 다른 기기가 카테고리를 먼저 추가(409): 둘 다 남음', async ({ page, fake }) => {
    await toSettings(page);
    fake.conflictNext.add('data/categories.json');
    fake.externalWrite['data/categories.json'] = cur => [...cur, { label: '다른기기', color: '#F0654A' }];
    await importJson(page, { categories: [{ label: '고객대응', color: '#45C4B0' }] });
    assert.deepStrictEqual(fake.get('data/categories.json').map(c => c.label), ['도면검토', '다른기기', '고객대응']);
  }, { seed: scenario });

  await test('가져오기 중 기억할 것 저장 실패(서버 오류): "가져오기 실패" 토스트, 기존 기억할 것은 그대로', async ({ page, fake }) => {
    await toSettings(page);
    fake.failNext.push({ path: 'data/memos.json', status: 500 });
    await importJson(page, { memos: [M('f1', '실패할 메모')] });
    assert.ok(await page.getByText(/가져오기 실패/).count() >= 1);
    assert.deepStrictEqual(fake.get('data/memos.json').map(m => m.id), ['m1', 'm2']);
  }, { seed: scenario, allowErrors: true });

  await test('가져오기 확인창에서 취소하면 아무것도 안 바뀜', async ({ page, fake, setDialogAnswer }) => {
    await toSettings(page);
    setDialogAnswer(false);
    const before = fake.puts.length;
    await importJson(page, { memos: [M('c1', '취소할 메모')], categories: [{ label: '취소', color: '#5B9DF9' }] });
    assert.strictEqual(fake.puts.length, before);
  }, { seed: scenario });

  summary();
})();
