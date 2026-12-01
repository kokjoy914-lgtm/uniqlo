// index.html의 PURE LOGIC 블록만 잘라 Node에서 불러온다 (브라우저·DOM 없이 채점 엔진을 검증하기 위함)
const fs = require('fs');
const path = require('path');

function loadEngine() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  // 마커 주석 형식(// ==== PURE LOGIC START / // PURE LOGIC START)에 상관없이 그 주석 줄의 시작부터 자른다
  const start = html.lastIndexOf('//', html.indexOf('PURE LOGIC START'));
  const end = html.indexOf('// ==== PURE LOGIC END');
  if (start < 0 || end < 0) throw new Error('PURE LOGIC 블록을 찾지 못했습니다');
  const names = ['CATEGORIES', 'DEFAULT_ITEMS', 'DEFAULT_SHOES', 'SCORE_RULES', 'buildWardrobe', 'csvToRawItems', 'analyzeColor',
    'deriveTone', 'deltaE', 'evaluateOutfit', 'getWearingMode', 'NONE_SHOES'];
  const ctx = {};
  new Function('ctx', `${html.slice(start, end)}\n;Object.assign(ctx, { ${names.join(', ')} });`)(ctx);
  return ctx;
}

// DEFAULT_ITEMS 기준 전수 조합 (스웨트·셔츠 둘 다 안 입음은 제외)
function allCombos(E, items) {
  const by = c => items.filter(i => i.category === c);
  const out = [];
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) for (const f of by('shoes')) out.push({ o, sw, sh, b, f, r: E.evaluateOutfit(o, sw, sh, b, f) });
  }
  return out;
}

module.exports = { loadEngine, allCombos };
