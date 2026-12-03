// 빌드(미리 변환) 검사 — src/index.html(원본) → index.html(배포본)
// - 배포본이 원본과 맞는지(빌드를 잊고 원본만 고친 경우), Babel·Tailwind CDN을 더는 받지 않는지
// - 화면 곳곳을 돌며 실제로 붙은 클래스를 모아서, Tailwind 클래스인데 미리 만든 스타일에 빠진 게 없는지
//   (원본 글자에 통째로 없는 클래스 — 예: 문자열을 이어 붙여 만든 이름 — 는 빌드 때 못 찾아서 스타일이 사라짐)
const fs = require('fs');
const path = require('path');
const postcss = require('../tools/node_modules/postcss');
const tailwindcss = require('../tools/node_modules/tailwindcss');
const { buildHtml } = require('../tools/build.js');
const { test, summary, assert, goTab, gotoEntries, gotoMemos, seed } = require('./lib');

const ROOT = path.join(__dirname, '..');
const SRC = process.env.SRC || path.join(ROOT, 'src', 'index.html');
const OUT = process.env.INDEX || path.join(ROOT, 'index.html');
const now = Date.now();
const day = 86400000;
const iso = d => new Date(d).toISOString().slice(0, 10);

// 클래스 이름 모으기(선택자 안의 \ 이스케이프를 풀어서 화면의 class 값과 같은 모양으로)
function classesInCss(css) {
  const set = new Set();
  postcss.parse(css).walkRules(r => {
    for (const m of r.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) set.add(m[1].replace(/\\(.)/g, '$1'));
  });
  return set;
}
const builtCss = html => (html.match(/<style data-tw>([\s\S]*?)<\/style>/) || [])[1] || '';

const richSeed = () => {
  const d = seed();
  const P = (id, name, status, dueIn, extra = {}) => ({ id, name, status, purpose: '', dueDate: dueIn == null ? '' : iso(now + dueIn * day), createdAt: now - 50 * day, updatedAt: now - 50 * day, ...extra });
  d['data/projects.json'] = [
    P('pa', 'A제품 생산', '진행중', 2, { purpose: 'A제품 수율 95% 이상' }),
    P('pb', 'B설비 교체', '진행중', -2),
    P('pc', 'C라인 정리', '보류', null),
    P('pd', 'D검수 끝난 건', '완료', -20, { completedAt: iso(now - 20 * day), result: '끝냄' }),
    P('pe', 'E 폐기된 건', '폐기', null),
  ];
  d['data/entries.json'][0].projectId = 'pa';
  d['data/entries.json'][0].images = [];
  d['data/entries.json'][1].links = ['https://example.com'];
  d['data/memos.json'] = [{ id: 'm1', text: '기억할 것 ==중요== 하나', tags: ['설비'], createdAt: now, updatedAt: now }];
  d['data/todos.json'][0].due = iso(now - day);
  d['data/todos.json'][1].due = iso(now);
  return d;
};

(async () => {
  console.log('빌드(미리 변환) 검사');

  await test('배포본(index.html)이 원본(src/index.html)으로 만든 결과와 같음 — 원본만 고치고 빌드를 잊지 않았는지', async () => {
    const want = await buildHtml(fs.readFileSync(SRC, 'utf8'));
    assert.ok(fs.readFileSync(OUT, 'utf8') === want, 'cd tools && npm run build 를 실행하세요');
  });

  await test('배포본은 Babel·Tailwind CDN을 받지 않고, 원본은 그대로 CDN 방식(빌드 없이도 열림)', async () => {
    const out = fs.readFileSync(OUT, 'utf8');
    assert.ok(!/text\/babel|babel-standalone|cdn\.tailwindcss\.com|tailwind\.config/.test(out));
    assert.ok(/<style data-tw>/.test(out) && /<script>\n/.test(out));
    assert.ok(/자동 생성 파일/.test(out.slice(0, 300)), '맨 위에 "직접 고치지 말라"는 안내');
    const src = fs.readFileSync(SRC, 'utf8');
    assert.ok(/type="text\/babel"/.test(src) && /cdn\.tailwindcss\.com/.test(src));
    // 다크 모드는 class 방식, 글꼴 설정이 원본 tailwind.config에서 그대로 넘어옴
    const css = builtCss(out);
    assert.ok(/\.dark .*\{/.test(css) || /:is\(\.dark \*\)/.test(css), '다크 모드(class) 스타일이 있어야 함');
    assert.ok(/Pretendard/.test(css) && /JetBrains Mono/.test(css), '글꼴 설정이 들어가야 함');
  });

  await test('빌드 실패 안내: 이미 빌드된 파일을 원본으로 넘기거나 스크립트가 2개면 멈춤', async () => {
    const out = fs.readFileSync(OUT, 'utf8');
    await assert.rejects(() => buildHtml(out), /원본이 아니에요/);
    const src = fs.readFileSync(SRC, 'utf8');
    const twice = src.replace('</body>', '<script type="text/babel" data-presets="react">1</script></body>');
    await assert.rejects(() => buildHtml(twice), /2개/);
  });

  await test('원본 규칙: className에서 클래스 이름 일부를 변수로 이어 붙이지 않음(빌드가 못 찾아 스타일이 사라짐)', async () => {
    const src = fs.readFileSync(SRC, 'utf8');
    const bad = [];
    for (const m of src.matchAll(/className=\{`([^`]*)`\}/g)) if (/-\$\{|\}[\w-]/.test(m[1])) bad.push(m[0].slice(0, 80));
    for (const m of src.matchAll(/className=\{([^{}`]*)\}/g)) if (/'[\w-]*-'\s*\+|\+\s*'-/.test(m[1])) bad.push(m[0].slice(0, 80));
    assert.deepStrictEqual(bad, [], "'bg-' + color 대신 'bg-red-500'처럼 클래스 이름 전체를 글자 그대로 쓰세요");
    // 검사 자체가 잡는지(변이): 일부러 조합한 예시는 걸려야 함
    const probe = 'className={`text-${c}-500`}';
    assert.ok(/-\$\{|\}[\w-]/.test(probe.match(/`([^`]*)`/)[1]));
  });

  await test('엑셀 라이브러리는 앱을 열 때 받지 않고, 엑셀 내보내기를 누를 때 한 번만 받음', async ({ page, xlsx }) => {
    await page.waitForTimeout(500);
    assert.strictEqual(xlsx.requests, 0, '앱을 열기만 했는데 엑셀 라이브러리를 받음');
    assert.strictEqual(await page.evaluate(() => typeof window.XLSX), 'undefined');
    await goTab(page, '설정');
    const btn = page.getByRole('button', { name: /엑셀\(\.xlsx\)/ });
    const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
    assert.ok(/worklog-.*\.xlsx$/.test(dl.suggestedFilename()));
    const [dl2] = await Promise.all([page.waitForEvent('download'), btn.click()]);
    assert.ok(dl2);
    assert.strictEqual(xlsx.requests, 1, '두 번째부터는 다시 받지 않음');
  });

  await test('엑셀 라이브러리 받기 실패(오프라인): 안내가 뜨고 버튼이 다시 눌림 → 연결되면 다시 눌러서 성공', async ({ page, xlsx }) => {
    xlsx.fail = true;
    await goTab(page, '설정');
    const btn = page.getByRole('button', { name: /엑셀\(\.xlsx\)/ });
    await btn.click();
    await page.getByText('엑셀 기능을 불러오지 못했어요').waitFor({ timeout: 5000 });
    assert.ok(await btn.isEnabled(), '실패 뒤에도 버튼이 계속 바쁨 상태면 안 됨');
    xlsx.fail = false;
    const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
    assert.ok(dl);
    assert.strictEqual(xlsx.requests, 2);
  }, { allowErrors: true });

  await test('엑셀 라이브러리를 받는 중 내보내기 연타: 라이브러리는 한 번만 받고 내려받기도 한 번', async ({ page, xlsx }) => {
    xlsx.delayMs = 800;
    await goTab(page, '설정');
    let downloads = 0;
    page.on('download', () => downloads++);
    const btn = page.getByRole('button', { name: /엑셀\(\.xlsx\)/ });
    await btn.click();
    await btn.click({ force: true }).catch(() => {});
    await btn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(2500);
    assert.strictEqual(xlsx.requests, 1);
    assert.strictEqual(downloads, 1);
  });

  // 폰(밝게) + PC(어둡게) 두 조합 — 크기별·테마별 클래스(sm:, dark:)를 다 한 번씩 거치게
  for (const [theme, vp] of [['light', { width: 390, height: 844 }], ['dark', { width: 1280, height: 900 }]]) {
    {
      await test(`화면 곳곳에 붙은 Tailwind 클래스가 모두 미리 만든 스타일에 있음(${theme} · ${vp.width}px)`, async ({ page }) => {
        // 화면에 한 번이라도 나타난 클래스를 전부 모음(토스트처럼 금방 사라지는 것 포함)
        await page.evaluate(() => {
          window.__cls = new Set();
          const add = el => { if (el.classList) el.classList.forEach(c => window.__cls.add(c)); };
          document.querySelectorAll('*').forEach(add);
          new MutationObserver(ms => ms.forEach(m => {
            if (m.type === 'attributes') add(m.target);
            m.addedNodes.forEach(n => { if (n.nodeType === 1) { add(n); n.querySelectorAll('*').forEach(add); } });
          })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
        });
        const skipped = [];
        const tryStep = async (name, fn) => { try { await fn(); await page.waitForTimeout(200); } catch (e) { skipped.push(name); } };
        const click = (name, loc) => tryStep(name, async () => { const l = loc.first(); if (!(await l.isVisible())) throw new Error('없음'); await l.click({ timeout: 1000 }); });
        // 열린 팝업을 전부 닫음 — 앱의 오버레이 스택(뒤로가기로 맨 위 하나씩 닫힘)을 그대로 이용
        const closeAll = async () => {
          for (let i = 0; i < 5; i++) {
            const n = await page.evaluate(() => (window.wjOverlayStack || []).length);
            if (!n) break;
            await page.evaluate(() => history.back()); await page.waitForTimeout(250);
          }
        };
        const tab = name => tryStep('탭 ' + name, async () => { await closeAll(); await goTab(page, name); });

        await tab('빠른 기록');
        await tryStep('빠른 기록 입력', () => page.getByPlaceholder(/보고 들은 걸/).fill('새 기록'));
        await click('빠른 기록 선택 모드', page.getByRole('button', { name: '선택', exact: true }));
        await click('선택 모드 전체 선택', page.getByRole('button', { name: /전체 선택/ }));
        await tab('빠른 기록');
        await click('정리됨 펼치기', page.getByText('정리됨 1건'));
        await click('빠른 기록 수정', page.locator('[aria-label*="수정"]')); await closeAll();
        await click('빠른 기록 휴지통', page.getByRole('button', { name: /휴지통/ })); await closeAll();
        await tab('할 일');
        await click('할 일 선택 모드', page.getByRole('button', { name: '선택', exact: true }));
        await tab('할 일');
        await click('할 일 수정', page.locator('[aria-label*="수정"]')); await closeAll();
        await tab('업무일지');
        await click('요약', page.getByRole('button', { name: /^요약/ }));
        await click('필터', page.getByRole('button', { name: '필터' }));
        await click('일지 선택 모드', page.getByRole('button', { name: '선택', exact: true }));
        await click('선택 모드 카드 고르기', page.getByTestId('timeline-card').or(page.locator('article')));
        await tab('업무일지');
        await click('달력', page.getByRole('button', { name: '달력' }));
        await click('달력 날짜', page.locator('button').filter({ hasText: new RegExp('^' + new Date().getDate() + '$') })); await closeAll();
        await click('하이라이트', page.getByRole('button', { name: '하이라이트' }));
        await click('모아보기', page.getByRole('button', { name: '모아보기' }));
        await click('업무명 칩', page.getByRole('button', { name: /프로젝트A/ }));
        await click('프로젝트 카드', page.getByTestId('project-card')); await closeAll();
        await click('모아보기(다시)', page.getByRole('button', { name: '모아보기' }));
        await click('지난 프로젝트 폴더', page.getByTestId('archive-folder')); await closeAll();
        await click('모아보기(다시)', page.getByRole('button', { name: '모아보기' }));
        await click('목록', page.getByRole('button', { name: '목록' }));
        await click('일지 미리보기', page.getByText('프로젝트B').first()); await closeAll();
        await click('일지 수정', page.locator('[aria-label="일지 수정"]'));
        await click('문제·해결 펼치기', page.getByText(/문제·해결·배운 점/));
        await closeAll();
        await click('새 일지(+)', page.locator('button[aria-label*="새 일지"], button[aria-label*="작성"]'));
        await closeAll();
        await click('일지 휴지통', page.getByRole('button', { name: /휴지통/ }));
        await tab('업무일지');
        await tryStep('기억할 것', () => gotoMemos(page));
        await closeAll();
        await click('통합 검색', page.locator('[aria-label*="검색"]'));
        await tryStep('통합 검색 입력', () => page.keyboard.type('프로젝트'));
        await closeAll();
        await tab('설정');
        await click('분류 관리 펼치기', page.getByText(/분류/));
        await page.waitForTimeout(500);

        const domClasses = [...await page.evaluate(() => [...window.__cls])];
        assert.ok(domClasses.length > 300, `모은 클래스가 너무 적음(${domClasses.length}) — 화면 순회가 제대로 안 됐을 수 있음`);
        // 화면 클래스 중 "Tailwind가 스타일을 만드는 것"만 골라서(직접 만든 wj-* 등은 제외) 배포본 스타일에 있는지 비교
        const userCfg = { darkMode: 'class', theme: { extend: { fontFamily: { sans: ['Pretendard'], mono: ['"JetBrains Mono"'] } } } };
        const res = await postcss([tailwindcss({ ...userCfg, content: [{ raw: domClasses.join(' '), extension: 'html' }] })]).process('@tailwind components;@tailwind utilities;', { from: undefined });
        const tw = [...classesInCss(res.css)].filter(c => domClasses.includes(c));
        // 지금 띄운 페이지의 스타일과 비교(INDEX로 원본 사본을 넘겨 변이 확인할 때도 그 사본의 빌드 결과로 비교되게)
        const have = classesInCss(await page.evaluate(() => (document.querySelector('style[data-tw]') || {}).textContent || ''));
        if (process.env.VERBOSE) console.log('       모은 클래스', domClasses.length, '· Tailwind', tw.length, '· 건너뛴 단계', skipped.length, skipped);
        const missing = tw.filter(c => !have.has(c));
        assert.ok(tw.length > 200, `Tailwind 클래스 판별이 이상함(${tw.length})`);
        assert.deepStrictEqual(missing, [], '배포본 스타일에 빠진 클래스');
      }, { seed: richSeed, theme, viewport: vp });
    }
  }

  // 변이 확인(수동): 원본 사본에서 화면에 보이는 클래스 하나를 문자열 조합으로 바꿔서 돌리면 위 검사가 실패해야 함
  //   예) sed "s/'flex-1 min-w-0'/'flex-1 ' + 'min-w-0'/" 처럼 바꾼 사본으로: INDEX=사본 SRC=사본 node build.js

  summary();
})();
