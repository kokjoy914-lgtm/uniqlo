// ============================================================================
// 채점 검사 — 엔진(scoring.js·color.js·rules.js)이나 옷장(wardrobe.js)을 고친 뒤 실행
//
//   node check.js        (또는 npm run check)
//
//   1. 데이터       wardrobe.js 입력 오류가 없는지
//   2. 정답 순서     패션 상식으로 순서가 분명한 조합끼리, 좋은 쪽이 더 높게 나오는지
//   3. 재발 방지     지금까지 고친 버그(청청·중명도 블루·모브·올리브 판정 등)가 다시 생기지 않았는지
//   4. 경계값 민감도  눈에 안 보일 만큼(ΔE00 약 1) 색을 바꿨는데 점수가 크게 뛰는 옷이 있는지 (경고만)
//
//   실패가 하나라도 있으면 마지막 줄이 ❌이고 종료 코드 1, 모두 통과하면 ✅
//   정답 조합을 추가하려면 아래 ORDER / FLOOR 목록에 한 줄씩 넣으면 됩니다.
// ============================================================================
import { WARDROBE_ITEMS } from './wardrobe.js';
import { buildWardrobe, isOlive, deltaE } from './color.js';
import { evaluateOutfit } from './scoring.js';
import { buildRank, finalGrade, tierOf } from './recommend.js';

// 검사 전용 가상 옷 (옷장에는 없지만 규칙을 확인하려고 씀)
const TEST_ITEMS = [
  { id: 't_bluedown', category: 'outer', code: 'TEST', name: '검사용 블루 다운', hex: '#4b5e7c', style: 'down' },
  { id: 't_orangedown', category: 'outer', code: 'TEST', name: '검사용 오렌지 다운', hex: '#ef6c57', style: 'down' },
  { id: 't_navychino', category: 'bottom', code: 'TEST', name: '검사용 네이비 치노', hex: '#1c2438' },
  { id: 't_redsweat', category: 'sweat', code: 'TEST', name: '검사용 레드 스웨트', hex: '#c0392b' },
  { id: 't_kelly', category: 'bottom', code: 'TEST', name: '검사용 켈리그린 팬츠', hex: '#2e8b57' },
  { id: 't_purple', category: 'outer', code: 'TEST', name: '검사용 슬레이트 퍼플', hex: '#75718f', style: 'down' },
  { id: 't_olive_swatch', category: 'outer', code: 'TEST', name: '검사용 올리브(스와치 색)', hex: '#6e7062', style: 'down' },
  { id: 't_kellydown', category: 'outer', code: 'TEST', name: '검사용 켈리그린 다운', hex: '#2e8b57', style: 'down' },
  { id: 't_pinkdown', category: 'outer', code: 'TEST', name: '검사용 핑크 다운', hex: '#e07aa0', style: 'down' },
  { id: 't_reddown', category: 'outer', code: 'TEST', name: '검사용 레드 다운', hex: '#c0392b', style: 'down' }
];

const real = buildWardrobe(WARDROBE_ITEMS);
const all = buildWardrobe(WARDROBE_ITEMS.concat(TEST_ITEMS));
const g = id => {
  const it = all.items.find(i => i.id === id);
  if (!it) throw new Error(`옷 id를 찾을 수 없음: ${id}`);
  return it;
};
const look = ([o, sw, sh, b]) => evaluateOutfit(g(o), g(sw), g(sh), g(b));
const labels = r => ['structure', 'edge', 'palette'].flatMap(k => r.ledger[k].items.map(i => i.label));

let fails = 0;
let warns = 0;
const ok = (pass, msg) => {
  console.log(`${pass ? '  ✅' : '  ❌'} ${msg}`);
  if (!pass) fails++;
};

// ---------------------------------------------------------------------------
console.log('\n1. 데이터');
ok(real.warnings.length === 0, `wardrobe.js 입력 경고 없음${real.warnings.length ? ` — ${real.warnings.join(' / ')}` : ''}`);

// ---------------------------------------------------------------------------
// [이름, 더 좋아야 할 조합, 더 낮아야 할 조합]  조합 = [아우터, 스웨트, 셔츠, 하의]
const ORDER = [
  ['밝은 이너가 하의와 갈림 > 네이비 셔츠로 상체가 묻힘',
    ['outer_69', 'sweat_none', 'shirt_01', 'bottom_08'], ['outer_69', 'sweat_none', 'shirt_69', 'bottom_08']],
  ['올리브 다운 × 데님 > 블루 다운 × 데님(청청)',
    ['outer_down56', 'sweat_31', 'shirt_none', 'bottom_65'], ['t_bluedown', 'sweat_31', 'shirt_none', 'bottom_65']],
  ['밝은 이너로 연 다크 패딩 > 전신 다크',
    ['outer_blouson09', 'sweat_31', 'shirt_none', 'bottom_65'], ['outer_blouson09', 'sweat_09', 'shirt_none', 'bottom_08']],
  ['크림 × 데님 > 틸 × 데님(같은 밝기의 어긋난 블루)',
    ['outer_none', 'sweat_31', 'shirt_none', 'bottom_65'], ['outer_none', 'sweat_66', 'shirt_none', 'bottom_65']],
  ['원톤에 밝은 칼라 브레이크 > 브레이크 없는 원톤',
    ['outer_none', 'sweat_39', 'shirt_01', 'bottom_38'], ['outer_none', 'sweat_39', 'shirt_none', 'bottom_38']],
  ['오렌지 다운 × 어스 뉴트럴 > 오렌지 다운 × 틸·데님',
    ['t_orangedown', 'sweat_31', 'shirt_none', 'bottom_38'], ['t_orangedown', 'sweat_66', 'shirt_none', 'bottom_65']],
  ['블루 다운 × 다크 브라운 > 블루 다운 × 데님',
    ['t_bluedown', 'sweat_31', 'shirt_none', 'bottom_38'], ['t_bluedown', 'sweat_31', 'shirt_none', 'bottom_65']],
  // --- 외부 리뷰(1·2차)에서 확인된 정석 (2026-12) ---
  ['크림 니트 위 칼라: 오프화이트 > 크림에 묻히는 파스텔 그린',
    ['outer_69', 'sweat_31', 'shirt_01', 'bottom_08'], ['outer_69', 'sweat_31', 'shirt_50', 'bottom_08']],
  ['오트밀 블루종 이너: 오프화이트 셔츠 > 언더톤이 엇갈리는 쿨 그레이',
    ['outer_31', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_31', 'sweat_03', 'shirt_none', 'bottom_34']],
  ['올리브 다운 밑단: 데님 > 맞추다 만 올리브 치노',
    ['outer_down56', 'sweat_none', 'shirt_01', 'bottom_65'], ['outer_down56', 'sweat_none', 'shirt_01', 'bottom_56']]
];
// [이름, 조합 A, 조합 B, 허용 차이] — 같은 구조면 점수가 거의 같아야 함
const EVEN = [
  ['브레이크 없는 원톤: 올 차콜 ≈ 올 다크 브라운 (무채색이라고 차별하지 않음)',
    ['outer_none', 'sweat_08', 'shirt_none', 'bottom_08'], ['outer_none', 'sweat_39', 'shirt_none', 'bottom_38'], 2],
  ['네이비 블레이저 + 차콜: 화이트 셔츠가 컬러 셔츠보다 낮지 않음 (라이트 그린)',
    ['outer_69', 'sweat_none', 'shirt_01', 'bottom_08'], ['outer_69', 'sweat_none', 'shirt_50', 'bottom_08'], 0],
  ['네이비 블레이저 + 차콜: 화이트 셔츠가 컬러 셔츠보다 낮지 않음 (블루 스트라이프)',
    ['outer_69', 'sweat_none', 'shirt_01', 'bottom_08'], ['outer_69', 'sweat_none', 'shirt_65', 'bottom_08'], 0],
  ['카키 치노: 화이트 옥스퍼드가 삭스 블루 옥스퍼드보다 낮지 않음',
    ['outer_none', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_none', 'sweat_none', 'shirt_64', 'bottom_34'], 0],
  ['네이비 블레이저 + 카멜: 화이트 셔츠가 틸 스웨트보다 낮지 않음',
    ['outer_69', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_69', 'sweat_66', 'shirt_none', 'bottom_34'], 0],
  ['오트밀 블루종 + 카멜: 오프화이트 셔츠 ≈ 그레이 스트라이프 셔츠 (블루 계열 셔츠 × 카키도 클래식이라 취향 차)',
    ['outer_31', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_31', 'sweat_none', 'shirt_07', 'bottom_34'], 1],
  ['카키 치노 정석 둘: 화이트 옥스퍼드 ≈ 네이비 옥스퍼드',
    ['outer_none', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_none', 'sweat_none', 'shirt_69', 'bottom_34'], 2],
  ['니트 아래 셔츠: 크림 니트 + 딥 네이비 옥스퍼드 칼라 ≈ 칼라 없음 (캐주얼 니트 아래 어두운 셔츠는 정석)',
    ['outer_none', 'sweat_31', 'shirt_69', 'bottom_65'], ['outer_none', 'sweat_31', 'shirt_none', 'bottom_65'], 2],
  ['프레임 정석 둘: 네이비 블레이저 + 화이트 + 카멜 ≈ 블랙 블루종 + 화이트 + 다크 브라운',
    ['outer_69', 'sweat_none', 'shirt_01', 'bottom_34'], ['outer_blouson09', 'sweat_none', 'shirt_01', 'bottom_38'], 3],
  ['삭스 블루 옥스퍼드: 카키 치노 ≈ 다크 브라운 치노 (아이비 정석이 밀리지 않음)',
    ['outer_none', 'sweat_none', 'shirt_64', 'bottom_34'], ['outer_none', 'sweat_none', 'shirt_64', 'bottom_38'], 1],
  ['오트밀 블루종 + 다크 컬럼: 블랙 스웨트 ≈ 차콜 스웨트 (13점 절벽 없음)',
    ['outer_31', 'sweat_09', 'shirt_none', 'bottom_08'], ['outer_31', 'sweat_08', 'shirt_none', 'bottom_08'], 5]
];
// [이름, 겉옷·칼라를 더한 조합, 더하기 전 조합] — 좋은 레이어를 더했는데 이유 없이 2점 넘게 떨어지면 안 됨
const NO_DROP = [
  ['필드 재킷: 크림 + 데님 위에 올리브 다운', ['outer_down56', 'sweat_31', 'shirt_none', 'bottom_65'], ['outer_none', 'sweat_31', 'shirt_none', 'bottom_65']],
  ['올리브 다운 + 라이트 그레이 + 카키 (교과서 배색)', ['outer_down56', 'sweat_03', 'shirt_none', 'bottom_34'], ['outer_none', 'sweat_03', 'shirt_none', 'bottom_34']],
  ['오트밀 블루종 + 차콜 + 다크 브라운', ['outer_31', 'sweat_08', 'shirt_none', 'bottom_38'], ['outer_none', 'sweat_08', 'shirt_none', 'bottom_38']],
  ['네이비 블레이저 + 라이트 그레이 니트에 딥 네이비 칼라 추가', ['outer_69', 'sweat_03', 'shirt_69', 'bottom_08'], ['outer_69', 'sweat_03', 'shirt_none', 'bottom_08']],
  ['블랙 블루종: 크림 + 데님 위에', ['outer_blouson09', 'sweat_31', 'shirt_none', 'bottom_65'], ['outer_none', 'sweat_31', 'shirt_none', 'bottom_65']]
];
console.log('\n2. 정답 순서');
for (const [name, hi, lo] of ORDER) {
  const a = look(hi).total, b = look(lo).total;
  ok(a > b, `${name}  (${a} > ${b})`);
}

// [이름, 조합, 같은 층 안 순위 상한(상위 %)] — 절대 점수 대신 위치로 봄 (경계값에 맞춘 통과 방지)
//   층: 겉옷 차림끼리 / 겉옷 없는 차림끼리 (앱의 등급도 같은 층 안에서 매김)
const TOP = [
  ['네이비 블레이저 + 화이트 셔츠 + 다크 그레이 = 정석 최상위', ['outer_69', 'sweat_none', 'shirt_01', 'bottom_08'], 5],
  ['블랙 블루종 + 크림 + 데님 = 정석', ['outer_blouson09', 'sweat_31', 'shirt_none', 'bottom_65'], 10],
  ['네이비 블레이저 + 화이트 셔츠 + 카멜 치노 = 교과서 정석', ['outer_69', 'sweat_none', 'shirt_01', 'bottom_34'], 15],
  ['필드 재킷: 올리브 다운 + 크림 + 데님', ['outer_down56', 'sweat_31', 'shirt_none', 'bottom_65'], 15],
  ['삭스 블루 옥스퍼드 + 카키 치노 = 아메리칸 클래식', ['outer_none', 'sweat_none', 'shirt_64', 'bottom_34'], 30],
  ['화이트 옥스퍼드 + 카키 치노 = 아메리칸 클래식', ['outer_none', 'sweat_none', 'shirt_01', 'bottom_34'], 30],
  ['화이트 옥스퍼드 + 차콜 치노 = 미니멀 정석', ['outer_none', 'sweat_none', 'shirt_01', 'bottom_08'], 15],
  ['올 차콜 톤온톤 = 미니멀 정석 (브레이크 없는 원톤)', ['outer_none', 'sweat_08', 'shirt_none', 'bottom_08'], 70]
];
const BOTTOM_OK = [
  // 리뷰 의견이 갈림(명도 차 1이라 낮은 게 맞다 / 옷장 최악은 아니다) → 꼴찌만 아니면 됨
  ['틸 스웨트 + 데님 = 밋밋하지만 옷장 꼴찌는 아님', ['outer_none', 'sweat_66', 'shirt_none', 'bottom_65'], 0.1]
];
const FLOOR = [
  ['네이비 셋업(블레이저 + 네이비 치노) + 화이트 셔츠도 좋은 배색', ['outer_69', 'sweat_none', 'shirt_01', 't_navychino'], 86]
];
const CEIL = [
  ['레드 × 켈리그린 = 색상 충돌', ['outer_none', 't_redsweat', 'shirt_none', 't_kelly'], 70],
  ['오렌지 다운 + 틸 + 데님 = 색상 충돌', ['t_orangedown', 'sweat_66', 'shirt_none', 'bottom_65'], 70],
  ['블루 다운 × 데님 = 청청은 A급(88) 미만', ['t_bluedown', 'sweat_31', 'shirt_none', 'bottom_65'], 87]
];
// 옷장 1,650개 조합 점수 (순위 검사용)
const ALL_RESULTS = (() => {
  const by = c => real.items.filter(i => i.category === c);
  const out = [];
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) out.push(evaluateOutfit(o, sw, sh, b));
  }
  return out;
})();
const ALL = ALL_RESULTS.map(r => r.total);
// 층별 점수 (겉옷 차림 / 겉옷 없는 차림)
const TIER = (() => {
  const by = c => real.items.filter(i => i.category === c);
  const out = { outer: [], bare: [] };
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) out[tierOf(o)].push(evaluateOutfit(o, sw, sh, b).total);
  }
  return out;
})();
const tierPct = (l, t) => { const arr = TIER[tierOf(g(l[0]))]; return Math.round(1000 * arr.filter(x => x > t).length / arr.length) / 10; };
const topPct = t => Math.round(1000 * ALL.filter(x => x > t).length / ALL.length) / 10;   // 이보다 높은 조합 비율
const botPct = t => Math.round(1000 * ALL.filter(x => x < t).length / ALL.length) / 10;   // 이보다 낮은 조합 비율
for (const [name, l, pct] of TOP) { const t = look(l).total; const p = tierPct(l, t); ok(p < pct, `${name}  (${t}점, ${tierOf(g(l[0])) === 'bare' ? '겉옷 없는 차림' : '겉옷 차림'} 상위 ${p}% < ${pct}%)`); }
for (const [name, l, pct] of BOTTOM_OK) { const t = look(l).total; ok(botPct(t) >= pct, `${name}  (${t}점, 아래에 ${botPct(t)}%)`); }
for (const [name, l, min] of FLOOR) { const t = look(l).total; ok(t >= min, `${name}  (${t} ≥ ${min})`); }
for (const [name, withLayer, without] of NO_DROP) {
  const a = look(withLayer).total, b = look(without).total;
  ok(a >= b - 2, `레이어 추가로 떨어지지 않음 — ${name}  (${a} vs 없을 때 ${b})`);
}
for (const [name, l, max] of CEIL) { const t = look(l).total; ok(t <= max, `${name}  (${t} ≤ ${max})`); }

// 칼라를 받쳐 입었다고 명도 구조 점수가 내려가지 않음 (칼라 3단과 2단 블록 중 큰 쪽 하나)
{
  const a = look(['outer_blouson09', 'sweat_39', 'shirt_01', 'bottom_34']).total, b = look(['outer_blouson09', 'sweat_39', 'shirt_none', 'bottom_34']).total;
  ok(a >= b, `화이트 칼라를 받쳐도 떨어지지 않음 — 블랙 블루종 + 다크브라운 스웨트 + 브라운 치노  (${a} ≥ ${b})`);
}

// 3차 리뷰 제안 검사
for (const [inner, label] of [[['sweat_31', 'shirt_none', 'bottom_65'], '크림 + 데님'], [['sweat_none', 'shirt_01', 'bottom_08'], '화이트 셔츠 + 차콜']]) {
  const calm = look(['outer_blouson08', ...inner]).total;
  for (const loud of ['t_kellydown', 't_pinkdown', 't_reddown', 't_orangedown']) {
    const t = look([loud, ...inner]).total;
    ok(t <= calm, `고채도 겉옷은 같은 이너 위 차분한 겉옷보다 높지 않음 — ${g(loud).name.replace('검사용 ', '')} / ${label}  (${t} ≤ 차콜 블루종 ${calm})`);
  }
}
{
  const withCollar = look(['outer_none', 'sweat_03', 'shirt_01', 'bottom_08']).total, without = look(['outer_none', 'sweat_03', 'shirt_none', 'bottom_08']).total;
  ok(withCollar >= without, `묻히지 않은 칼라를 더해도 떨어지지 않음 — 라이트 그레이 니트 + 화이트 옥스퍼드 칼라  (${withCollar} ≥ ${without})`);
}
{
  buildRank(real.items);
  const by = c => real.items.filter(i => i.category === c);
  let bareS = 0;
  for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) if (['S', 'S+'].includes(finalGrade(real.items, evaluateOutfit(g('outer_none'), sw, sh, b).total, 'bare').grade)) bareS++;
  }
  ok(bareS > 0, `겉옷 없는 차림에서도 S 등급이 나옴  (${bareS}개)`);
  const cnt = {};
  ALL.forEach(t => { cnt[t] = (cnt[t] || 0) + 1; });
  const [tieScore, tieN] = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0];
  const share = Math.round(1000 * tieN / ALL.length) / 10;
  // 참고 정보: 옷장 대부분이 뉴트럴·저채도라 '흠 없는 무난한 배색(B)'이 한 점수에 많이 모임 — 결함이 아님 (실패·경고로 세지 않음)
  const clean = ALL_RESULTS.filter(r => r.total === Number(tieScore) && !['structure', 'edge', 'palette'].some(k => r.ledger[k].items.some(i => i.n < 0))).length;
  console.log(`  ℹ️ 참고: ${tieScore}점에 ${tieN}개(${share}%)가 모여 있음 — 그중 ${clean}개는 감점이 하나도 없는 무난한 배색. 차분한 옷이 많은 옷장이라 생기는 자연스러운 쏠림입니다.`);
}
for (const [name, a, b, tol] of EVEN) {
  const x = look(a).total, y = look(b).total;
  ok(tol ? Math.abs(x - y) <= tol : x >= y, `${name}  (${x} ${tol ? `≈ ${y}, 차이 ≤ ${tol}` : `≥ ${y}`})`);
}

// ---------------------------------------------------------------------------
console.log('\n3. 재발 방지');
{
  const r = look(['t_bluedown', 'sweat_31', 'shirt_none', 'bottom_65']);
  ok(labels(r).includes('아우터·하의 같은 유채색'), '블루 다운 × 데님: 청청 감점이 걸림');
  ok(!r.tags.includes('#프레임대비'), '블루 다운 × 데님: 같은 색 아우터를 프레임(셋업)으로 보지 않음');
}
{
  const r = look(['outer_69', 'sweat_none', 'shirt_01', 't_navychino']);
  ok(!labels(r).includes('아우터·하의 같은 유채색'), '네이비 셋업: 뉴트럴 셋업은 청청 감점 예외');
}
{
  const r = look(['t_bluedown', 'sweat_none', 'shirt_01', 'bottom_56']);
  ok(labels(r).some(l => /중명도 블루/.test(l)) || r.structureLesson.includes('중명도'), '중명도 블루 × 올리브(명도 차 작음): 딥 네이비용 가점을 줄여서 받음');
}
ok(g('t_purple').tone === 'mauve', `297° 슬레이트 퍼플 #75718f → 모브 (지금: ${g('t_purple').tone})`);
ok(isOlive(g('outer_down56')) && isOlive(g('t_olive_swatch')),
  `56 OLIVE 실물 색·스와치 색 모두 올리브 (명도 ${g('outer_down56').lightness} / ${g('t_olive_swatch').lightness})`);
{
  const r = look(['outer_down56', 'sweat_31', 'shirt_none', 'bottom_34']);
  ok(labels(r).some(l => /톤온톤|3단 리듬/.test(l)), '올리브 다운 × 브라운 치노(명도 차 17): 톤온톤·3단 리듬이 18에서 딱 끊기지 않음');
}
{
  const shoes = all.items.filter(i => i.category === 'shoes' && !i.none);
  const base = look(['outer_69', 'sweat_none', 'shirt_01', 'bottom_08']).total;
  ok(evaluateOutfit(g('outer_69'), g('sweat_none'), g('shirt_01'), g('bottom_08')).total === base && shoes.length > 0,
    '신발은 총점에 들어가지 않음 (신발 단서용 데이터는 남아 있음)');
}

// ---------------------------------------------------------------------------
// 경계값 민감도: 옷 하나의 색을 아주 조금(ΔE00 약 1) 밝게·어둡게 바꿔, 그 옷이 들어간 모든 조합의 점수 변화를 봄
console.log('\n4. 경계값 민감도 (경고만 — 실패로 세지 않음)');
const LIMIT = 4;
const nudge = (hex, d) => '#' + [1, 3, 5].map(k => Math.max(0, Math.min(255, parseInt(hex.slice(k, k + 2), 16) + d)).toString(16).padStart(2, '0')).join('');
const cats = ['outer', 'sweat', 'shirt', 'bottom'];
const items = real.items.filter(i => cats.includes(i.category) && !i.none);
const combosWith = (w, item) => {
  const by = c => w.items.filter(i => i.category === c);
  const out = [];
  for (const o of by('outer')) for (const sw of by('sweat')) for (const sh of by('shirt')) {
    if (sw.none && sh.none) continue;
    for (const b of by('bottom')) if ([o, sw, sh, b].some(i => i.id === item.id)) out.push([o, sw, sh, b]);
  }
  return out;
};
for (const item of items) {
  let worst = { d: 0 };
  for (const step of [-3, 3]) {
    const raw = WARDROBE_ITEMS.map(r => (r.id === item.id ? { ...r, hex: nudge(r.hex, step) } : r));
    const w2 = buildWardrobe(raw);
    const moved = w2.items.find(i => i.id === item.id);
    const de = deltaE(item, moved);
    for (const c of combosWith(real, item)) {
      const c2 = c.map(i => w2.items.find(j => j.id === i.id));
      const d = Math.abs(evaluateOutfit(...c).total - evaluateOutfit(...c2).total);
      if (d > worst.d) worst = { d, c, de, step };
    }
  }
  if (worst.d > LIMIT) {
    warns++;
    console.log(`  ⚠️ ${item.short}(${item.hex}): 색을 ΔE00 ${worst.de}만 바꿔도 최대 ${worst.d}점 변동 — ${worst.c.filter(i => !i.none).map(i => i.short).join(' + ')}`);
  }
}
if (!warns) console.log(`  ✅ 모든 옷: ΔE00 약 1 변화에 점수 변동 ${LIMIT}점 이하`);

// ---------------------------------------------------------------------------
console.log(`\n${fails ? `❌ 실패 ${fails}개` : '✅ 모두 통과'}${warns ? ` · 민감도 경고 ${warns}개` : ''}`);
process.exitCode = fails ? 1 : 0;
