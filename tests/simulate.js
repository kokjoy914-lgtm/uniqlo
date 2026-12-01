// 전수 조합 시뮬레이션 리포트: node tests/simulate.js
// DEFAULT_ITEMS(+ 기본 신발) 기준 모든 조합을 채점해 분포 · 구조적 공정성 · 대표 벤치마크를 출력한다.
const { loadEngine, allCombos } = require('./load-engine');

const E = loadEngine();
const items = E.buildWardrobe(E.DEFAULT_ITEMS).items;
const get = id => items.find(i => i.id === id);
const all = allCombos(E, items);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (n, d) => `${(100 * n / d).toFixed(1)}%`;
const name = i => (i.none ? '-' : i.short);

// 1. 점수 분포
const totals = all.map(c => c.r.total).sort((a, b) => a - b);
const median = totals[Math.floor(totals.length / 2)];
console.log(`\n[1] 전체 조합 ${all.length}개 점수 분포`);
console.log(`  최저 ${totals[0]} · 중앙값 ${median} · 평균 ${mean(totals).toFixed(1)} · 최고 ${totals[totals.length - 1]}`);
const grades = ['S+', 'S', 'A', 'B', 'C'];
console.log('  등급 비율: ' + grades.map(g => `${g} ${pct(all.filter(c => c.r.grade === g).length, all.length)}`).join(' · '));
const band = (lo, hi) => pct(totals.filter(t => t >= lo && t < hi).length, totals.length);
console.log(`  점수대: 걸작 90+ ${band(90, 101)} · 좋은 배색 80대 ${band(80, 90)} · 무난 70대 ${band(70, 80)} · 비추천 70 미만 ${band(0, 70)}`);
console.log('  등급 컷: ' + E.SCORE_RULES.grade.map(([min, g]) => `${g} ${min}+`).join(' · ') + ` · C ${E.SCORE_RULES.grade[3][0]} 미만`);
for (const [k, label] of [['structureScore', '① 메인 배색 구조'], ['edgeScore', '② 인접 경계'], ['paletteScore', '③ 팔레트 밸런스']]) {
  const v = all.map(c => c.r[k]), max = { structureScore: 50, edgeScore: 25, paletteScore: 25 }[k];
  console.log(`  ${label}: 평균 ${mean(v).toFixed(1)} / ${max} · 최저 ${Math.min(...v)} · 만점 도달 ${pct(v.filter(x => x === max).length, v.length)}`);
}
console.log(`  총점 100점 도달 ${pct(totals.filter(t => t === 100).length, totals.length)}`);

// 2. 구조적 공정성
console.log('\n[2] 구조적 공정성 (아우터별 · 상의 구성별)');
const outers = items.filter(i => i.category === 'outer');
for (const o of outers) {
  const g = all.filter(c => c.o.id === o.id).map(c => c.r.total);
  const sp = all.filter(c => c.o.id === o.id && c.r.grade === 'S+').length;
  console.log(`  ${(o.none ? '아우터 없음 (단품)' : `${o.short} (${o.style})`).padEnd(18)} 평균 ${mean(g).toFixed(1)} · 최고 ${Math.max(...g)} · S+ ${sp}개`);
}
const groups = { '아우터 없음 (단품)': c => c.o.none, '블루종 계열 전체': c => !c.o.none && c.o.style === 'blouson', '블레이저': c => c.o.style === 'blazer' };
for (const [k, f] of Object.entries(groups)) { const g = all.filter(f).map(c => c.r.total); console.log(`  ▸ ${k.padEnd(14)} 평균 ${mean(g).toFixed(1)} · 최고 ${Math.max(...g)}`); }
for (const [mode, label] of [['layered', '스웨트+셔츠'], ['sweat_only', '스웨트 단독'], ['shirt_only', '셔츠 단독']]) {
  const g = all.filter(c => E.getWearingMode(c.sw, c.sh) === mode).map(c => c.r.total);
  console.log(`  ▸ ${label.padEnd(14)} 평균 ${mean(g).toFixed(1)} · 최고 ${Math.max(...g)}`);
}
const sPlus = all.filter(c => c.r.grade === 'S+');
console.log('  S+ 구성: ' + outers.map(o => `${o.none ? '아우터 없음' : o.short} ${pct(sPlus.filter(c => c.o.id === o.id).length, sPlus.length)}`).join(' · '));

// 3. 대표 벤치마크
const BENCH = [
  ['네이비 블레이저 + 블랙 스웨트 + 다크 그레이 치노 + 화이트', 'outer_69', 'sweat_09', 'shirt_none', 'bottom_08', 'shoes_white'],
  ['네이비 블레이저 + 블랙 스웨트 + 다크 그레이 치노 + 블랙', 'outer_69', 'sweat_09', 'shirt_none', 'bottom_08', 'shoes_black'],
  ['차콜 블루종 + 딥 다크 브라운 스웨트 + 올리브 치노 + 블랙', 'outer_blouson08', 'sweat_39', 'shirt_none', 'bottom_56', 'shoes_black'],
  ['아우터 없음 + 라이트 그레이 스웨트 + 올리브 치노 + 화이트', 'outer_none', 'sweat_03', 'shirt_none', 'bottom_56', 'shoes_white'],
  ['네이비 블레이저 + 오프 화이트 셔츠 + 브라운(34) 치노 + 다크 브라운', 'outer_69', 'sweat_none', 'shirt_01', 'bottom_34', 'shoes_darkbrown'],
  ['블랙 블루종 + 블랙 스웨트 + 다크 브라운 치노 + 화이트', 'outer_blouson09', 'sweat_09', 'shirt_none', 'bottom_38', 'shoes_white'],
  ['아우터 없음 + 틸 블루 스웨트 + 미드 블루 데님 + 화이트', 'outer_none', 'sweat_66', 'shirt_none', 'bottom_65', 'shoes_white'],
  ['크림 베이지 스웨트 + 그레이 스트라이프 셔츠 + 다크 브라운 치노 + 다크 브라운', 'outer_none', 'sweat_31', 'shirt_07', 'bottom_38', 'shoes_darkbrown'],
  ['베이지 블루종 + 라이트 그레이 스웨트 + 브라운(34) 치노 + 화이트', 'outer_31', 'sweat_03', 'shirt_none', 'bottom_34', 'shoes_white'],
  ['유채색 3계열: 틸 스웨트 + 라이트 그린 셔츠 + 다크 브라운 치노 + 화이트', 'outer_none', 'sweat_66', 'shirt_50', 'bottom_38', 'shoes_white'],
  ['유채색 3계열: 블루 패딩 + 틸 스웨트 + 라이트 그린 셔츠 + 데님 + 다크 브라운', 'outer_padding68', 'sweat_66', 'shirt_50', 'bottom_65', 'shoes_darkbrown'],
  ['V존 프레임: 네이비 블레이저 + 오프 화이트 셔츠 + 다크 그레이 치노 + 블랙', 'outer_69', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black'],
  ['V존 프레임: 블랙 블루종 + 오프 화이트 셔츠 + 다크 그레이 치노 + 블랙', 'outer_blouson09', 'sweat_none', 'shirt_01', 'bottom_08', 'shoes_black'],
  ['컬러 컬럼: 베이지 블루종 + 딥 다크 브라운 스웨트 + 다크 브라운 치노 + 다크 브라운', 'outer_31', 'sweat_39', 'shirt_none', 'bottom_38', 'shoes_darkbrown'],
  ['네이비 딥 톤: 네이비 블레이저 + 딥 다크 브라운 스웨트 + 다크 브라운 치노 + 다크 브라운', 'outer_69', 'sweat_39', 'shirt_none', 'bottom_38', 'shoes_darkbrown'],
  ['라이트 톤온톤: 베이지 블루종 + 크림 베이지 스웨트 + 브라운(34) 치노 + 화이트', 'outer_31', 'sweat_31', 'shirt_none', 'bottom_34', 'shoes_white']
];
console.log('\n[3] 대표 벤치마크');
for (const [title, ...ids] of BENCH) {
  const r = E.evaluateOutfit(...ids.map(get));
  console.log(`  ${String(r.total).padStart(3)} ${r.grade.padEnd(2)} [①${r.structureScore} ②${r.edgeScore} ③${r.paletteScore}] ${r.colorTrack === 'A' ? '대비' : '톤'} 트랙 (A ${r.colorA} / B ${r.colorB ?? '해당 없음'})  ${title}`);
  for (const k of ['structure', 'edge', 'palette']) {
    const it = r.ledger[k].items;
    if (it.length) console.log(`        ${k.padEnd(9)} ${it.map(i => `${i.label} ${i.n > 0 ? '+' : ''}${i.n}`).join(' | ')}`);
  }
}
const cream = get('sweat_31'), stripe = get('shirt_07');
console.log(`\n  참고: 크림 베이지 스웨트 ↔ 그레이 스트라이프 ΔE00 ${E.deltaE(cream, stripe)} · b* ${cream.lab.b.toFixed(1)} vs ${stripe.lab.b.toFixed(1)} (언더톤 충돌 규칙: 쿨 b*≤2 × 웜 b*≥10, ΔE00 6~15), 베이지 블루종 b* ${get('outer_31').lab.b.toFixed(1)} (웜 기준 10 미만)`);
console.log(`  상위 5개: ` + [...all].sort((a, b) => b.r.total - a.r.total).slice(0, 5).map(c => `${c.r.total} ${[c.o, c.sw, c.sh, c.b, c.f].map(name).join('/')}`).join('  ·  '));
