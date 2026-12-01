// 순수 배색 채점 엔진 테스트: node --test tests/
// index.html의 PURE LOGIC 블록만 불러와 브라우저 없이 검증한다.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine, allCombos } = require('./load-engine');

const E = loadEngine();
const wardrobe = E.buildWardrobe(E.DEFAULT_ITEMS);
const items = wardrobe.items;
const get = (id, list = items) => {
  const it = list.find(i => i.id === id);
  assert.ok(it, `아이템 ${id} 없음`);
  return it;
};
const ev = (ids, list = items) => E.evaluateOutfit(...ids.map(id => get(id, list)));
const labels = (r, k) => r.ledger[k].items.map(i => i.label);
const has = (r, k, re) => r.ledger[k].items.find(i => re.test(i.label));
const ALL = allCombos(E, items);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// 테스트용 옷장: 기본 옷 + 직접 만든 행(시트 한 줄과 같은 형식)
const custom = rows => E.buildWardrobe(E.DEFAULT_ITEMS.concat(rows)).items;

test('기본 옷장: 경고 없이 5개 카테고리(신발 기본값 포함)를 만든다', () => {
  assert.deepEqual(wardrobe.warnings, []);
  for (const c of E.CATEGORIES) assert.ok(items.some(i => i.category === c && !i.none), `${c} 없음`);
  assert.deepEqual(items.filter(i => i.category === 'shoes' && !i.none).map(i => i.hex), ['#f4f1ea', '#1f2022', '#3b2820', '#9b9c9e']);
  assert.ok(get('shoes_none').none);
});

test('시트 하위 호환: 예전 열(length·chest·style)이 있어도 경고 없이 읽고, 채점 데이터에 남기지 않는다', () => {
  const csv = 'id,category,code,name,hex,style,length,chest,pattern\n'
    + 'outer_69,outer,69 NAVY,JWA 감탄 블레이저,#1c2438,blazer,73,55.5,solid\n'
    + 'outer_x,outer,99 OLIVE,필드 재킷,#556b2f,,80,abc,solid\n'
    + 'sweat_03,sweat,03 GRAY,라이트 그레이,#d1d5db,,69.5,62,solid\n'
    + 'shirt_01,shirt,01 OFF WHITE,오프 화이트,#f8f6f0,,77,60,solid\n'
    + 'bottom_56,bottom,56 OLIVE,올리브 치노,#555b42,,,,solid\n';
  const w = E.buildWardrobe(E.csvToRawItems(csv));
  assert.deepEqual(w.warnings, [], '예전 열 때문에 경고가 생기면 안 됨');
  const blazer = w.items.find(i => i.id === 'outer_69');
  assert.equal(blazer.len, undefined);
  assert.equal(blazer.chest, undefined);
  assert.equal(w.items.find(i => i.id === 'outer_x').short, '올리브 재킷', 'style이 비면 이름에서 조용히 추정(화면 이름용)');
  assert.ok(w.items.some(i => i.id === 'shoes_white'), '시트에 shoes가 없으면 기본 신발');
});

test('시트에 shoes 행이 있으면 기본 신발 대신 시트 신발을 쓴다', () => {
  const list = custom([{ id: 'shoes_loafer', category: 'shoes', code: 'BURGUNDY', name: '버건디 로퍼', hex: '#5a1f2a' }]);
  const shoes = list.filter(i => i.category === 'shoes' && !i.none);
  assert.deepEqual(shoes.map(i => i.id), ['shoes_loafer']);
});

test('deriveTone: 200~225° 민트·청록 사각지대와 딥 레드(버건디)를 보완했다', () => {
  const tone = hex => E.deriveTone(E.analyzeColor(hex));
  const hue = hex => E.analyzeColor(hex).h;
  assert.ok(hue('#66b0b8') >= 200 && hue('#66b0b8') < 212);
  assert.equal(tone('#66b0b8'), 'green', '청록·민트(200~212°)');
  assert.ok(hue('#70b8c4') >= 212 && hue('#70b8c4') < 225);
  assert.equal(tone('#70b8c4'), 'blue', '밝은 청록(212~225°)');
  assert.equal(tone('#5a1f2a'), 'burgundy', '와인');
  assert.equal(tone('#6b2737'), 'burgundy', '옥스블러드');
  assert.equal(tone('#d62828'), 'accent', '쨍한 레드는 그대로 포인트 컬러');
});

test('신발 인자 생략(예전 4인자 호출)은 신발 제외와 같다', () => {
  const ids = ['outer_69', 'sweat_03', 'shirt_64', 'bottom_56'];
  assert.equal(E.evaluateOutfit(...ids.map(id => get(id))).total, ev([...ids, 'shoes_none']).total);
});

test('모든 조합: 영역별 범위를 지키고 총점은 세 영역의 합이다', () => {
  for (const { r } of ALL) {
    for (const [k, key] of [['structureScore', 'structure'], ['edgeScore', 'edge'], ['paletteScore', 'palette']]) {
      const [lo, hi] = E.SCORE_RULES.limits[key];
      assert.ok(r[k] >= lo && r[k] <= hi, `${k} ${r[k]}`);
    }
    assert.equal(r.total, r.structureScore + r.edgeScore + r.paletteScore);
    for (const k of ['structure', 'edge', 'palette']) assert.equal(r.ledger[k].base + r.ledger[k].items.reduce((s, i) => s + i.n, 0), r.ledger[k].raw);
  }
});

test('핏·기장·격식·착용법 표현이 채점 장부와 해설에 없다', () => {
  const banned = /\d+(\.\d+)?cm|기장|가슴너비|실루엣|격식|넣어 입|빼입|블레이저의 격|오버사이즈|셔츠 \+ 스웨트 레이어드|크롭 아우터/;
  for (const { r } of ALL.filter((_, k) => k % 7 === 0)) {
    for (const k of ['structure', 'edge', 'palette']) for (const i of r.ledger[k].items) assert.doesNotMatch(i.label, banned);
    assert.doesNotMatch(r.structureLesson + r.edgeLesson + r.paletteLesson, banned);
    assert.equal(r.wear, undefined);
    assert.equal(r.tips, undefined);
  }
});

test('분포: 만점 포화 없음, 걸작(90+)은 상위 8~16%이고 점수대가 시원하게 벌어진다', () => {
  const n = ALL.length, cnt = g => ALL.filter(c => c.r.grade === g).length;
  const share = f => ALL.filter(c => f(c.r.total)).length / n;
  assert.ok(ALL.filter(c => c.r.structureScore === 50).length / n < 0.05, '① 만점 5% 미만');
  assert.ok(ALL.filter(c => c.r.edgeScore === 25).length / n < 0.1, '② 만점 10% 미만');
  assert.ok(ALL.filter(c => c.r.paletteScore === 25).length / n < 0.1, '③ 만점 10% 미만 (천장에 막혀 신발·샌드위치 가점이 잘리지 않게)');
  assert.equal(ALL.filter(c => c.r.total === 100).length, 0);
  // 등급 컷은 점수 구간 그대로: S+ 95+ · S 90+ · A 80+ · B 70+ · C 70 미만
  assert.deepEqual(E.SCORE_RULES.grade.map(g => g[0]), [95, 90, 80, 70]);
  assert.ok(cnt('S+') / n <= 0.03 && cnt('S+') > 0);
  assert.ok(share(t => t >= 90) >= 0.08 && share(t => t >= 90) <= 0.16, `90+ ${share(t => t >= 90)}`);
  assert.ok(share(t => t >= 80 && t < 90) > share(t => t >= 70 && t < 80), '좋은 배색(80대)이 가장 두꺼운 층');
  assert.ok(share(t => t >= 70 && t < 80) >= 0.15, '무난(70대)이 따로 한 층을 이룬다');
  assert.ok(cnt('C') > 0 && cnt('B') > cnt('C'));
  // 예전처럼 한 점수대(5점 폭)에 절반 가까이 몰리지 않는다
  for (let t = 0; t <= 95; t++) assert.ok(share(x => x >= t && x < t + 5) < 0.4, `${t}~${t + 4}점에 40% 이상 몰림`);
});

test('구조적 공정성: 아우터 유무·종류, 레이어드 여부로 점수를 독식하지 않는다', () => {
  const total = mean(ALL.map(c => c.r.total));
  const byOuter = {};
  for (const c of ALL) (byOuter[c.o.id] ||= []).push(c.r.total);
  // 점수 폭을 2배로 넓혔으므로 허용 편차도 2배 가까이(예전 3점 → 5점). 네이비 블레이저는 가장 범용적인 옷이라 평균이 가장 높다
  for (const [id, t] of Object.entries(byOuter)) assert.ok(Math.abs(mean(t) - total) < 5, `${id} 평균 ${mean(t).toFixed(1)} vs 전체 ${total.toFixed(1)}`);
  const maxNone = Math.max(...byOuter.outer_none);
  assert.ok(Object.values(byOuter).every(t => Math.max(...t) <= maxNone), '아우터 없는 단품도 최고점에 닿는다');
  // 독식 검사는 표본이 넉넉한 걸작(90+) 전체로 본다 (S+는 0.5% 안팎이라 몇 개 차이로 비율이 출렁인다)
  const top = ALL.filter(c => c.r.total >= 90);
  for (const id of Object.keys(byOuter)) assert.ok(top.filter(c => c.o.id === id).length / top.length < 0.5, `${id}가 90+의 절반 이상`);
  const modeMean = m => mean(ALL.filter(c => E.getWearingMode(c.sw, c.sh) === m).map(c => c.r.total));
  assert.ok(Math.abs(modeMean('layered') - modeMean('sweat_only')) < 3, '셔츠를 받쳐 입어도 유불리 없음');
});

test('벤치마크 ① 네이비 × 블랙은 감점 없는 세련된 다크 배색', () => {
  const r = ev(['outer_69', 'sweat_09', 'shirt_none', 'bottom_08', 'shoes_white']);
  const navyBlack = r.edges.find(e => e.type === 'big' && /네이비/.test(e.label) && /블랙/.test(e.label));
  assert.equal(navyBlack.pen, 0);
  assert.ok(navyBlack.q >= 2, '계열이 다른 다크 톤은 가점 쪽');
  assert.ok(!r.ledger.edge.items.some(i => i.n < 0));
  assert.equal(r.colorTrack, 'B');
  assert.match(labels(r, 'structure').join(), /2026 키 컬러/);
  assert.ok(r.total >= 85, `${r.total}`);
});

test('벤치마크 ② 차콜 블루종 + 딥 브라운 + 올리브 = 2026 F/W 딥 톤', () => {
  const r = ev(['outer_blouson08', 'sweat_39', 'shirt_none', 'bottom_56', 'shoes_black']);
  assert.equal(r.colorTrack, 'B');
  assert.ok(has(r, 'structure', /딥 톤/));
  assert.ok(has(r, 'structure', /2026 키 컬러 팔레트/));
  assert.ok(has(r, 'palette', /샌드위치/));
  assert.ok(r.total >= 85, `${r.total} ${r.grade}`);
});

test('벤치마크 ③ 단품 라이트 그레이 + 올리브 + 화이트는 좋은 배색(A) 이상', () => {
  const r = ev(['outer_none', 'sweat_03', 'shirt_none', 'bottom_56', 'shoes_white']);
  assert.equal(r.edgeScore, 25, '경계 2곳이 모두 깔끔하면 단품도 만점');
  assert.ok(r.total >= 80, `${r.total} ${r.grade}`);
});

test('벤치마크 ④ 네이비 블레이저 + 오프 화이트 + 카키 + 다크 브라운 = 아메리칸 클래식 S 이상', () => {
  const r = ev(['outer_69', 'sweat_none', 'shirt_01', 'bottom_34', 'shoes_darkbrown']);
  assert.equal(r.colorTrack, 'A');
  assert.ok(has(r, 'structure', /블루 × 카키/));
  assert.ok(has(r, 'structure', /명도 3단 리듬/));
  assert.ok(has(r, 'palette', /샌드위치/), '네이비 블레이저 · 카키 · 에스프레소 구두 = 어두움-밝음-어두움 명도 샌드위치');
  assert.ok(['S', 'S+'].includes(r.grade), `${r.total} ${r.grade}`);
});

test('벤치마크 ⑤ 블랙 × 다크 브라운: 블랙도 2026 키 컬러로 인정', () => {
  const r = ev(['outer_blouson09', 'sweat_09', 'shirt_none', 'bottom_38', 'shoes_white']);
  assert.equal(r.colorTrack, 'B');
  assert.match(r.structureLesson, /블랙 × 딥 초콜릿 브라운/);
  assert.ok(has(r, 'palette', /밝은 신발 브레이크/), '전신 다크를 화이트 신발이 끊음');
  assert.ok(r.total >= 85, `${r.total}`);
});

test('벤치마크 ⑥ 틸 × 데님(같은 밝기에서 색상만 어긋난 유사색)은 감점', () => {
  const r = ev(['outer_none', 'sweat_66', 'shirt_none', 'bottom_65', 'shoes_white']);
  assert.ok(has(r, 'edge', /어긋난 유사색/).n < 0);
  assert.ok(has(r, 'structure', /어긋남/));
  assert.equal(r.grade, 'C');
});

test('벤치마크 ⑦ 밝은 뉴트럴 언더톤 충돌: 규칙(쿨 b*≤2 × 웜 b*≥10, ΔE00 6~15)대로만 감점', () => {
  // 그레이 스트라이프를 실물 무채색(b* -1.2)으로 교정하자 크림 베이지 스웨트(b* 11.1)와 ΔE00 10.7 — 칼라에서 언더톤이 엇갈림(작은 면 -2)
  const stripe = ev(['outer_none', 'sweat_31', 'shirt_07', 'bottom_38', 'shoes_darkbrown']);
  assert.equal(has(stripe, 'palette', /언더톤/).n, -2);
  // 오프 화이트(b* 3.1)는 노란 기의 크림(b* 10 이상)이 아니라 라이트 그레이 스웨트와 언더톤이 엇갈리지 않는다
  const ok = ev(['outer_none', 'sweat_03', 'shirt_01', 'bottom_38', 'shoes_darkbrown']);
  assert.ok(!has(ok, 'palette', /언더톤/));
  // 같은 흰색 계열을 맞추다 어긋난 크림 셔츠(b* 12.3, ΔE00 13.8) × 라이트 그레이 스웨트
  const list = custom([{ id: 'shirt_cream', category: 'shirt', code: '30 CREAM', name: '크림', hex: '#ece3cc' }]);
  const r = ev(['outer_none', 'sweat_03', 'shirt_cream', 'bottom_38', 'shoes_darkbrown'], list);
  assert.equal(has(r, 'palette', /언더톤/).n, -2, '칼라 같은 작은 면은 -2 (큰 면은 -4)');
  const collar = r.edges.find(e => e.type === 'collar');
  assert.equal(collar.q, 0, '② 칼라 경계는 가점 없이(감점은 ③ 한 번만)');
  assert.equal(collar.pen, 0);
});

test('벤치마크 ⑧ 3색 법칙: 유채색 3계열 -4, 4계열 -8', () => {
  const r3 = ev(['outer_none', 'sweat_66', 'shirt_50', 'bottom_38', 'shoes_white']);
  assert.equal(has(r3, 'palette', /유채색 3계열/).n, -4);
  const list = custom([{ id: 'shoes_wine', category: 'shoes', code: 'WINE', name: '와인 로퍼', hex: '#5a1f2a' }]);
  const r4 = ev(['outer_none', 'sweat_66', 'shirt_50', 'bottom_38', 'shoes_wine'], list);
  assert.equal(has(r4, 'palette', /유채색 4계열/).n, -8);
  assert.ok(!has(r4, 'palette', /포인트 컬러 과다/), '버건디는 쨍한 포인트 컬러로 세지 않음');
});

test('같은 계열 ΔE00 6~8 근접색("맞추다 만 색")은 경계 감점', () => {
  const list = custom([{ id: 'bottom_near', category: 'bottom', code: '07 GRAY', name: '그레이 치노', hex: '#54575b' }]);
  const r = ev(['outer_none', 'sweat_08', 'shirt_none', 'bottom_near', 'shoes_white'], list);
  const e = r.edges.find(x => x.type === 'big');
  assert.ok(e.d >= 6 && e.d < 8);
  assert.equal(e.pen, -8);
});

test('칼라: 어두운 칼라가 묻히면 감점, 어울리지 않는 유채색은 색차가 커도 가점 없음', () => {
  const dark = ev(['outer_none', 'sweat_09', 'shirt_69', 'bottom_34', 'shoes_white']);
  assert.ok(dark.edges.find(e => e.type === 'collar').pen < 0);
  const list = custom([{ id: 'sweat_mustard', category: 'sweat', code: '45 MUSTARD', name: '머스터드', hex: '#c9a227' }]);
  const r = ev(['outer_none', 'sweat_mustard', 'shirt_64', 'bottom_08', 'shoes_white'], list);
  const collar = r.edges.find(e => e.type === 'collar');
  assert.ok(collar.d >= 15, `ΔE00 ${collar.d}`);
  assert.equal(collar.kind, 'clash');
  assert.equal(collar.q, 0);
  assert.ok(collar.pen < 0);
});

test('신발 색이 하의↔신발 경계와 팔레트 밸런스에 반영된다', () => {
  const ids = ['outer_blouson09', 'sweat_09', 'shirt_none', 'bottom_38'];
  const white = ev([...ids, 'shoes_white']), brown = ev([...ids, 'shoes_darkbrown']), none = ev([...ids, 'shoes_none']);
  assert.ok(white.edges.some(e => e.type === 'shoe'));
  assert.ok(!none.edges.some(e => e.type === 'shoe'), '선택 안 함은 배색에서 제외');
  assert.equal(brown.edges.find(e => e.type === 'shoe').kind, 'extend', '하의와 같은 색 신발 = 다리선 연장');
  assert.notEqual(white.paletteScore, none.paletteScore);
});

test('태그는 판정된 트랙의 것만 남는다', () => {
  for (const { r } of ALL.filter((_, k) => k % 11 === 0)) {
    if (r.colorTrack === 'B') assert.ok(!r.tags.some(t => ['#고명도대비', '#약한대비', '#전신다크', '#명도3단리듬'].includes(t)), r.tags.join());
    else assert.ok(!r.tags.some(t => ['#2026딥톤', '#2026키컬러', '#윈터화이트'].includes(t)), r.tags.join());
  }
});

// ---------- 2026-12 리뷰 반영: V존 프레임 · 네이비 × 그레이 · 톤 트랙 형평성 · 실물 hex ----------

test('V존 프레임: 어두운 아우터 + 밝은 이너 + 어두운 하의는 걸작 배색으로 평가한다', () => {
  // 네이비 블레이저 + 오프 화이트 셔츠 + 다크 그레이 치노 + 블랙 (예전 85점 C)
  const r = ev(['outer_69', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black']);
  assert.equal(r.colorTrack, 'A');
  assert.equal(has(r, 'structure', /V존 프레임 대비/).n, 20, 'V존 대비는 이너 ↔ 하의 하나로 만점');
  assert.ok(has(r, 'structure', /네이비 × 그레이/), '네이비 × 그레이 사르토리얼 궁합');
  assert.equal(has(r, 'palette', /프레임 배색/).n, 6);
  assert.ok(['S', 'S+'].includes(r.grade), `${r.total} ${r.grade}`);
  // 블랙 블루종 + 오프 화이트 셔츠 + 다크 그레이 치노 + 블랙 (예전 85점 C) — 네이비 × 그레이 궁합은 없지만 같은 V존 구도
  const b = ev(['outer_blouson09', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black']);
  assert.ok(has(b, 'structure', /V존 프레임 대비/));
  assert.ok(b.total >= 85, `${b.total}`);
});

test('프레임 배색과 컬러 컬럼은 대칭: 같은 크기의 가점을 받는다', () => {
  const column = ev(['outer_31', 'sweat_39', 'shirt_none', 'bottom_38', 'shoes_darkbrown']);   // 밝은 아우터 + 어두운 이너 = 하의
  const frame = ev(['outer_69', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black']);         // 어두운 아우터 ≈ 하의 + 밝은 이너
  assert.equal(has(column, 'palette', /컬러 컬럼/).n, has(frame, 'palette', /프레임 배색/).n);
  assert.equal(has(column, 'structure', /명도 대비/).n, has(frame, 'structure', /V존 프레임 대비/).n, '둘 다 한 쌍의 대비를 100%로 본다');
});

test('V존 프레임은 어두운 아우터·하의가 이너와 명도 40 이상 갈릴 때만 적용된다', () => {
  // 이너가 어두우면(차콜 스웨트) 프레임이 아니다
  const r = ev(['outer_69', 'sweat_08', 'shirt_none', 'bottom_08', 'shoes_black']);
  assert.ok(!has(r, 'structure', /V존/));
  assert.ok(!has(r, 'palette', /프레임 배색/));
  // 하의가 밝으면(카키) 프레임이 아니라 기존 면적 합산(아우터 70% + 이너 30%)
  const k = ev(['outer_69', 'sweat_none', 'shirt_01', 'bottom_34', 'shoes_darkbrown']);
  assert.ok(has(k, 'structure', /상체\(아우터·이너\) ↔ 하의 대비/));
});

test('네이비 × 그레이: 블레이저 × 차콜·그레이 하의에 클래식 궁합 가점', () => {
  const list = custom([{ id: 'bottom_gray', category: 'bottom', code: '05 GRAY', name: '그레이 플란넬', hex: '#8e8f91' }]);
  const r = ev(['outer_69', 'sweat_none', 'shirt_01', 'bottom_gray', 'shoes_black'], list);
  assert.match(r.structureLesson, /네이비 × 미디엄·라이트 그레이/);
  // 블랙(명도 20 미만)은 그레이가 아니다 — 네이비 × 블랙은 톤 트랙의 딥 톤 짝
  const black = ev(['outer_blouson09', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black']);
  assert.doesNotMatch(black.structureLesson, /네이비 × 그레이/);
});

test('톤 트랙: 네이비는 블랙 없이도 딥 톤 키 컬러(다크 브라운·차콜·올리브와 짝)', () => {
  const brown = ev(['outer_69', 'sweat_39', 'shirt_none', 'bottom_38', 'shoes_darkbrown']);
  assert.equal(brown.colorTrack, 'B');
  assert.equal(has(brown, 'structure', /2026 키 컬러 팔레트/).n, 10);
  assert.match(brown.structureLesson, /네이비/);
  const charcoal = ev(['outer_69', 'sweat_08', 'shirt_none', 'bottom_08', 'shoes_black']);
  assert.equal(has(charcoal, 'structure', /2026 키 컬러 팔레트/).n, 10);
});

test('톤 트랙: 크림·오트밀·카멜 라이트 톤온톤도 딥 톤과 같은 시그니처 가점(+10)', () => {
  const r = ev(['outer_31', 'sweat_31', 'shirt_none', 'bottom_34', 'shoes_white']);
  assert.equal(r.colorTrack, 'B');
  assert.equal(has(r, 'structure', /라이트 톤온톤 팔레트/).n, 10);
  assert.ok(r.tags.includes('#콰이어트럭셔리'));
  assert.ok(r.structureScore >= 45, `${r.structureScore}`);
  // 푸른 기의 쿨 그레이가 섞이면 웜 뉴트럴 팔레트가 아니다
  const gray = ev(['outer_31', 'sweat_03', 'shirt_none', 'bottom_34', 'shoes_white']);
  assert.ok(!has(gray, 'structure', /라이트 톤온톤/));
});

test('실물 hex: Tailwind 화면용 색이 기본 옷장에 남아 있지 않고, 그레이는 청색 기운 없는 무채색', () => {
  const tailwind = ['#93c5fd', '#d1d5db', '#9ca3af', '#cbd5e1', '#111827', '#374151'];
  for (const it of items.filter(i => !i.none)) assert.ok(!tailwind.includes(it.hex), `${it.id} ${it.hex}`);
  for (const id of ['sweat_03', 'shirt_06', 'shirt_07', 'shoes_gray']) assert.ok(Math.abs(get(id).lab.b) <= 2, `${id} b* ${get(id).lab.b}`);
  const sax = get('shirt_64');
  assert.ok(sax.chroma >= 14 && sax.chroma <= 22, `삭스 블루 채도 ${sax.chroma}는 파스텔(18~22 안팎)`);
});
