// 업무일지 빌드 — src/index.html(사람이 고치는 원본) → index.html(배포용)
//
// 왜 필요한가: 원본은 브라우저가 열 때마다 Babel로 JSX를 변환하고(코드 46만 자, 중저가 폰 기준 2~3초),
// Tailwind CDN이 화면을 그리는 동안 스타일을 실시간으로 만들어요. 앱을 열 때마다 이 비용을 내지 않도록
// 두 가지를 여기서 미리 해 둡니다. 화면과 동작은 원본과 같아요.
//
//   1. <script type="text/babel"> → 미리 변환한 일반 <script> (Babel 3MB를 받을 필요도 없어짐)
//   2. Tailwind CDN + tailwind.config → 실제로 쓰는 클래스만 담은 <style>
//
// 사용: cd tools && npm install && npm run build   (원본과 결과가 맞는지 확인만: npm run check)
// 원본(src/index.html)은 그대로 브라우저에서 열어도 동작해요(CDN 방식) — 빌드 없이 빠르게 확인할 때 씀.
const fs = require('fs');
const path = require('path');
const Babel = require('@babel/standalone');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'index.html');
const OUT = path.join(ROOT, 'index.html');

const BABEL_CDN_RE = /[ \t]*<script src="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/babel-standalone\/[^"]+"><\/script>\n/;
const TAILWIND_CDN_RE = /[ \t]*<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>\n/;
const TAILWIND_CONFIG_RE = /[ \t]*<script>\s*tailwind\.config\s*=\s*(\{[\s\S]*?\});\s*<\/script>\n/;
const APP_SCRIPT_RE = /<script type="text\/babel" data-presets="react">\n?([\s\S]*?)<\/script>/;

function one(re, html, what) {
  const all = html.match(new RegExp(re.source, 'g')) || [];
  if (all.length !== 1) throw new Error(`빌드 실패: ${what}이(가) ${all.length}개 있어요(정확히 1개여야 함)`);
  return html.match(re);
}

// 공백·주석만 걷어내는 가벼운 압축(선택자 안의 공백 조합자는 건드리지 않음)
function squashCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .trim();
}

async function buildHtml(src) {
  if (!/type="text\/babel"/.test(src)) throw new Error('빌드 실패: 원본이 아니에요(text/babel 스크립트가 없음) — 이미 빌드된 파일인지 확인');
  const app = one(APP_SCRIPT_RE, src, '앱 스크립트(text/babel)');
  const cfgMatch = one(TAILWIND_CONFIG_RE, src, 'tailwind.config 스크립트');
  one(TAILWIND_CDN_RE, src, 'Tailwind CDN 스크립트');
  one(BABEL_CDN_RE, src, 'Babel CDN 스크립트');

  // 1) JSX 변환 — 브라우저에서 쓰던 것과 같은 버전·같은 설정(presets: react)
  const js = Babel.transform(app[1], { presets: ['react'], comments: false, sourceType: 'script', generatorOpts: { jsescOption: { minimal: true } } }).code;

  // 2) Tailwind — 원본의 tailwind.config를 그대로 읽어서, 원본 전체에서 쓰인 클래스만 뽑음
  const userCfg = new Function(`return (${cfgMatch[1]});`)();
  const twCfg = { ...userCfg, content: [{ raw: src, extension: 'html' }] };
  const result = await postcss([tailwindcss(twCfg)]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;', { from: undefined });
  const css = squashCss(result.css);

  let out = src
    .replace(BABEL_CDN_RE, '')
    .replace(TAILWIND_CDN_RE, '')
    .replace(TAILWIND_CONFIG_RE, '')
    // CDN은 스타일을 <head> 맨 끝에 붙였으므로 같은 자리에 둠(앱 고유 <style>보다 뒤)
    .replace('</head>', () => `<style data-tw>${css}</style>\n</head>`)
    .replace(APP_SCRIPT_RE, () => `<script>\n${js}\n</script>`);
  out = out.replace('<!DOCTYPE html>\n', () => '<!DOCTYPE html>\n<!-- 자동 생성 파일이에요. 직접 고치지 말고 src/index.html을 고친 뒤 `cd tools && npm run build` 하세요. -->\n');
  if (/text\/babel|cdn\.tailwindcss\.com|babel-standalone/.test(out)) throw new Error('빌드 실패: 결과에 Babel/Tailwind CDN 흔적이 남았어요');
  return out;
}

module.exports = { buildHtml };

if (require.main === module) {
  (async () => {
    const src = fs.readFileSync(SRC, 'utf8');
    const out = await buildHtml(src);
    if (process.argv.includes('--check')) {
      const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
      if (cur !== out) { console.error('index.html이 src/index.html과 맞지 않아요 — cd tools && npm run build 를 실행하세요.'); process.exit(1); }
      console.log('index.html이 최신이에요.');
      return;
    }
    fs.writeFileSync(OUT, out);
    console.log(`index.html 생성: ${(out.length / 1024).toFixed(0)}KB (원본 ${(src.length / 1024).toFixed(0)}KB)`);
  })().catch(e => { console.error(e.message || e); process.exit(1); });
}
