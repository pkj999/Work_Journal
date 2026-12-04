// 지난 프로젝트 폴더: 완료(완료한 해)·폐기 폴더, 폴더 안 분류 묶음, 완료일·결과·자료 위치, 프로젝트 분류 관리
const { test, summary, assert, gotoEntries, goTab, settle, seed } = require('./lib');

const day = 86400000, now = Date.now();
const ymd = ms => { const d = new Date(ms); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const Y = new Date().getFullYear(), LY = Y - 1;
const P = (id, name, status, extra = {}) => ({ id, name, purpose: '', status, deadline: null, createdAt: now - 400 * day, updatedAt: now - 300 * day, ...extra });
const E = (id, date, projectId) => ({ id, date, title: id, category: '개발', importance: '중', bullets: [id + ' 한 일'], overview: '', problem: '', solution: '', lesson: '', tags: [], links: [], images: [], projectId, createdAt: now - 100 * day, updatedAt: now - 100 * day });

const scenario = () => {
  const d = seed();
  d['data/project-groups.json'] = [{ id: 'g1', name: '도면', createdAt: 1 }, { id: 'g2', name: 'ECR', createdAt: 2 }, { id: 'g3', name: '설계', createdAt: 3 }]; // '설계'는 이름순으로 '분류 없음'보다 뒤 → 분류 없음이 맨 뒤인지 확인용
  d['data/projects.json'] = [
    P('r1', '진행 중 프로젝트', '진행중', { groupId: 'g1' }),
    P('h1', '보류 프로젝트', '보류'),
    P('a1', '표준화 도면', '완료', { groupId: 'g1', completedAt: `${LY}-09-14`, purpose: '상부전극 도면 통일', result: '표준 도면 7종 배포', dataPath: '\\\\서버\\설계\\2-표준화 도면' }),
    P('a2', 'ECR 냉각 구조', '완료', { groupId: 'g2', completedAt: `${Y}-01-10` }),
    P('a3', '3D 모델 재작성', '완료', { groupId: 'g3', completedAt: `${Y}-01-20` }),
    P('a4', '분류 없는 완료', '완료', { completedAt: `${Y}-01-05` }),
    P('a5', '옛 완료(날짜 없음)', '완료'),
    P('d1', '치구 1차안', '폐기', { completedAt: `${LY}-03-20`, result: '고객 사양 변경' }),
  ];
  d['data/entries.json'] = [E('x1', `${LY}-03-02`, 'a1'), E('x2', `${LY}-09-10`, 'a1'), E('x3', `${LY}-06-01`, 'a5'), E('x4', ymd(now - 2 * day), 'r1')];
  return d;
};
const open = async page => { await gotoEntries(page); await page.getByRole('button', { name: '모아보기' }).click(); await page.waitForTimeout(400); };
const folders = page => page.getByTestId('archive-folder');
const folder = (page, label) => folders(page).filter({ hasText: label });
const rows = page => page.getByTestId('archive-row');
const row = (page, name) => rows(page).filter({ hasText: name });
const panelText = async page => (await page.getByTestId('archive-panel').innerText()).replace(/\s+/g, ' ');
const putsOf = (fake, path) => fake.puts.filter(x => x.path === path);
const proj = (fake, id) => fake.get('data/projects.json').find(x => x.id === id);

(async () => {
  console.log('\n[지난 프로젝트 폴더: 목록]');

  await test('폴더 칩: 올해 → 작년 → 기타(기억할 것) → 폐기 순, 개수 표시. 완료일 없는 옛 완료는 마지막 기록의 해로', async ({ page }) => {
    await open(page);
    const t = (await folders(page).allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim());
    assert.deepStrictEqual(t, [`${Y}년 3`, `${LY}년 2`, '기타 · 기억할 것 0', '폐기 1']);
    assert.ok(await folders(page).first().getAttribute('aria-expanded') === 'false', '처음엔 닫혀 있음');
  }, { seed: scenario });

  await test('진행 중 카드 목록에는 진행중·보류만, 카드에 분류 이름이 보임', async ({ page }) => {
    await open(page);
    const cards = (await page.getByTestId('project-card').allInnerTexts()).map(x => x.replace(/\s+/g, ' '));
    assert.strictEqual(cards.length, 2);
    assert.ok(cards[0].startsWith('진행 중 프로젝트') && cards[0].includes('도면 · 기록 1건'), cards[0]);
    assert.ok(!cards.join('|').includes('표준화 도면'));
  }, { seed: scenario });

  await test('폴더를 열면 분류별(이름순, 분류 없음은 맨 뒤)로 묶여 보이고, 다시 누르면 닫힘', async ({ page }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    const heads = await page.getByTestId('archive-panel').locator('button[aria-expanded]').allInnerTexts();
    assert.deepStrictEqual(heads.map(h => h.replace(/\s+/g, ' ').trim()), ['ECR · 1', '설계 · 1', '분류 없음 · 1']);
    assert.ok((await panelText(page)).startsWith(`${Y}년에 완료한 프로젝트`));
    await folder(page, `${Y}년`).click();
    assert.strictEqual(await page.getByTestId('archive-panel').count(), 0);
  }, { seed: scenario });

  await test('줄 요약: 기간(첫~마지막 기록)·기록 수·목적·결과·자료 위치(복사 버튼), ISO 날짜 없음', async ({ page }) => {
    await open(page);
    await folder(page, `${LY}년`).click();
    const t = (await row(page, '표준화 도면').innerText()).replace(/\s+/g, ' ');
    assert.ok(t.includes(`기록 ${LY}.03.02`) && t.includes(`${LY}.09.10`) && t.includes('2건'), t);
    assert.ok(t.includes('목적 · 상부전극 도면 통일') && t.includes('결과 · 표준 도면 7종 배포'), t);
    assert.ok(t.includes('\\\\서버\\설계\\2-표준화 도면'), t);
    assert.strictEqual(await row(page, '표준화 도면').getByRole('button', { name: /복사/ }).count(), 1);
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(await panelText(page)));
  }, { seed: scenario });

  await test('폐기 폴더: 점선 "폐기" 배지와 "폐기 사유" 줄', async ({ page }) => {
    await open(page);
    await folder(page, '폐기').click();
    const t = (await row(page, '치구 1차안').innerText()).replace(/\s+/g, ' ');
    assert.ok(t.includes('폐기') && t.includes('폐기 사유 · 고객 사양 변경'), t);
  }, { seed: scenario });

  await test('분류 묶음을 접고 펼 수 있음', async ({ page }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    await page.getByTestId('archive-panel').getByRole('button', { name: /^ECR ·/ }).click();
    assert.strictEqual(await row(page, 'ECR 냉각 구조').count(), 0);
    await page.getByTestId('archive-panel').getByRole('button', { name: /^ECR ·/ }).click();
    assert.strictEqual(await row(page, 'ECR 냉각 구조').count(), 1);
  }, { seed: scenario });

  console.log('\n[지난 프로젝트 폴더: 상세·상태]');

  await test('줄을 누르면 그 바로 아래 상세가 열리고 기록 타임라인도 모임, 완료일이 보임', async ({ page }) => {
    await open(page);
    await folder(page, `${LY}년`).click();
    await row(page, '표준화 도면').getByRole('button', { pressed: false }).first().click();
    assert.strictEqual(await page.getByTestId('project-detail').count(), 1);
    assert.strictEqual(await page.getByTestId('timeline-card').count(), 2);
    assert.ok((await page.getByTestId('pd-completed-text').innerText()).includes(`${LY}.09.14`));
    assert.strictEqual(await page.getByLabel(/^결과/).inputValue(), '표준 도면 7종 배포');
  }, { seed: scenario });

  await test('완료일이 없는 옛 완료 프로젝트는 "마지막 기록으로 보고 있어요" 안내, 날짜를 넣으면 그 해 폴더로 옮겨짐', async ({ page, fake }) => {
    await open(page);
    await folder(page, `${LY}년`).click();
    await row(page, '옛 완료').locator('button').first().click();
    assert.ok((await page.getByTestId('pd-completed-text').innerText()).includes(`${LY}.06.01`));
    await page.getByLabel(/^완료일/).fill(`${Y}-02-01`); await settle(page);
    assert.strictEqual(proj(fake, 'a5').completedAt, `${Y}-02-01`);
    assert.strictEqual(putsOf(fake, 'data/projects.json').length, 1);
    assert.ok(await folder(page, `${Y}년`).getAttribute('aria-expanded') === 'true', '옮겨 간 폴더가 열림');
    assert.ok((await folder(page, `${Y}년`).innerText()).includes('4'));
  }, { seed: scenario });

  await test('진행중 → 완료: 완료일이 오늘로 저장, 결과 칸으로 커서가 가고 Enter로 결과가 저장되어 폴더 줄에 보임', async ({ page, fake }) => {
    await open(page);
    await page.getByTestId('project-card').filter({ hasText: '진행 중 프로젝트' }).click();
    await page.getByRole('group', { name: '상태' }).getByRole('button', { name: '완료' }).click(); await settle(page);
    assert.strictEqual(proj(fake, 'r1').completedAt, ymd(now));
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
    assert.strictEqual(focused, 'pd-result');
    await page.keyboard.type('목표 달성'); await page.keyboard.press('Enter'); await settle(page);
    assert.strictEqual(proj(fake, 'r1').result, '목표 달성');
    assert.ok((await row(page, '진행 중 프로젝트').innerText()).includes('결과 · 목표 달성'));
  }, { seed: scenario });

  await test('결과를 비워 둬도 됨(저장 안 함), 완료 → 진행중으로 되돌리면 완료일이 지워지고 카드로 돌아옴', async ({ page, fake }) => {
    await open(page);
    await page.getByTestId('project-card').filter({ hasText: '진행 중 프로젝트' }).click();
    await page.getByRole('group', { name: '상태' }).getByRole('button', { name: '완료' }).click(); await settle(page);
    const before = putsOf(fake, 'data/projects.json').length;
    await page.getByLabel(/^목적/).click(); await settle(page);
    assert.strictEqual(putsOf(fake, 'data/projects.json').length, before, '빈 결과는 저장하지 않음');
    await page.getByRole('group', { name: '상태' }).getByRole('button', { name: '진행중' }).click(); await settle(page);
    assert.strictEqual(proj(fake, 'r1').completedAt, null);
    assert.strictEqual(await page.getByTestId('project-card').filter({ hasText: '진행 중 프로젝트' }).count(), 1);
  }, { seed: scenario });

  await test('폐기로 바꾸면 폐기 폴더로, 칸 이름은 "폐기일"·"폐기 사유"', async ({ page, fake }) => {
    await open(page);
    await page.getByTestId('project-card').filter({ hasText: '보류 프로젝트' }).click();
    await page.getByRole('group', { name: '상태' }).getByRole('button', { name: '폐기' }).click(); await settle(page);
    assert.strictEqual(proj(fake, 'h1').status, '폐기');
    assert.ok(await folder(page, '폐기').getAttribute('aria-expanded') === 'true');
    assert.strictEqual(await page.getByLabel(/^폐기일/).count(), 1);
    assert.strictEqual(await page.getByLabel(/^폐기 사유/).count(), 1);
  }, { seed: scenario });

  await test('폴더를 닫으면 그 안에서 고른 프로젝트 선택도 풀림', async ({ page }) => {
    await open(page);
    await folder(page, `${LY}년`).click();
    await row(page, '표준화 도면').locator('button').first().click();
    await folder(page, `${LY}년`).click();
    assert.strictEqual(await page.getByTestId('project-detail').count(), 0);
  }, { seed: scenario });

  console.log('\n[분류·자료 위치]');

  await test('상세에서 분류 고르기 → 프로젝트 저장 1번, 폴더 안 묶음이 바뀜', async ({ page, fake }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    await row(page, '분류 없는 완료').locator('button').first().click();
    await page.getByLabel(/^분류/).selectOption('g2'); await settle(page);
    assert.strictEqual(proj(fake, 'a4').groupId, 'g2');
    assert.ok((await panelText(page)).includes('ECR · 2'));
  }, { seed: scenario });

  await test('진행 중·보류 프로젝트 상세에는 분류 고르기가 없음(분류는 지난 프로젝트 폴더에서만 쓰임)', async ({ page }) => {
    await open(page);
    await page.getByTestId('project-card').filter({ hasText: '보류 프로젝트' }).click(); await page.waitForTimeout(300);
    assert.strictEqual(await page.getByLabel(/^분류/).count(), 0);
  }, { seed: scenario });

  await test('상세에서 새 분류 만들기 → 분류 파일에 추가 + 프로젝트에 연결. 같은 이름(대소문자·띄어쓰기 달라도)이면 기존 것을 씀', async ({ page, fake }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    await row(page, '분류 없는 완료').locator('button').first().click();
    await page.getByLabel(/^분류/).selectOption('__new__');
    await page.getByLabel('새 분류 이름').fill('설계 스케줄');
    await page.getByRole('button', { name: '만들기' }).last().click(); await settle(page);
    const g = fake.get('data/project-groups.json').find(x => x.name === '설계 스케줄');
    assert.ok(g); assert.strictEqual(proj(fake, 'a4').groupId, g.id);
    await page.getByLabel(/^분류/).selectOption('__new__');
    await page.getByLabel('새 분류 이름').fill('ecr');
    await page.getByRole('button', { name: '만들기' }).last().click(); await settle(page);
    assert.strictEqual(fake.get('data/project-groups.json').length, 4, '같은 이름은 새로 만들지 않음');
    assert.strictEqual(proj(fake, 'a4').groupId, 'g2');
  }, { seed: scenario });

  await test('분류 만들기 저장 실패 → 안내, 분류 파일·프로젝트 그대로', async ({ page, fake }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    await row(page, '분류 없는 완료').locator('button').first().click();
    fake.failNext.push({ path: 'data/project-groups.json', status: 500 });
    await page.getByLabel(/^분류/).selectOption('__new__');
    await page.getByLabel('새 분류 이름').fill('실패할 분류');
    await page.getByRole('button', { name: '만들기' }).last().click(); await settle(page);
    assert.ok(await page.locator('text=분류 저장 실패').count() >= 1);
    assert.strictEqual(fake.get('data/project-groups.json').length, 3);
    assert.ok(!proj(fake, 'a4').groupId);
  }, { seed: scenario });

  await test('자료 위치: 입력칸을 벗어나면 저장, 폴더 줄에 경로와 복사 버튼', async ({ page, fake }) => {
    await open(page);
    await folder(page, `${Y}년`).click();
    await row(page, 'ECR 냉각 구조').locator('button').first().click();
    await page.getByLabel(/^자료 위치/).fill('\\\\서버\\설계\\3-ECR 문서');
    await page.getByLabel(/^목적/).click(); await settle(page);
    assert.strictEqual(proj(fake, 'a2').dataPath, '\\\\서버\\설계\\3-ECR 문서');
    assert.ok((await row(page, 'ECR 냉각 구조').innerText()).includes('3-ECR 문서'));
  }, { seed: scenario });

  console.log('\n[설정 > 프로젝트 분류]');

  const toSettings = async page => { await goTab(page, '설정'); await page.waitForTimeout(300); };

  await test('분류 목록에 프로젝트 개수가 보이고, 새 분류를 추가할 수 있음', async ({ page, fake }) => {
    await toSettings(page);
    const box = page.locator('div.rounded-lg').filter({ hasText: '프로젝트 분류' }).last();
    const t = (await box.innerText()).replace(/\s+/g, '');
    assert.ok(t.includes('도면2개') && t.includes('ECR1개') && t.includes('설계1개'), t);
    await page.getByLabel('새 분류 이름').fill('DESIGN REVIEW');
    await page.getByRole('button', { name: '분류 추가' }).click(); await settle(page);
    assert.ok(fake.get('data/project-groups.json').find(g => g.name === 'DESIGN REVIEW'));
  }, { seed: scenario });

  await test('이름 바꾸기: 분류 파일만 저장(프로젝트 파일은 그대로), [실행취소]로 되돌림', async ({ page, fake }) => {
    await toSettings(page);
    await page.getByRole('button', { name: '분류 도면 이름 바꾸기' }).click();
    await page.getByLabel('분류 도면 새 이름').fill('표준 도면');
    await page.getByRole('button', { name: '분류 도면 이름 저장' }).click(); await settle(page);
    assert.strictEqual(fake.get('data/project-groups.json').find(g => g.id === 'g1').name, '표준 도면');
    assert.strictEqual(putsOf(fake, 'data/projects.json').length, 0);
    await page.getByRole('button', { name: '실행취소' }).click(); await settle(page);
    assert.strictEqual(fake.get('data/project-groups.json').find(g => g.id === 'g1').name, '도면');
  }, { seed: scenario });

  await test('이미 있는 이름으로 바꾸면 합쳐짐(안내 문구) → 프로젝트가 옮겨가고 분류 하나가 사라짐, [실행취소]로 원래대로', async ({ page, fake }) => {
    await toSettings(page);
    await page.getByRole('button', { name: '분류 ECR 이름 바꾸기' }).click();
    await page.getByLabel('분류 ECR 새 이름').fill('도면');
    assert.ok(await page.locator('text=이미 있는 "도면"과 합쳐져요').count() === 1);
    await page.getByRole('button', { name: '분류 ECR 이름 저장' }).click(); await settle(page);
    assert.strictEqual(proj(fake, 'a2').groupId, 'g1');
    assert.ok(!fake.get('data/project-groups.json').find(g => g.id === 'g2'));
    await page.getByRole('button', { name: '실행취소' }).click(); await settle(page); await settle(page);
    assert.ok(fake.get('data/project-groups.json').find(g => g.id === 'g2'));
    assert.strictEqual(proj(fake, 'a2').groupId, 'g2');
    assert.strictEqual(proj(fake, 'a1').groupId, 'g1', '원래 도면이던 것은 그대로');
  }, { seed: scenario });

  await test('분류 삭제 → 그 프로젝트들은 분류 없음으로, [실행취소]로 분류와 연결이 돌아옴', async ({ page, fake }) => {
    await toSettings(page);
    await page.getByRole('button', { name: '분류 도면 삭제' }).click(); await settle(page);
    assert.ok(!fake.get('data/project-groups.json').find(g => g.id === 'g1'));
    assert.ok(['r1', 'a1'].every(id => !proj(fake, id).groupId));
    assert.strictEqual(proj(fake, 'a3').groupId, 'g3', '다른 분류는 그대로');
    assert.ok(await page.locator('text=프로젝트 2개는 분류 없음으로 옮겼어요').count() >= 1);
    await page.getByRole('button', { name: '실행취소' }).click(); await settle(page); await settle(page);
    assert.ok(fake.get('data/project-groups.json').find(g => g.id === 'g1'));
    assert.ok(['r1', 'a1'].every(id => proj(fake, id).groupId === 'g1'));
  }, { seed: scenario });

  console.log('\n[백업·화면]');

  await test('JSON 백업에 분류가 들어가고, 가져오면 같은 이름 분류는 합쳐서 연결', async ({ page, fake }) => {
    await toSettings(page);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON 백업', exact: true }).click()]);
    const body = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    assert.strictEqual(body.projectGroups.length, 3);
    await page.locator('input[type=file][accept=".json"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      projectGroups: [{ id: 'zz', name: '도 면', createdAt: 1 }, { id: 'nn', name: '새 분류', createdAt: 1 }],
      projects: [P('i1', '가져온 1', '완료', { groupId: 'zz', completedAt: `${Y}-02-02` }), P('i2', '가져온 2', '완료', { groupId: 'nn', completedAt: `${Y}-02-03` })],
    })) });
    await settle(page); await settle(page);
    const gs = fake.get('data/project-groups.json');
    assert.strictEqual(gs.length, 4);
    assert.strictEqual(proj(fake, 'i1').groupId, 'g1', '같은 이름(띄어쓰기 무시) 분류로 연결');
    assert.strictEqual(proj(fake, 'i2').groupId, gs.find(g => g.name === '새 분류').id);
  }, { seed: scenario });

  await test('엑셀 프로젝트 시트에 분류·완료일·결과·자료위치 칸', async ({ page }) => {
    await toSettings(page);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /엑셀\(\.xlsx\)/ }).click()]);
    const XLSX = require('xlsx');
    const r = XLSX.utils.sheet_to_json(XLSX.readFile(await dl.path()).Sheets['프로젝트']).find(x => x['프로젝트'] === '표준화 도면');
    assert.strictEqual(r['분류'], '도면'); assert.strictEqual(r['완료일'], `${LY}-09-14`);
    assert.strictEqual(r['결과'], '표준 도면 7종 배포'); assert.ok(String(r['자료위치']).includes('2-표준화 도면'));
  }, { seed: scenario });

  await test('모든 프로젝트가 끝났으면 "진행 중인 프로젝트가 없어요." + 폴더는 그대로', async ({ page }) => {
    await open(page);
    assert.ok(await page.locator('text=진행 중인 프로젝트가 없어요.').count() === 1);
    assert.ok(await folders(page).count() >= 1);
  }, { seed: () => { const d = scenario(); d['data/projects.json'] = d['data/projects.json'].filter(p => !['r1', 'h1'].includes(p.id)); return d; } });

  await test('모바일(390px): 폴더 칩이 줄바꿈되고 가로 스크롤 없음, 칩 높이 40px 이상', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    await folder(page, `${LY}년`).click();
    await row(page, '표준화 도면').locator('button').first().click(); await page.waitForTimeout(300);
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    assert.ok(w.sw <= w.cw, JSON.stringify(w));
    for (const b of await folders(page).all()) { const bb = await b.boundingBox(); assert.ok(bb.height >= 40 && bb.x + bb.width <= 390, JSON.stringify(bb)); }
  }, { seed: scenario });

  summary();
})();
