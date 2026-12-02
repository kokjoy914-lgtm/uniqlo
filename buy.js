// ============================================================================
// 새 옷 색 고르기 — 후보 색을 옷장에 가상으로 넣고, 지금 옷들과의 모든 조합을 채점해 비교합니다
//
//   방법 1) 아래 CANDIDATES를 고친 뒤:   node buy.js
//   방법 2) 명령에 바로 적기:            node buy.js 하의 "코듀로이 팬츠" "08 DARK GRAY=#4a4a4a" "34 BROWN=#8b6b4a"
//           종류: 아우터 / 스웨트 / 셔츠 / 하의 (outer / sweat / shirt / bottom)
//           아우터는 --style=down 처럼 모양을 줄 수 있음 (blazer / coat / blouson / vest / jacket / down)
//
//   보여 주는 것
//     1. 후보별 요약   평균 점수 · 상위 10개 평균 · S·A등급 조합 수(같은 층 기준)
//                      · 새 1등 조합 수: 같은 차림에서 지금 옷장의 같은 종류 옷보다 더 좋은 선택이 되는 횟수
//                        (이미 비슷한 옷이 있으면 이 숫자가 작음 = 사도 새로 생기는 선택지가 적음)
//     2. 1:1 대결      같은 이너·하의(나머지 옷)에서 후보끼리 점수 비교
//     3. 겹침          지금 옷장의 같은 종류 옷과의 색차(ΔE00) — 6 미만이면 사실상 같은 색
//     4. 궁합          후보별로 잘 맞는 옷 / 피할 옷 (그 옷과 함께 입은 조합의 평균 점수)
//     5. 흔들림 검사   후보 색을 눈에 안 보일 만큼(ΔE00 약 1) 바꿔도 순서가 같은지
// ============================================================================
import { WARDROBE_ITEMS } from './wardrobe.js';
import { buildWardrobe, deltaE } from './color.js';
import { evaluateOutfit } from './scoring.js';
import { buildRank, finalGrade, tierOf } from './recommend.js';

// ---- 방법 1: 여기 후보를 적으세요 ------------------------------------------
const CANDIDATES = {
  category: 'bottom',                // outer / sweat / shirt / bottom
  name: '코듀로이 팬츠',              // 예시 — 사려는 옷으로 바꾸세요
  style: '',                         // 아우터만 (blazer / coat / blouson / vest / jacket / down)
  colors: [
    { code: '08 DARK GRAY', hex: '#4a4a4a' },
    { code: '36 BROWN', hex: '#6b4f3a' },
    { code: '69 NAVY', hex: '#262f45' }
  ]
};
// ---------------------------------------------------------------------------

const KO = { 아우터: 'outer', 스웨트: 'sweat', 셔츠: 'shirt', 하의: 'bottom', outer: 'outer', sweat: 'sweat', shirt: 'shirt', bottom: 'bottom' };
const CAT_KO = { outer: '아우터', sweat: '스웨트', shirt: '셔츠', bottom: '하의' };

function readArgs() {
  const args = process.argv.slice(2);
  if (!args.length) return CANDIDATES;
  const style = (args.find(a => a.startsWith('--style=')) || '').slice(8) || undefined;
  const rest = args.filter(a => !a.startsWith('--'));
  const [cat, name, ...colors] = rest;
  return {
    category: KO[cat],
    name,
    style,
    colors: colors.map(c => {
      const i = c.lastIndexOf('=');
      return { code: c.slice(0, i).trim(), hex: c.slice(i + 1).trim() };
    })
  };
}

const fail = msg => { console.error(`❌ ${msg}`); process.exit(1); };
const C = readArgs();
if (!C.category) fail('종류는 아우터 / 스웨트 / 셔츠 / 하의 중 하나여야 해요.');
if (!C.colors.length) fail('후보 색을 하나 이상 적어 주세요. 예: "56 OLIVE=#6c6e60"');
for (const c of C.colors) if (!/^#[0-9a-f]{6}$/i.test(c.hex)) fail(`색상값 형식이 틀렸어요: ${c.code} ${c.hex} (#RRGGBB 형식, 예: #6c6e60)`);

const rawOf = (c, k, hex = c.hex) => ({
  id: `buy_${k}`, category: C.category, code: c.code, name: C.name, short: `${c.code} ${C.name}`,
  hex, ...(C.category === 'outer' && C.style ? { style: C.style } : {})
});
const CATS = ['outer', 'sweat', 'shirt', 'bottom'];

// 후보 하나를 옷장에 넣었을 때, 후보가 들어간 모든 조합을 채점
function scoreCandidate(raw) {
  const w = buildWardrobe(WARDROBE_ITEMS.concat(raw));
  const cand = w.items.find(i => i.id === raw.id);
  const by = c => (c === C.category ? [cand] : w.items.filter(i => i.category === c));
  const rows = [];
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) {
      const look = { outer: o, sweat: sw, shirt: sh, bottom: b };
      const ctx = CATS.filter(c => c !== C.category).map(c => look[c].id).join('|');
      rows.push({ look, ctx, total: evaluateOutfit(o, sw, sh, b).total });
    }
  }
  return { w, cand, rows };
}

// 같은 차림(나머지 옷)에서 지금 옷장의 같은 종류 옷 중 최고점
function existingBest() {
  const w = buildWardrobe(WARDROBE_ITEMS);
  const by = c => w.items.filter(i => i.category === c);
  const best = new Map();
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) {
      const look = { outer: o, sweat: sw, shirt: sh, bottom: b };
      const ctx = CATS.filter(c => c !== C.category).map(c => look[c].id).join('|');
      const t = evaluateOutfit(o, sw, sh, b).total;
      if (!best.has(ctx) || t > best.get(ctx)) best.set(ctx, t);
    }
  }
  return { w, best };
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
const nameOf = i => (i.none ? `${CAT_KO[i.category]} 없음` : i.short);

console.log(`\n🛍️  새 ${CAT_KO[C.category]} 후보 비교 — ${C.name} (${C.colors.length}색)`);
console.log('   점수는 앱과 같은 엔진으로 계산했고, 후보가 들어간 조합만 셉니다.\n');

const { w: base, best } = existingBest();
const results = C.colors.map((c, k) => {
  const raw = rawOf(c, k);
  const { w, cand, rows } = scoreCandidate(raw);
  buildRank(w.items);
  const grades = rows.map(r => finalGrade(w.items, r.total, tierOf(r.look.outer)).grade);
  const ts = rows.map(r => r.total);
  const newBest = rows.filter(r => r.total > (best.get(r.ctx) ?? -1)).length;
  return { c, raw, cand, rows, ts, grades, newBest };
});

// 1. 요약
console.log('1. 후보별 요약');
console.log('   후보              명도 채도   평균  상위10  S·S+   A   새 1등 조합');
for (const r of results) {
  const top10 = mean([...r.ts].sort((a, b) => b - a).slice(0, 10));
  const s = r.grades.filter(g => g === 'S' || g === 'S+').length, a = r.grades.filter(g => g === 'A').length;
  console.log(`   ${r.c.code.padEnd(16)} ${String(r.cand.lightness).padStart(4)} ${String(r.cand.chroma).padStart(4)}   ${f1(mean(r.ts)).padStart(5)}  ${f1(top10).padStart(5)}  ${String(s).padStart(4)}  ${String(a).padStart(3)}   ${r.newBest}/${r.rows.length} (${Math.round(100 * r.newBest / r.rows.length)}%)`);
}

// 2. 1:1 대결
if (results.length > 1) {
  console.log('\n2. 1:1 대결 (같은 나머지 옷에서 점수 비교: 승-패-무, 평균 차)');
  for (let i = 0; i < results.length; i++) for (let j = i + 1; j < results.length; j++) {
    const A = results[i], B = results[j];
    const mb = new Map(B.rows.map(r => [r.ctx, r.total]));
    let win = 0, lose = 0, tie = 0, sum = 0;
    for (const r of A.rows) { const d = r.total - mb.get(r.ctx); sum += d; if (d > 0) win++; else if (d < 0) lose++; else tie++; }
    const avg = sum / A.rows.length;
    const verdict = Math.abs(avg) < 1 ? '→ 거의 같음 (취향 차이)' : `→ ${avg > 0 ? A.c.code : B.c.code} 우세`;
    console.log(`   ${A.c.code} vs ${B.c.code}: ${win}-${lose}-${tie}, 평균 ${avg > 0 ? '+' : ''}${f1(avg)} ${verdict}`);
  }
}

// 3. 겹침
console.log(`\n3. 지금 옷장의 ${CAT_KO[C.category]}와 겹침 (ΔE00: 6 미만 사실상 같은 색, 6~10 비슷함, 10 이상 다른 색)`);
const same = base.items.filter(i => i.category === C.category && !i.none);
for (const r of results) {
  const near = same.map(i => ({ i, d: deltaE(r.cand, i) })).sort((x, y) => x.d - y.d);
  const top = near[0];
  const tag = !top ? '' : top.d < 6 ? '⚠️ 거의 같은 옷이 이미 있음' : top.d < 10 ? '비슷한 옷이 있음' : '새로운 색';
  console.log(`   ${r.c.code.padEnd(16)} 가장 가까운 옷: ${top ? `${top.i.short} (ΔE00 ${top.d})` : '없음'}  ${tag}`);
}

// 4. 궁합
console.log('\n4. 궁합 — 그 옷과 함께 입은 조합의 평균 점수');
for (const r of results) {
  console.log(`   [${r.c.code}]`);
  for (const cat of CATS.filter(c => c !== C.category)) {
    const avgBy = new Map();
    for (const row of r.rows) {
      const it = row.look[cat];
      if (!avgBy.has(it.id)) avgBy.set(it.id, { it, ts: [] });
      avgBy.get(it.id).ts.push(row.total);
    }
    const list = [...avgBy.values()].filter(x => !x.it.none || cat === 'outer').map(x => ({ ...x, m: mean(x.ts) })).sort((a, b) => b.m - a.m);
    if (list.length < 2) continue;
    const good = list.slice(0, 2).map(x => `${nameOf(x.it)} ${f1(x.m)}`).join(', ');
    const bad = list.slice(-2).reverse().map(x => `${nameOf(x.it)} ${f1(x.m)}`).join(', ');
    console.log(`     ${CAT_KO[cat].padEnd(3)} 잘 맞음: ${good}  |  피할 것: ${bad}`);
  }
  const top = [...r.rows].sort((a, b) => b.total - a.total).slice(0, 3)
    .map(x => `${x.total} ${CATS.map(c => x.look[c]).filter(i => !i.none).map(i => i.short).join(' + ')}`);
  console.log(`     최고 조합: ${top.join('  /  ')}`);
}

// 5. 흔들림 검사
if (results.length > 1) {
  const nudge = (hex, d) => '#' + [1, 3, 5].map(k => Math.max(0, Math.min(255, parseInt(hex.slice(k, k + 2), 16) + d)).toString(16).padStart(2, '0')).join('');
  const order = list => list.map((x, k) => [k, x]).sort((a, b) => b[1] - a[1]).map(x => x[0]).join('>');
  const baseOrder = order(results.map(r => mean(r.ts)));
  const flips = [];
  for (const step of [-3, 3]) for (let k = 0; k < results.length; k++) {
    const means = results.map((r, j) => (j === k ? mean(scoreCandidate(rawOf(r.c, j, nudge(r.c.hex, step))).rows.map(x => x.total)) : mean(r.ts)));
    if (order(means) !== baseOrder) flips.push(`${results[k].c.code} ${step > 0 ? '밝게' : '어둡게'}`);
  }
  console.log(`\n5. 흔들림 검사 (후보 색을 ΔE00 약 1만큼 밝게·어둡게 바꿔 평균 점수 순서 비교)`);
  console.log(flips.length
    ? `   ⚠️ 순서가 바뀜: ${flips.join(', ')} — 차이가 색상값 오차 수준이라 취향으로 고르셔도 됩니다`
    : '   ✅ 순서가 그대로 — 색상값의 작은 오차에 흔들리지 않는 결론입니다');
}

console.log('\n※ 점수는 색 조합만 봅니다(핏·소재·얼굴색 제외). 평균 차이가 1점 안쪽이면 취향으로 고르셔도 됩니다.\n');
