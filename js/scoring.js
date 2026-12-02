import {
  NONE_SHOES,
  getWearingMode,
  shoeName
} from './color.js';
import { SCORE_RULES } from './scoring/rules.js';
import { scoreContrastTrack } from './scoring/contrast-track.js';
import { scoreToneTrack } from './scoring/tone-track.js';
import { scoreEdges } from './scoring/edges.js';
import { scorePalette } from './scoring/palette.js';

// ============================================================================
// 배색 채점 엔진 진입점
//   evaluateOutfit()은 아래 순서로 각 파일을 불러 100점을 합산합니다.
//     scoring/rules.js           점수 기준표·등급 컷·대비 상수
//     scoring/pair.js            두 색 면 판정 (pairContrast, edgeEval)
//     scoring/contrast-track.js  ① 대비 트랙(A)
//     scoring/tone-track.js      ① 톤 트랙(B)
//     scoring/edges.js           ② 인접 경계
//     scoring/palette.js         ③ 팔레트 밸런스
// ============================================================================
export { SCORE_RULES } from './scoring/rules.js';
export { pairContrast, edgeEval } from './scoring/pair.js';

// ============================================================================
// 핵심 채점 엔진: 100점 전체가 순수 색채 조화 (아우터·스웨트·셔츠·하의 4가지)
//   신발은 점수에 넣지 않습니다. shoes 인자는 신발 색 단서(recommend.js의 shoeHints)가
//   '이 신발을 신으면 어떻게 달라지는지' 비교할 때만 넘깁니다.
// ============================================================================
export function evaluateOutfit(outer, sweat, shirt, bottom, shoes) {
  shoes = shoes || NONE_SHOES;
  const mode = getWearingMode(sweat, shirt);
  const mainTop = mode === 'shirt_only' ? shirt : sweat;
  const R = SCORE_RULES;
  const B = R.base;

  const sc = { structure: B.structure, edge: B.edge, palette: B.palette };
  const led = { structure: [], edge: [], palette: [] };
  const fmt = n => `${n > 0 ? '+' : (n < 0 ? '' : '±')}${n}점`;
  const pt = (cat, n, label, track) => {
    if (cat !== 'structure') sc[cat] += n;
    if (n) led[cat].push({ n, label, track });
    return fmt(n);
  };
  const tags = [];

  const oN = outer.short;
  const bN = bottom.name;
  const sN = `${sweat.name} 스웨트`;
  const hN = `${shirt.name} 셔츠`;
  const tN = mode === 'shirt_only' ? hN : sN;
  const fN = shoeName(shoes);
  const nameOf = i => (i === outer ? oN : i === bottom ? bN : i === shoes ? fN : i === shirt ? hN : i === sweat ? sN : (i.short || i.name));

  const clothes = [outer, sweat, shirt, bottom].filter(i => !i.none);
  const visible = shoes.none ? clothes : clothes.concat(shoes);
  const major = [outer, mainTop, bottom].filter(i => !i.none);
  const ctx = { outer, sweat, shirt, bottom, shoes, mode, mainTop, oN, bN, sN, hN, tN, fN, nameOf, clothes, visible, major, pt, tags, led };

  // =========================================================
  // ① 메인 배색 구조 (50점 | 기본 26, 8~50) — 대비 트랙(A) vs 톤 트랙(B)
  // =========================================================
  const trackA = scoreContrastTrack(ctx);
  const trackB = scoreToneTrack(ctx);
  const { frameWeight, isFullFrame } = trackA;
  const { spread } = trackB;
  const toneTrackOn = trackB.on;
  const tagsA = trackA.tags, tagsB = trackB.tags;
  const lessonA = trackA.lesson, lessonB = trackB.lesson;

  // 트랙 판정: A vs B 중 높은 쪽 채택
  const trackSum = t => B.structure + led.structure.filter(i => i.track === t).reduce((x, i) => x + i.n, 0);
  const colorA = trackSum('A');
  const colorB = toneTrackOn ? trackSum('B') : null;
  const colorTrack = colorB !== null && colorB > colorA ? 'B' : 'A';
  sc.structure = colorTrack === 'B' ? colorB : colorA;
  led.structure = led.structure.filter(i => i.track === colorTrack);
  tags.push(...(colorTrack === 'A' ? tagsA : tagsB));

  const TRACK_NAME = { A: '대비 트랙 (클래식·테일러드)', B: '톤 트랙 (2026 저대비·뮤트)' };
  const structureLesson = `<div class="mb-1.5">🎯 <b>판정: ${TRACK_NAME[colorTrack]}</b> — 대비 트랙 ${colorA}점 · 톤 트랙 ${colorB === null ? `해당 없음(큰 면끼리 명도 폭 ${spread})` : colorB + '점'} 중 높은 쪽으로 채점합니다. ${colorTrack === 'A' ? '명도·색온도 차이로 위아래 색 면을 또렷하게 나누는 배색입니다.' : '명도 차이보다 탁도·색온도·톤 단계의 통일로 완성되는 배색입니다.'}</div>`
    + (colorTrack === 'A' ? lessonA : lessonB);

  // ② 인접 경계
  const { lesson: edgeLesson, edges } = scoreEdges(ctx, colorTrack);

  // ③ 팔레트 밸런스
  const { lesson: paletteLesson, shoeLesson } = scorePalette(ctx, { frameWeight, isFullFrame, spread });

  // =========================================================
  // 합계 · 등급
  // =========================================================
  const L = R.limits;
  const clampTo = k => Math.min(L[k][1], Math.max(L[k][0], sc[k]));
  const structureScore = clampTo('structure');
  const edgeScore = clampTo('edge');
  const paletteScore = clampTo('palette');
  const total = structureScore + edgeScore + paletteScore;

  const ledger = {};
  for (const k of ['structure', 'edge', 'palette']) {
    ledger[k] = { base: B[k], items: led[k], raw: sc[k], score: clampTo(k), min: L[k][0], max: L[k][1] };
  }

  // 점수 하한만 본 등급(순위 정보가 없을 때의 기본값). 화면에서는 옷장 안 순위를 함께 반영합니다.
  let grade = 'C';
  let mood = R.gradeC;
  for (const [min, g, , m] of R.grade) {
    if (total >= min) { grade = g; mood = m; break; }
  }
  const modeLabel = mode === 'layered' ? '스웨트+셔츠' : (mode === 'sweat_only' ? '스웨트 단독' : '셔츠 단독');

  return {
    total,
    structureScore,
    edgeScore,
    paletteScore,
    grade,
    mood,
    modeLabel,
    tags,
    structureLesson,
    edgeLesson,
    paletteLesson,
    shoeLesson,
    ledger,
    colorTrack,
    colorA,
    colorB,
    edges: edges.map(e => ({ label: e.label, type: e.type, d: e.d, q: e.q, pen: e.pen, kind: e.kind, note: e.note }))
  };
}
