import {
  isCool,
  isMidBlue,
  hueGap,
  deltaE,
  sameColor,
  sameFamily,
  tonalNeutral,
  hueRelation,
  underToneClash,
  underToneStrength,
  UNDER_FULL,
  TONE_KO,
  isOlive,
  isDenim,
  P,
  J,
  normTone,
  labOf,
  UNDER_MAX,
  NONE_SHOES,
  NONE_OUTER,
  getWearingMode,
  shoeName
} from './color.js';
import {
  CONTRAST_FULL,
  CONTRAST_MAX,
  COMPLEMENT_FLOOR,
  NEUTRAL_TEMP_FLOOR,
  TONAL_FROM,
  TONAL_FULL,
  MIDBLUE_GAP,
  MIDBLUE_FLOOR,
  MONO_BREAK,
  MONO_FLAT,
  SCORE_RULES,
  PTS,
  WEIGHTS,
  THRESH
} from './rules.js';

// ============================================================================
// 배색 채점 엔진 (100점 = ① 메인 배색 구조 50 + ② 인접 경계 25 + ③ 팔레트 25)
//   점수 숫자(기본점·등급 컷·가감점 상수)는 rules.js에 있습니다. 숫자만 바꿀 땐 rules.js만 고치세요.
//
//   이 파일의 순서
//     1. 두 색 면 판정       pairContrast · edgeEval
//     2. ① 대비 트랙(A)      scoreContrastTrack — 명도 대비·색온도 궁합표
//     3. ① 톤 트랙(B)        scoreToneTrack — 2026 저대비·뮤트
//     4. ② 인접 경계         scoreEdges
//     5. ③ 팔레트 밸런스     scorePalette (+ 신발 단서용 하단 앵커 판정)
//     6. 진입점             scoreLook(한 벌 채점) + evaluateOutfit(겉옷 보정을 거친 최종 점수)
//
//   겉옷(앞을 연 아우터)은 네 곳에서 다룹니다 — 겉옷 관련 판정을 고칠 땐 이 네 곳을 함께 보세요
//     ① 대비·궁합      scoreContrastTrack: 아우터 60% + 이너 40%로 섞되 주축(이너 ↔ 하의)보다 낮아지지 않게
//     ① 구조 가점      scoreContrastTrack: 프레임(어두움-밝음-어두움)·컬럼 구조 +4 (3단 리듬과 셋 중 하나)
//     ② 밑단 경계      scoreEdges: 아우터 밑단 ↔ 하의 (비중 0.4)
//     최종 보정        evaluateOutfit: 차분하고 부딪힘 없는 겉옷은 '겉옷 없이 입었을 때' 점수 아래로 내려가지 않게
//     (예외) 청청      아우터·하의가 같은 유채색이면 위 보정을 모두 받지 않고 ③에서 감점
//
//   점수·비중·기준값은 rules.js의 PTS · WEIGHTS · THRESH 표에 모여 있습니다.
// ============================================================================

// ============================================================================
// 두 색 면 판정 (순수 함수): 상·하의 명도 대비 / 맞닿은 경계 품질
// ============================================================================

// ---- 경계값 완화 도우미: 기준선에서 점수가 한 번에 뛰지 않도록 구간 사이를 직선으로 잇습니다 ----
const clamp01 = v => Math.max(0, Math.min(1, v));
const r1 = v => Math.round(v * 10) / 10;
// 경계 품질 q: d ≤ a → 1, a~b → 1~2, b~c → 2~3, c 이상 → 3
const qRamp = (d, a, b, c) => r1(d <= a ? 1 : d < b ? 1 + (d - a) / (b - a) : d < c ? 2 + (d - b) / (c - b) : 3);
// 근접색 정도: ΔE00 7~8에서 1(가장 어색), 6 쪽으로 1만큼·10 쪽으로 2만큼 서서히 0
//   스와치에서 뽑은 hex는 측정 오차가 근접색 폭(2)보다 커서, 10까지 완만하게 펼침
export const nearness = d => (d < 6 || d >= 10 ? 0 : d < 7 ? d - 6 : d < 8 ? 1 : (10 - d) / 2);

// 유채색 계열 묶기: 무채색·저채도(채도 8 미만)는 뉴트럴로 빼고, 같은 톤이거나 색상 차 20° 이내면 한 계열
//   톤 트랙의 '큰 면에 색이 셋'과 ③ 3색 법칙이 이 함수 하나로 같은 기준을 씁니다.
//   채도 8은 화이트 캔버스(채도 <8) 기준과 같음 — 예전 10은 파스텔 그린 셔츠(채도 9)를 색에서 빠뜨렸음
const FAMILY_HUE = THRESH.familyHue;
export const NEUTRAL_CHROMA = THRESH.neutralChroma;
export function groupFamilies(list) {
  const res = [];
  // 아주 밝은 파스텔(명도 85+, 채도 12 미만)도 뉴트럴: 흰색에 가까운 틴트가 네이비·브라운까지 '3색'으로 만들지 않게
  list.filter(i => i.tone !== 'mono' && i.chroma >= NEUTRAL_CHROMA && !(i.lightness >= THRESH.pastelLightness && i.chroma < THRESH.pastelChroma)).forEach(i => {
    const hit = res.filter(f => f.some(y => normTone(y.tone) === normTone(i.tone) || hueGap(i, y) <= FAMILY_HUE));
    const merged = [i].concat(...hit);
    hit.forEach(f => res.splice(res.indexOf(f), 1));
    res.push(merged);
  });
  return res;
}

// 비슷한 뉴트럴 컬럼(블랙 스웨트 + 차콜 치노 등): 앞을 연 아우터 안에서 이너와 하의가 같은 계열 뉴트럴로
// 명도 18 이내로 이어지면 색차에 비례해 컬럼으로 인정 (정확히 같은 색이면 컬러 컬럼으로 따로 판정)
export function nearColumnWeight(outer, mainTop, bottom) {
  if (outer.none || sameColor(mainTop, bottom)) return 0;
  if (!tonalNeutral(mainTop) || !tonalNeutral(bottom) || normTone(mainTop.tone) !== normTone(bottom.tone)) return 0;
  if (Math.abs(mainTop.lightness - bottom.lightness) > 18 || Math.abs(outer.lightness - bottom.lightness) < 25) return 0;
  return clamp01((20 - deltaE(mainTop, bottom)) / 10);
}

export function pairContrast(top, btm) {
  const d = Math.abs(top.lightness - btm.lightness);
  if (top.tone === btm.tone && d <= 8 && deltaE(top, btm) < 6) return { kind: 'clash', pts: 0, d };
  const ramp = Math.max(0, Math.min(CONTRAST_MAX, Math.round((d - 8) * CONTRAST_MAX / (CONTRAST_FULL - 8))));
  if (d >= 40) return { kind: 'strong', pts: ramp, d };
  // 톤온톤: 명도 차 12~17은 서서히(0→6), 18부터 최소 6점 (둘 다 아주 밝은 색끼리는 아래 'soft'로)
  const paleBoth = top.lightness >= 70 && btm.lightness >= 70;
  if (sameFamily(top, btm) && (d >= TONAL_FULL || (d >= TONAL_FROM && !paleBoth))) {
    const tonalPts = Math.round(PTS.tonalFloor * Math.min(1, (d - TONAL_FROM) / (TONAL_FULL - TONAL_FROM)));
    return { kind: 'tonal', pts: Math.max(ramp, tonalPts), d };
  }
  const greenPair = (c, e) => c.hue < 255 && e.hue > 100;
  if ((isCool(top) && btm.tone === 'earth' && !greenPair(top, btm)) || (top.tone === 'earth' && isCool(btm) && !greenPair(btm, top))) {
    const deep = Math.max(top.lightness, btm.lightness) < 30 && d < 15;
    // 중명도 블루 × 어스가 명도까지 비슷하면(예: 블루 40 × 올리브 37) 온도 차만으로는 밋밋하게 붙음
    const weak = !deep && isMidBlue(isCool(top) ? top : btm) && d < MIDBLUE_GAP;
    const pts = Math.max(ramp, deep ? PTS.deepComplementFloor : weak ? MIDBLUE_FLOOR : COMPLEMENT_FLOOR);
    return { kind: 'complement', pts, d, deep, weak };
  }
  // 블랙·차콜(무채색 다크) × 베이지·카멜(밝은 어스): 명도에 색온도 차이까지 더해져 실제보다 또렷하게 갈림
  const darkMono = i => i.tone === 'mono' && i.lightness <= 35;
  const lightEarth = i => i.tone === 'earth' && i.lightness >= 55;
  if ((darkMono(top) && lightEarth(btm)) || (lightEarth(top) && darkMono(btm))) {
    const pts = Math.max(ramp, NEUTRAL_TEMP_FLOOR);
    return { kind: 'neutralTemp', pts, d };
  }
  if (d >= 25) return { kind: 'mid', pts: ramp, d };
  if (top.lightness >= 70 && btm.lightness >= 70) return { kind: 'soft', pts: Math.max(ramp, 4), d };
  if (top.tone !== btm.tone && d < 15) return { kind: 'flat', pts: ramp, d };
  return { kind: 'plain', pts: ramp, d };
}

// 맞닿은 두 색 면의 경계 판정 (품질 q: 0~3, 감점 pen, tonalMode: 톤 트랙 여부)
export function edgeEval(x, y, type, tonalMode = false) {
  const d = deltaE(x, y);
  const dl = Math.abs(x.lightness - y.lightness);
  const darkBoth = Math.max(x.lightness, y.lightness) <= 32;
  const paleBoth = x.lightness >= 70 && y.lightness >= 70;
  const collar = type === 'collar' || type === 'collarOuter';
  const fam = sameFamily(x, y);
  const rel = hueRelation(x, y);
  const under = underToneClash(x, y);
  const r = (q, pen, kind, note, burial = 0) => ({ q, pen, kind, note, d, dl, rel, burial });

  // 칼라: 어두운 칼라가 어두운 면에 묻히면 -3. 그 밖에는 색차 8 → 6으로 갈수록 감점이 커지고 6 미만은 최대(-2)
  //   (예전엔 6 미만 밝은 칼라가 감점 0이라, 더 묻히는 칼라가 덜 깎였음)
  if (collar && d < 8) {
    if (Math.max(x.lightness, y.lightness) <= 40) return r(0, PTS.edgeDead, 'dead', '명도와 색이 모두 뭉개져 칼라가 사라짐', 1);
    if (under) return r(1, 0, 'under', '밝은 뉴트럴 언더톤이 엇갈림(감점은 ③에서 한 번만)');
    const n = clamp01((8 - d) / 2);
    const pen = -Math.round(-PTS.edgeCollarBuried * n);
    if (pen < 0) return r(r1(1 - n), pen, d < 6 ? 'hidden' : 'near', paleBoth ? '밝은 칼라가 비슷한 밝은 니트에 뭉개져 묻힘' : '칼라가 같은 색 면에 묻힘', n);
    return r(1, 0, 'soft', '은은한 칼라', n);
  }

  if (sameColor(x, y) || d < 6) {
    // 톤 트랙에서 뉴트럴끼리 정확히 맞춘 색은 '의도된 한 면'이므로 경계가 없는 것이 오히려 완성도
    const intended = tonalMode && tonalNeutral(x) && tonalNeutral(y);
    if (type === 'shoe') return r(intended ? 3 : 2, 0, 'extend', '같은 색 신발 — 다리선이 끊기지 않고 이어짐');
    return r(
      intended ? 3 : tonalNeutral(x) && tonalNeutral(y) ? 2 : 1,
      0,
      'same',
      intended ? '정확히 맞춘 같은 색 — 의도된 한 면' : '정확히 같은 색 — 경계 대신 한 면으로 읽힘'
    );
  }
  const smallEdge = type === 'shoe' || type === 'hem';
  if (fam && d < 10 && !collar) {
    // 같은 계열 근접색: ΔE00 7~8에서 최대, 6·10 쪽으로 서서히 (밑단·신발처럼 작은 면은 절반)
    const n = nearness(d);
    const pen = -Math.round(-(smallEdge ? PTS.edgeNearSmall : PTS.edgeNear) * n);
    if (pen < 0) return r(r1(Math.min(1, 1 - n + (d >= 8 ? 1 : 0))), pen, 'near', '같은 계열인데 색차가 애매함 — 맞추다 만 색');
  }
  if (d < 8) {
    if (under) return r(1, 0, 'under', '밝은 뉴트럴 언더톤이 엇갈림(감점은 ③에서 한 번만)');
    return r(1, 0, darkBoth ? 'darkDuo' : 'soft', darkBoth ? '계열이 다른 다크 톤끼리의 은은한 분리' : '은은한 분리');
  }
  // 데님은 다른 규칙과 같이 뉴트럴로 봄 (틸 × 데님을 '어긋난 블루'로 보지 않음)
  if (!collar && fam && dl < 5 && hueGap(x, y) >= 15 && d < 12 && !isDenim(x) && !isDenim(y)) {
    return r(0, smallEdge ? PTS.edgeOffHueSmall : PTS.edgeOffHue, 'offHue', '같은 밝기에서 색상만 어긋난 유사색');
  }
  let collarBurial = 0;
  if (collar && Math.max(x.lightness, y.lightness) <= 32 && d < 13) {
    // 색차 10 이하 최대 감점(-2), 13까지 서서히
    const n = clamp01((13 - d) / 3);
    const pen = -Math.round(-PTS.edgeDarkCollar * n);
    if (pen < 0) return r(r1(1 - n), pen, 'darkCollar', '어두운 칼라가 어두운 면에 묻힘', n);
    if (n > 0) collarBurial = n;
  }
  if (rel === 'clash') {
    return r(0, collar ? PTS.edgeClashCollar : PTS.edgeClash, 'clash', `어울리지 않는 유채색끼리(색상 차 ${hueGap(x, y)}°) — 색차만 크고 궁합이 없음`);
  }

  if (collar) {
    // 품질은 구간 사이를 직선으로 (톤 트랙 8→14→24, 대비 트랙 8→15→30 · 뉴트럴 받침이 아니면 최대 2)
    let q = tonalMode ? qRamp(d, 8, 14, 24) : (rel === 'neutral' ? qRamp(d, 8, 15, 30) : Math.min(2, qRamp(d, 8, 15, 30)));
    if (x.patterned || y.patterned) q = Math.min(3, r1(q + 1));
    const why = rel === 'neutral' ? '뉴트럴 받침' : rel === 'analog' ? '유사색' : rel === 'temp' ? '같은 색온도' : '뮤트 보색';
    const lvl = tonalMode
      ? (d >= 24 ? '정제된' : d >= 14 ? '또렷한' : '은은한')
      : (d >= 30 ? '선명한' : d >= 15 ? '또렷한' : '은은한');
    return r(q, 0, 'collar', `${why} · ${lvl} 칼라${x.patterned || y.patterned ? ' (패턴이 경계를 강조)' : ''}`, collarBurial);
  }

  if (darkBoth && d < 15) {
    if (tonalMode) {
      if (!fam && d >= 12) return r(3, 0, 'darkDuo', '딥 톤에서 계열이 다른 정제된 분리');
      if (d >= 10) return r(2, 0, 'darkStep', '같은 계열 다크 톤온톤의 자연스러운 단계');
      return r(1, 0, fam ? 'darkStep' : 'darkDuo', fam ? '같은 계열 다크 톤의 은은한 단계' : '계열이 다른 다크 톤의 은은한 분리');
    }
    if (type === 'shoe' && fam) return r(2, 0, 'darkShoeStep', '같은 계열 다크 톤의 자연스러운 하단 연결');
    return fam ? r(1, 0, 'darkStep', '같은 계열 다크 톤의 한 단계') : r(2, 0, 'darkDuo', '계열이 다른 다크 톤 — 현대 클래식의 딥 배색');
  }

  if (!tonalMode && paleBoth && !under && tonalNeutral(x) && tonalNeutral(y) && d < 15) {
    return r(2, 0, 'softNeutral', '밝은 뉴트럴끼리의 부드러운 연결');
  }

  if (tonalMode) {
    // 밝은 뉴트럴끼리(오트밀 × 오프화이트 등)는 부드러운 경계가 톤 배색의 목적 — 최소 2
    const q = paleBoth && tonalNeutral(x) && tonalNeutral(y) ? Math.max(2, qRamp(d, 8, 12, 20)) : qRamp(d, 8, 12, 20);
    return r(q, 0, 'clear', d >= 30 ? '선명한 분리' : d >= 20 ? '저대비 톤에 맞는 정제된 분리' : d >= 12 ? '또렷한 분리' : '은은한 분리');
  }

  const q = qRamp(d, 8, 15, 30);
  return r(q, 0, 'clear', d >= 30 ? '선명한 분리' : d >= 15 ? '또렷한 분리' : '은은한 분리');
}

// ============================================================================
// ① 메인 배색 구조 — 대비 트랙(A): 클래식·프레피·어반 테일러드
//   명도 대비 · 명도 블록 리듬 · 색상·색온도 궁합표 · 상·하 색상 충돌 · 전신 다크
//   반환: { lesson, tags, frameWeight, isFullFrame }
// ============================================================================
function scoreContrastTrack(ctx) {
  const { outer, shirt, bottom, mode, mainTop, oN, bN, tN, major, pt } = ctx;

  const innerPair = pairContrast(mainTop, bottom);
  const outerPair = outer.none ? null : pairContrast(outer, bottom);

  // 아우터와 하의가 거의 같은 '유채색'(예: 블루 패딩 × 데님)이면 의도된 셋업이 아니므로
  // 대비에서 빼 주지 않고(0점 면으로 계산), 프레임 배색으로도 보지 않습니다. 뉴트럴 셋업(네이비·차콜·베이지)은 예외.
  const chromaMatch = !outer.none && sameColor(outer, bottom) && !tonalNeutral(outer);

  // 프레임 배색 감지 (경계 구간 선형 감쇠)
  const nearOuterBottom = !outer.none && sameFamily(outer, bottom) && deltaE(outer, bottom) >= 6 && deltaE(outer, bottom) < 8;
  const frameWeight = (outer.none || nearOuterBottom || chromaMatch) ? 0 : Math.min(
    outer.lightness <= 36 ? 1 : Math.max(0, (42 - outer.lightness) / 6),
    bottom.lightness <= 42 ? 1 : Math.max(0, (48 - bottom.lightness) / 6),
    mainTop.lightness >= 72 ? 1 : Math.max(0, (mainTop.lightness - 64) / 8)
  );
  const isFullFrame = frameWeight >= 0.99;

  // 앞을 연 아우터의 면적 비중(약 60%). 다만 점수는 '주축(이너 ↔ 하의) + 아우터가 살려 주는 만큼'으로 계산해,
  // 좋은 겉옷을 더했다고 평균 때문에 점수가 내려가지 않게 함 (같은 유채색 아우터·하의 '청청'은 예외로 그대로 깎음)
  const OUTER_W = WEIGHTS.outer;
  const contrastSurfaces = (() => {
    if (isFullFrame) return [{ it: mainTop, name: tN, p: innerPair, w: 1 }];
    if (!outerPair) return [{ it: mainTop, name: tN, p: innerPair, w: 1 }];
    if (innerPair.kind === 'clash' && outerPair.kind !== 'clash') return [{ it: outer, name: oN, p: outerPair, w: 1 }];
    if (outerPair.kind === 'clash' && innerPair.kind !== 'clash' && !chromaMatch) return [{ it: mainTop, name: tN, p: innerPair, w: 1 }];
    if (frameWeight > 0) {
      const mainW = Math.round(((1 - OUTER_W) + OUTER_W * frameWeight) * 100) / 100;
      return [
        { it: outer, name: oN, p: outerPair, w: Math.round((1 - mainW) * 100) / 100 },
        { it: mainTop, name: tN, p: innerPair, w: mainW }
      ];
    }
    return [
      { it: outer, name: oN, p: outerPair, w: OUTER_W },
      { it: mainTop, name: tN, p: innerPair, w: 1 - OUTER_W }
    ];
  })();

  const harmonySurfaces = isFullFrame
    ? [{ it: outer, name: oN, p: outerPair, w: WEIGHTS.frameOuter }, { it: mainTop, name: tN, p: innerPair, w: 1 - WEIGHTS.frameOuter }]
    : (frameWeight > 0 && outerPair && innerPair.kind !== 'clash' && outerPair.kind !== 'clash')
      ? [{ it: outer, name: oN, p: outerPair, w: WEIGHTS.semiFrameOuter }, { it: mainTop, name: tN, p: innerPair, w: 1 - WEIGHTS.semiFrameOuter }]
      : contrastSurfaces;

  const blendList = (list, f) => Math.round(list.reduce((sum, x) => sum + x.w * f(x), 0));
  const wPct = x => `${Math.round(x.w * 100)}%`;
  let lessonA = '';
  const tagsA = [];

  // ---- 대비 트랙(A): 클래식·프레피·어반 테일러드 ----
  {
    const KIND = {
      strong: '명도 대비',
      tonal: '톤온톤',
      complement: '블루↔어스 색온도 대비',
      neutralTemp: '무채색↔어스 온도 대비',
      mid: '명도 분리',
      soft: '밝은 색끼리',
      flat: '약한 대비',
      plain: '평범한 대비',
      clash: '같은 색'
    };
    const kindOf = x => (x.p.kind === 'complement' && x.p.deep ? '어두운 색온도 대비' : x.p.kind === 'complement' && x.p.weak ? '중명도 블루↔어스 약한 온도 대비' : KIND[x.p.kind]);
    const TAG = {
      strong: '#고명도대비',
      tonal: '#톤온톤',
      complement: '#색온도대비',
      neutralTemp: '#뉴트럴온도대비',
      mid: '#중간명도대비',
      soft: '#밝은톤배색',
      flat: '#약한대비'
    };
    const lead = contrastSurfaces[0];
    if (isFullFrame) tagsA.push('#프레임대비');
    else if (TAG[lead.p.kind]) tagsA.push(TAG[lead.p.kind]);

    const axisOnly = contrastSurfaces.length > 1 && !chromaMatch;
    let n = axisOnly ? Math.max(innerPair.pts, blendList(contrastSurfaces, x => x.p.pts)) : blendList(contrastSurfaces, x => x.p.pts);
    // 비슷한 뉴트럴 컬럼이면 같은 색 컬럼처럼 '아우터 ↔ 하의' 대비를 컬럼 정도만큼 반영
    const colW = outerPair && !isFullFrame ? nearColumnWeight(outer, mainTop, bottom) : 0;
    if (colW > 0) n = Math.max(n, Math.round(colW * outerPair.pts + (1 - colW) * n));
    if (isFullFrame) {
      lessonA += `<b>[프레임 중심 대비 (${pt('structure', n, '프레임 중심 이너 ↔ 하의 대비', 'A')})]</b> 다크 아우터(${oN}, 명도 ${outer.lightness})와 다크 하의(${bN}, 명도 ${bottom.lightness})가 바깥 틀을 잡고 밝은 이너(${tN}, 명도 ${mainTop.lightness})가 중심을 여는 프레임 배색이므로, 상·하 대비는 중심 이너 기준으로 판정합니다. ${tN} ↔ ${bN}의 명도 차이 <b>${innerPair.d}</b>로 위아래가 시원하게 열립니다.`;
    } else if (contrastSurfaces.length === 1) {
      const p = lead.p, pTop = lead.it, pTopN = lead.name;
      const vs = `${pTopN}(명도 ${pTop.lightness})${P.wa(pTopN)} ${bN}(명도 ${bottom.lightness})`;
      const why = {
        clash: `${J.wa(pTopN)} ${J.ga(bN)} 같은 색(ΔE00 6 미만)이라 명도 대비 가점은 없습니다. 의도된 원톤 여부는 ③에서 판정합니다.`,
        strong: `${vs}의 명도 차이 <b>${p.d}</b>. 40 이상이면 위아래 두 색 면이 또렷하게 갈리고, ${CONTRAST_FULL} 이상에서 만점(+${CONTRAST_MAX})입니다.`,
        tonal: `${vs}${P.eun(bN)} 같은 ${TONE_KO[pTop.tone]} 계열 안에서 명도만 ${p.d} 차이 납니다. 색 수는 하나로 절제하면서 깊이를 만드는 배색입니다.`,
        complement: p.deep
          ? `${vs}${P.eun(bN)} 차가운 블루 계열과 따뜻한 어스 계열이지만 둘 다 명도 30 미만이라 온도 차이가 잘 드러나지 않습니다. 이런 조합은 톤 트랙(B)에서 제값을 받습니다.`
          : p.weak
            ? `${vs}${P.eun(bN)} 블루와 어스로 색온도는 다르지만, 블루가 딥 네이비가 아닌 중명도이고 명도 차이도 ${p.d}뿐이라 위아래가 밋밋하게 붙습니다. 그래서 최소점을 +${MIDBLUE_FLOOR}로 낮춰 봅니다(딥 네이비는 +${COMPLEMENT_FLOOR}).`
            : `${vs}${P.eun(bN)} 차가운 블루 계열과 따뜻한 어스 계열입니다. 명도가 가까워도 색온도로 분리되는 클래식 공식이라 최소 +${COMPLEMENT_FLOOR}점을 보장합니다.`,
        neutralTemp: `${vs}의 명도 차이는 ${p.d}이지만, 블랙·차콜의 차가운 무채색과 베이지·카멜의 따뜻한 기운이 맞붙어 명도 차이보다 또렷하게 갈립니다. 그래서 최소 +${NEUTRAL_TEMP_FLOOR}점을 보장합니다.`,
        mid: `${vs}의 명도 차이 ${p.d}. 차이가 클수록 연속으로 오르고 ${CONTRAST_FULL}부터 만점(+${CONTRAST_MAX})입니다.`,
        soft: `${vs}${P.eun(bN)} 둘 다 명도 70 이상이라 차이(${p.d})가 작아도 답답하지 않게 이어집니다.`,
        flat: `${vs}${P.eun(bN)} 계열은 다르지만 명도 차이가 ${p.d}뿐이라 위아래가 흐리게 붙습니다.`,
        plain: `${vs}의 명도 차이가 ${p.d}로 크지 않습니다.`
      }[p.kind];
      lessonA += `<b>[${kindOf(lead)} (${p.kind === 'clash' ? '±0점' : pt('structure', n, kindOf(lead), 'A')})]</b> ${why}`;
      if (outerPair) {
        const matchedN = lead.it === outer ? tN : oN;
        lessonA += ` (${J.eun(matchedN)} 하의와 같은 색이라 이 대비에서 빼고 ③에서 컬러 컬럼으로 판정합니다.)`;
      }
    } else {
      lessonA += `<b>[상체 ↔ 하의 대비 (${pt('structure', n, frameWeight > 0 ? '세미 프레임 상체 ↔ 하의 대비' : '상체(아우터·이너) ↔ 하의 대비', 'A')})]</b> 앞을 연 아우터와 이너가 함께 상체 색 면을 이루므로 면적 비율로 합산합니다${frameWeight > 0 ? '(세미 프레임 효과로 중심 이너 비중을 높임)' : ''}.<br>`
        + contrastSurfaces.map(x => `· ${x.name}(명도 ${x.it.lightness}, 비중 약 ${wPct(x)}) ↔ ${bN}(명도 ${bottom.lightness}): 차이 ${x.p.d} · ${kindOf(x)} ${x.p.pts}점`).join('<br>')
        + `<br>${axisOnly && n === innerPair.pts ? `주축(${tN} ↔ ${bN})이 더 좋아, 겉옷이 깎지 않도록 주축 점수(${n})를 씁니다.` : `두 면이 모두 하의와 잘 갈려야 만점(+${CONTRAST_MAX})입니다.`}`;
    }
  }

  // 명도 구조: 3단 리듬 / 프레임·컬럼 구조 / 2단 블록 중 하나 (점수는 rules.js PTS)
  const STEP = THRESH.valueStep;
  const blocks = (() => {
    const Ls = major.map(i => i.lightness).sort((a, b) => a - b);
    const out = [[Ls[0]]];
    for (let k = 1; k < Ls.length; k++) {
      if (Ls[k] - Ls[k - 1] < STEP) out[out.length - 1].push(Ls[k]);
      else out.push([Ls[k]]);
    }
    return out;
  })();
  const blockGap = blocks.length === 2 ? Math.min(...blocks[1]) - Math.max(...blocks[0]) : 0;
  // 명도 리듬은 차분한 색에서만 온전히: 큰 면에 고채도(채도 30~50, 데님 제외)가 있으면 그만큼 줄임
  const calm = 1 - Math.max(0, ...major.filter(i => !isDenim(i)).map(i => clamp01((i.chroma - THRESH.calmChroma) / (THRESH.loudChroma - THRESH.calmChroma))));
  if (blocks.length >= 3) {
    tagsA.push('#명도3단리듬');
    lessonA += `<br><br>🎚️ <b>명도 3단 리듬 (${pt('structure', Math.round(PTS.rhythm3 * calm), '명도 3단 리듬', 'A')}):</b> 큰 색 면이 어두움(${blocks[0].join('·')})·중간(${blocks[1].join('·')})·밝음(${blocks[2].join('·')}) 세 단계로 18 이상씩 떨어져 있습니다.`;
  } else if (blocks.length === 2 && blockGap >= 30) {
    // 겹쳐 입은 셔츠 칼라가 가장 밝은 면보다 18 이상 밝으면 얼굴 아래 세 번째 단(밝은 포인트)을 만듦
    const collarStep = mode === 'layered' && shirt.lightness - Math.max(...major.map(i => i.lightness)) >= STEP;
    // 구조 가점은 '명도 리듬·프레임·컬럼' 중 하나만: 프레임(어두움-밝음-어두움)과 컬럼(같은 뉴트럴 세로 줄)은
    // 3단 리듬과 같은 급의 구조로 보고, 그 밖의 2단 블록은 간격 30 → 40 사이 서서히
    //   (같은 구조를 ③ 팔레트에서 또 세던 프레임 +2·컬럼 +3은 없앰)
    // 큰 면이 둘뿐이면 블록 간격 = 명도 대비라 이미 위에서 셈 → 2단 블록 0 (칼라가 3단을 만들 때만 가점)
    const colW = contrastSurfaces.length === 1 && !outer.none ? 1 : nearColumnWeight(outer, mainTop, bottom);
    const structW = Math.max(frameWeight, colW);
    const blockN = major.length < 3 ? 0 : PTS.structure * structW + (PTS.block2Min + (PTS.block2Max - PTS.block2Min) * clamp01((blockGap - 30) / 10)) * (1 - structW);
    // 칼라 3단과 2단 블록·구조 중 큰 쪽 하나만 (칼라를 받쳐 입었다고 구조 점수가 내려가지 않게)
    const useCollar = collarStep && PTS.collarStep > blockN;
    const n = Math.round((useCollar ? PTS.collarStep : blockN) * calm);
    if (n > 0) {
      tagsA.push(useCollar ? '#칼라3단리듬' : structW >= 0.99 ? (frameWeight >= colW ? '#프레임구조' : '#컬럼구조') : '#명도2단블록');
      lessonA += useCollar
        ? `<br><br>🎚️ <b>칼라가 만든 3단 리듬 (${pt('structure', n, '칼라가 만든 3단 리듬', 'A')}):</b> 큰 색 면은 어두운 블록(${blocks[0].join('·')})과 밝은 블록(${blocks[1].join('·')})으로 ${blockGap} 갈리고, 목 위의 ${shirt.name} 칼라(명도 ${shirt.lightness})가 가장 밝은 세 번째 단을 얹어 줍니다.`
        : structW >= 0.99
          ? `<br><br>🎚️ <b>${frameWeight >= colW ? '프레임 구조' : '컬럼 구조'} (${pt('structure', n, frameWeight >= colW ? '프레임 구조' : '컬럼 구조', 'A')}):</b> ${frameWeight >= colW ? `어두운 바깥 틀(${oN}·${bN})이 밝은 중심(${tN})을 감싸는` : `같은 뉴트럴의 이너·하의가 세로로 이어지고 ${oN}가 양옆을 감싸는`} 구조로, 3단 리듬과 같은 급(+${PTS.structure})으로 봅니다. 이 구조는 여기서 한 번만 셉니다.`
          : `<br><br>🎚️ <b>깔끔한 2단 명도 블록 (${pt('structure', n, '깔끔한 2단 명도 블록', 'A')}):</b> 큰 색 면이 어두운 블록(${blocks[0].join('·')})과 밝은 블록(${blocks[1].join('·')}) 두 덩어리로 ${blockGap} 떨어져 갈립니다. 간격 40 이상이면 3단 리듬과 같은 +${PTS.block2Max}점입니다(30~39는 +${PTS.block2Min}).`;
    } else if (major.length >= 2) {
      lessonA += `<br><br>🎚️ <b>명도 구조 (±0점):</b> ${major.length < 3 ? '큰 색 면이 두 개뿐이라 2단 블록은 위의 상·하 명도 대비로 이미 반영했습니다.' : '큰 면에 채도 높은 색이 있어 명도 구조 가점을 주지 않습니다.'}`;
    }
  } else if (major.length >= 3 && (() => {
    // 18에서 딱 끊지 않도록: 간격이 15~17인 '완만한 3단'은 절반(+2)
    const Ls = major.map(i => i.lightness).sort((a, b) => a - b);
    return Ls[1] - Ls[0] >= 15 && Ls[2] - Ls[1] >= 15;
  })()) {
    const Ls = major.map(i => i.lightness).sort((a, b) => a - b);
    tagsA.push('#명도3단리듬');
    lessonA += `<br><br>🎚️ <b>완만한 명도 3단 리듬 (${pt('structure', Math.round(PTS.rhythmSoft3 * calm), '완만한 명도 3단 리듬', 'A')}):</b> 큰 색 면이 ${Ls.join('·')}로 세 단계를 이루지만 간격(${Ls[1] - Ls[0]}·${Ls[2] - Ls[1]})이 18에 조금 못 미쳐 절반만 반영합니다.`;
  } else if (major.length >= 2) {
    lessonA += `<br><br>🎚️ <b>명도 구조 (±0점):</b> 큰 색 면의 명도(${major.map(i => i.lightness).join('·')})가 18 이상 간격의 3단도, 30 이상 갈린 2단 블록도 아니라 구조 가점은 없습니다.`;
  }

  // 색상·색온도 궁합표
  {
    const greenPair = (c, e) => c.hue < 255 && e.hue > 100;
    const harmonyFor = x => {
      const top = x.it;
      const p = x.p;
      const cands = [];
      if (p.kind === 'clash') return null;

      // 1. 블루·네이비 × 카키·카멜·베이지 (+8 / complement 시 +4) & 블루·네이비 × 다크 어스 (+6 / +4)
      if ((bottom.tone === 'earth' && isCool(top) && !greenPair(top, bottom))
          || (top.tone === 'earth' && isCool(bottom) && !greenPair(bottom, top))) {
        const earth = bottom.tone === 'earth' ? bottom : top;
        const khaki = earth.lightness >= 58;
        if (p.weak) {
          cands.push({
            n: PTS.midBlueEarth,
            label: '중명도 블루 × 어스 (명도 차 작음)',
            tag: '#블루어스',
            text: `블루 × 어스의 색온도 대비이긴 하지만, 블루가 중명도이고 명도 차이가 ${p.d}뿐이라 딥 네이비 × 카키 같은 클래식 효과는 절반 이하만 납니다`
          });
        } else {
          cands.push({
            n: khaki ? PTS.blueKhaki : PTS.blueDarkEarth,
            label: khaki ? '블루·네이비 × 카키·카멜 색온도 대비' : '블루·네이비 × 다크 어스 색온도 대비',
            tag: '#블루어스',
            text: `${khaki ? '블루·네이비 × 카키·카멜·베이지' : '블루·네이비 × 브라운·올리브'} — 차가운 색과 따뜻한 색이 서로를 살리는 가장 오래 검증된 색온도 대비`
          });
        }
      }

      // 2. 블루·네이비 × 그레이·차콜 (어반 클래식, +7 / 둘 다 다크면 +6)
      if ((isCool(top) && bottom.tone === 'mono' && bottom.lightness >= 20 && bottom.lightness <= 85)
          || (top.tone === 'mono' && top.lightness >= 20 && top.lightness <= 85 && isCool(bottom))) {
        const bothDark = top.lightness <= 32 && bottom.lightness <= 32;
        const midBlueFlat = isMidBlue(isCool(top) ? top : bottom) && p.d < MIDBLUE_GAP;
        cands.push(midBlueFlat
          ? {
            n: PTS.midBlueGrey,
            label: '중명도 블루 × 그레이 (명도 차 작음)',
            tag: '#네이비그레이',
            text: `블루와 그레이 조합이지만 블루가 딥 네이비가 아닌 중명도이고 명도 차이가 ${p.d}뿐이라, 네이비 수트 × 차콜 같은 사르토리얼 효과는 일부만 납니다`
          }
          : {
            n: bothDark ? PTS.blueGreyDark : PTS.blueGrey,
            label: '블루·네이비 × 그레이 (어반 클래식)',
            tag: '#네이비그레이',
            text: '네이비·블루와 그레이·차콜의 만남 — 테일러링과 도시적 미니멀리즘 양쪽에서 검증된 최상위 정석 배색'
          });
      }

      // 3. 블랙·차콜 × 베이지·카멜 (모던 뉴트럴, +6)
      if ((top.tone === 'mono' && top.lightness <= 35 && bottom.tone === 'earth' && bottom.lightness >= 55)
          || (bottom.tone === 'mono' && bottom.lightness <= 35 && top.tone === 'earth' && top.lightness >= 55)) {
        cands.push({
          n: PTS.blackCamel,
          label: '블랙·차콜 × 베이지·카멜',
          tag: '#모던뉴트럴',
          text: '어두운 무채색이 따뜻한 베이지·카멜의 윤곽을 세련되게 눌러 주는 현대 클래식 핵심 뉴트럴 조합'
        });
      }

      // 4. 세이지·그린 × 어스 (+6) & 세이지·그린 × 무채색·네이비 (+5)
      if (((top.tone === 'green' && bottom.tone === 'earth') || (bottom.tone === 'green' && top.tone === 'earth')) && p.d >= 20) {
        cands.push({
          n: PTS.sageEarth,
          label: '세이지·그린 × 어스 (보태니컬 배색)',
          tag: '#보태니컬어스',
          text: '부드러운 세이지·라이트 그린과 브라운·올리브·카멜 어스톤이 자연스럽게 어울리는 유기적 배색'
        });
      }
      if (((top.tone === 'green' && ['mono', 'navy'].includes(bottom.tone)) || (bottom.tone === 'green' && ['mono', 'navy'].includes(top.tone))) && p.d >= 25) {
        cands.push({
          n: PTS.sageNeutral,
          label: '세이지·그린 × 무채색·네이비',
          tag: '#모던세이지',
          text: '차분한 그린 톤을 차콜·블랙·네이비가 깔끔하게 눌러 주는 세련된 어반 배색'
        });
      }

      // 5. 올리브 중화 (+5) & 데님 중화 (+5)
      if (isOlive(bottom) && (['mono', 'navy'].includes(top.tone) || top.lightness >= 70)) {
        cands.push({ n: PTS.olive, label: '올리브의 중화 작용', tag: '#올리브', text: `채도가 빠진 올리브(채도 ${bottom.chroma})는 무채색·네이비·밝은 색 어디에나 붙는 '제2의 데님'` });
      }
      // 위아래가 바뀌어도 같은 원리: 올리브 아우터·상의 × 무채색·네이비·데님·밝은 하의 (M-65 필드 재킷 + 데님 같은 정석)
      if (isOlive(top) && (['mono', 'navy'].includes(bottom.tone) || isDenim(bottom) || bottom.lightness >= 70)) {
        cands.push({ n: PTS.olive, label: '올리브의 중화 작용', tag: '#올리브', text: `채도가 빠진 올리브(채도 ${top.chroma})는 무채색·네이비·데님 어디에나 붙는 중간색 — 필드 재킷 + 데님 같은 정석` });
      }
      if (isDenim(bottom) && ['mono', 'earth'].includes(top.tone)) {
        cands.push({ n: PTS.denimNeutral, label: '데님 × 뉴트럴', tag: '#데님', text: '중청 데님의 푸른 기가 무채색·어스 색과 색온도로 자연스러운 분리를 만듦' });
      }

      // 6. 같은 계열 톤온톤 (+5, 명도 차 12~17은 서서히)
      const tonalN = Math.round(PTS.tonal * Math.min(1, (p.d - TONAL_FROM) / (TONAL_FULL - TONAL_FROM)));
      if (top.tone !== 'mono' && sameFamily(top, bottom) && tonalN >= 1) {
        cands.push({ n: tonalN, label: '같은 계열 톤온톤', tag: '#톤온톤', text: `같은 ${TONE_KO[bottom.tone]} 계열에서 명도만 ${p.d} 차이 — 색상은 하나로 통일하고 깊이만 조절${tonalN < PTS.tonal ? ` (명도 차 ${TONAL_FULL} 미만이라 일부만 반영)` : ''}` });
      }

      // 7. 화이트·오프화이트 캔버스 (+8 — 블루×카키와 같은 최상위: 화이트 셔츠는 컬러 셔츠보다 낮을 이유가 없는 기준점)
      if (top.lightness >= 88 && top.chroma < 8 && bottom.lightness < 88) {
        cands.push({ n: PTS.whiteCanvas, label: '화이트·오프화이트 캔버스', tag: '#화이트캔버스', text: `화이트·오프화이트(명도 ${top.lightness})는 어떤 하의 색도 또렷하게 살려 주는 보편 뉴트럴 캔버스` });
      }

      // 8. 무채색 × 어스 뉴트럴 (+3) & 무채색 명도 대비 (+3)
      if (((bottom.tone === 'earth' && top.tone === 'mono') || (bottom.tone === 'mono' && top.tone === 'earth')) && p.d >= 18) {
        cands.push({ n: PTS.monoEarth, label: '무채색 × 어스 뉴트럴', tag: '#뉴트럴', text: `무채색과 따뜻한 어스 뉴트럴이 명도 차이 ${p.d}로 갈림 — 무채색끼리보다 온기가 있음` });
      }
      const monoN = Math.round(PTS.monoContrast * clamp01((p.d - 30) / 10));
      if (bottom.tone === 'mono' && top.tone === 'mono' && monoN >= 1) {
        cands.push({ n: monoN, label: '무채색 명도 대비', tag: '#모노크롬', text: `밝은 무채색 × 다크 무채색(차이 ${p.d})의 선명하고 군더더기 없는 모노크롬 대비` });
      }

      return cands.length ? cands.reduce((m, c) => (c.n > m.n ? c : m)) : null;
    };

    const hs = harmonySurfaces.map(x => ({ x, h: harmonyFor(x) }));
    const blended = blendList(harmonySurfaces, x => (hs.find(e => e.x === x).h || { n: 0 }).n);
    // 겉옷이 궁합을 깎지 않게: 주축(이너 ↔ 하의) 궁합보다 낮아지면 주축 값을 씀 (청청은 예외)
    const innerH = harmonySurfaces.length > 1 && !chromaMatch ? (harmonyFor({ it: mainTop, name: tN, p: innerPair, w: 1 }) || { n: 0 }).n : 0;
    const n = Math.max(blended, innerH);
    const main = hs.filter(e => e.h).sort((u, v) => v.h.n * v.x.w - u.h.n * u.x.w)[0];
    if (main) tagsA.push(main.h.tag);
    if (n) {
      lessonA += `<br><br>🌡️ <b>색상·색온도 궁합 (${pt('structure', n, harmonySurfaces.length > 1 ? `색상 궁합 (${main.h.label} 중심)` : main.h.label, 'A')}):</b> `
        + (harmonySurfaces.length === 1
          ? `${main.h.text}.`
          : hs.map(e => `${e.x.name}(비중 ${wPct(e.x)}) × ${bN}: ${e.h ? `${e.h.label} ${e.h.n}점 — ${e.h.text}` : '검증된 공식 없음 0점'}`).join('<br>') + `<br>${isFullFrame ? '프레임 바깥 틀(아우터×하의 60%)과 중심 이너(40%)의 궁합을 합산했습니다.' : '상체 두 면의 궁합을 면적 비율로 합산했습니다.'}`);
    } else {
      lessonA += `<br><br>🌡️ <b>색상·색온도 궁합 (±0점):</b> 상·하의 색상 관계가 블루×어스, 네이비×그레이, 블랙×카멜, 세이지×어스, 올리브·데님 중화, 톤온톤 같은 검증된 공식에 해당하지 않습니다.`;
    }
  }

  // 상·하 색상 충돌
  {
    const clashes = harmonySurfaces.filter(x => hueRelation(x.it, bottom) === 'clash');
    const n = blendList(harmonySurfaces, x => (clashes.includes(x) ? PTS.hueClash : 0));
    if (n < 0) {
      tagsA.push('#색상충돌');
      lessonA += `<br><br>⚠️ <b>상·하 색상 충돌 (${pt('structure', n, '상·하 색상 충돌', 'A')}):</b> ${clashes.map(x => `${x.name} × ${bN} (색상 차 ${hueGap(x.it, bottom)}°)`).join(', ')} — 유사색도 같은 색온도도 뮤트 보색도 아닌 유채색끼리입니다.`;
    }
  }

  // 전신 다크 (대비 트랙 한정)
  if (major.length >= 2 && major.every(i => i.lightness < 32)) {
    tagsA.push('#전신다크');
    lessonA += `<br><br>⚠️ <b>밝은 면이 없는 다크 (${pt('structure', PTS.allDark, '전신 다크', 'A')}):</b> 큰 색 면이 모두 명도 32 미만이라 대비 기준으로는 윤곽이 묻힙니다. 이런 룩은 톤 트랙(B)의 깊이·톤 단계로 평가받습니다.`;
  }

  return { lesson: lessonA, tags: tagsA, frameWeight, isFullFrame };
}

// ============================================================================
// ① 메인 배색 구조 — 톤 트랙(B): 2026 저대비·콰이어트 럭셔리
//   탁도 통일 · 색상·색온도 조화 · 톤 단계 · 딥 톤 · 키 컬러 · 칼라 결 · 경계 감쇠
//   큰 면끼리 명도 폭(spread)이 46 미만일 때만 채점합니다.
//   반환: { on, spread, lesson, tags }
// ============================================================================
function scoreToneTrack(ctx) {
  const { outer, shirt, bottom, shoes, mode, mainTop, hN, nameOf, major, pt, led } = ctx;
  let lessonB = '';
  const tagsB = [];

  const majL = major.map(i => i.lightness);
  const maxMajL = Math.max(...majL);
  const spread = maxMajL - Math.min(...majL);
  const mutedOK = i => i.chroma <= 22 || (i.tone === 'earth' && i.chroma <= 28) || isDenim(i) || i.tone === 'burgundy';
  const chromatic = major
    .filter(i => i.tone !== 'mono' && i.chroma >= 6)
    .filter((x, k, arr) => !arr.slice(0, k).some(y => sameColor(x, y)));
  const hasNeutralBase = major.some(i => i.tone === 'mono' || i.chroma < 6);
  const maxHueGap = chromatic.length >= 2 ? Math.max(...chromatic.flatMap(x => chromatic.map(y => hueGap(x, y)))) : 0;
  const temps = new Set(chromatic.map(i => i.temp).filter(t => t !== 'neutral'));
  const deepWeight = maxMajL <= THRESH.deepFull ? 1 : Math.max(0, (THRESH.deepZero - maxMajL) / (THRESH.deepZero - THRESH.deepFull));
  const TONE_FULL = THRESH.toneFull;
  const TONE_OFF = THRESH.toneOff;
  const toneTrackOn = spread < TONE_OFF;
  const toneFade = spread <= TONE_FULL ? 1 : (TONE_OFF - spread) / (TONE_OFF - TONE_FULL);

  if (toneTrackOn) {
    const parts = [];
    const adj = [];
    if (!outer.none) adj.push([outer, mainTop]);
    adj.push([mainTop, bottom]);
    const rel = adj.map(([x, y]) => {
      const d = deltaE(x, y), dl = Math.abs(x.lightness - y.lightness);
      // 근접색(6~8)은 정도(nearness)로 따로 재고, 단계/평탄 판정은 색차 8 이상일 때와 같은 기준으로
      return { d, near: nearness(d), kind: d < 6 ? 'same' : (dl >= 5 || !sameFamily(x, y)) ? 'step' : 'flat' };
    });
    const near = rel.filter(r => r.near > 0);
    const nearW = near.length ? Math.max(...near.map(r => r.near)) : 0;
    const keep = 1 - nearW;   // 근접색이 있을수록 톤 트랙 가점을 줄임 (완전 근접이면 0)
    const hasStep = rel.some(r => r.kind === 'step');
    const hasFlat = rel.some(r => r.kind === 'flat');
    const pureMono = major.length >= 2 && major.every(i => sameColor(i, major[0]) && tonalNeutral(i));
    const hasMonoBreak = (mode === 'layered' && deltaE(mainTop, shirt) >= 15) || (!shoes.none && deltaE(bottom, shoes) >= 15);

    // ① 탁도 통일 (+2 / -4)
    if (major.every(mutedOK)) {
      parts.push(`<b>탁도 통일 (${pt('structure', PTS.muted, '탁도 통일', 'B')})</b> 큰 색 면이 모두 채도를 억제한 뮤트 톤이라 시각적 결이 하나로 모입니다.`);
    } else {
      const loud = major.filter(i => !mutedOK(i));
      parts.push(`<b>탁도 불일치 (${pt('structure', PTS.mutedMiss, '탁도 불일치', 'B')})</b> ${loud.map(i => `${nameOf(i)}(채도 ${i.chroma})`).join(', ')}의 채도가 튀어 뮤트 톤의 결이 깨집니다.`);
    }

    // ② 색상·색온도 조화
    let hueHarmony = false;
    if (pureMono) {
      hueHarmony = true;
      tagsB.push('#원톤모노크롬');
      // 의도된 원톤은 여기서 한 번만 보상합니다(③에서는 따로 가점하지 않음).
      const warmMono = major[0].tone !== 'mono' && major[0].chroma >= 6;
      const monoPts = hasMonoBreak ? MONO_BREAK : MONO_FLAT;
      parts.push(hasMonoBreak
        ? `<b>원톤 + 포인트 브레이크 (${pt('structure', monoPts, '원톤(브레이크 있음)', 'B')})</b> 큰 색 면을 정확히 같은 색(${nameOf(major[0])})으로 맞추고, 칼라나 신발이 한 번 끊어 주는 완성형 원톤입니다.`
        : warmMono
          ? `<b>브레이크 없는 색 원톤 (${pt('structure', monoPts, '원톤(브레이크 없음, 유채색)', 'B')})</b> 전신을 같은 ${nameOf(major[0])} 계열로 맞춘 톤온톤입니다. 색에 온기가 있어 평면적이지는 않지만, 밝은 칼라나 신발로 한 번 끊으면 더 또렷해집니다.`
          : `<b>브레이크 없는 회색 원톤 (${pt('structure', monoPts, '원톤(브레이크 없음, 무채색)', 'B')})</b> 전신이 같은 무채색(${nameOf(major[0])})으로 이어지는데 끊어 주는 밝은 신발이나 칼라가 없어 평면적으로 읽힙니다.`);
    } else if (chromatic.length === 0 && hasStep && Math.round(PTS.monoTonal * keep) >= 1) {
      hueHarmony = true;
      tagsB.push('#모노크롬톤온톤');
      parts.push(`<b>모노크롬 무채색 톤온톤 (${pt('structure', Math.round(PTS.monoTonal * keep), '모노크롬 무채색 톤온톤', 'B')})</b> 블랙·차콜·그레이 같은 무채색 안에서 명도 단계만으로 깊이를 만드는 절제된 미니멀 배색입니다.`);
    } else if (chromatic.length === 1 && !hasNeutralBase) {
      parts.push(`<b>한 색의 원톤 (±0점)</b> 큰 색 면이 모두 같은 색이라 색의 조화는 ③ 원톤 판정에서 다룹니다.`);
    } else if (chromatic.length === 1 && mutedOK(chromatic[0]) && ['earth', 'navy', 'green', 'blue', 'mauve', 'burgundy'].includes(chromatic[0].tone)) {
      hueHarmony = true;
      parts.push(`<b>무채색 + 뮤트 한 색 (${pt('structure', PTS.neutralPlusOne, '무채색 + 뮤트 한 색', 'B')})</b> 무채색 바탕에 ${nameOf(chromatic[0])}의 가라앉은 색 하나를 얹었습니다. 블랙 × 네이비, 차콜 × 다크 브라운처럼 무채색이 뮤트 컬러 하나를 조용히 받칩니다.`);
    } else if (chromatic.length <= 1) {
      parts.push(`<b>무채색 바탕 (${pt('structure', PTS.neutralBase, '무채색 바탕', 'B')})</b> 색이 있는 면이 ${chromatic.length ? '한 가지뿐이고 뮤트하지 않아' : '없고 단계도 약해'} 기본 점수만 부여합니다.`);
    } else if (maxHueGap <= 60) {
      const offHue = chromatic.flatMap((x, k) => chromatic.slice(k + 1).map(y => [x, y])).find(([x, y]) => Math.abs(x.lightness - y.lightness) <= 5 && hueGap(x, y) >= 15 && !isDenim(x) && !isDenim(y));
      if (offHue) {
        const [x, y] = offHue;
        tagsB.push('#어긋난유사색');
        parts.push(`<b>같은 밝기의 어긋난 유사색 (${pt('structure', PTS.offHueAnalog, '유사색 (같은 밝기·색상 어긋남)', 'B')})</b> ${nameOf(x)}(명도 ${x.lightness})${P.wa(nameOf(x))} ${nameOf(y)}(명도 ${y.lightness})${P.eun(nameOf(y))} 명도가 거의 같은 채 색상만 ${hueGap(x, y)}° 어긋나 '맞추다 만 색'으로 읽힙니다.`);
      } else {
        hueHarmony = true;
        parts.push(`<b>유사색 조화 (${pt('structure', PTS.analog, '유사색 조화', 'B')})</b> 색이 있는 면들의 색상 차이가 ${maxHueGap}° 이내라 자연스럽게 한 계열로 이어집니다.`);
      }
    } else if (temps.size <= 1) {
      hueHarmony = true;
      parts.push(`<b>색온도 통일 (${pt('structure', PTS.tempUnity, '색온도 통일', 'B')})</b> 색상은 ${maxHueGap}° 다르지만 모두 ${[...temps][0] === 'warm' ? '따뜻한' : '차가운'} 쪽이라 온도가 맞습니다.`);
    } else if (chromatic.every(mutedOK) && Math.min(...chromatic.map(i => clamp01((52 - i.lightness) / 6))) > 0) {
      // 딥 정도: 명도 46 이하 1 → 52에서 0. 그 사이는 다음 규칙(뮤트 한난 +5 또는 따로 놂 -4) 점수와 섞음
      const dw = Math.min(...chromatic.map(i => clamp01((52 - i.lightness) / 6)));
      const alt = chromatic.every(i => i.lightness <= 58) && Math.max(...chromatic.map(i => i.lightness)) - Math.min(...chromatic.map(i => i.lightness)) <= 25 ? PTS.mutedWarmCool : PTS.apart;
      const greenish = chromatic.some(i => i.tone === 'earth' && i.hue > 100) && chromatic.some(i => isCool(i) && i.hue < 255);
      const full = greenish ? PTS.tealOlive : PTS.deepComplement;
      const n = Math.round(full * dw + alt * (1 - dw));
      hueHarmony = n > 0;
      const semi = dw < 1 ? ` — 명도가 46을 조금 넘어 ${Math.round(dw * 100)}%만 딥 톤으로 봄` : '';
      parts.push(greenish
        ? `<b>청록 × 올리브 뮤트 조화 (${pt('structure', n, '청록 × 올리브 조화', 'B')})</b>${semi} 둘 다 초록 기운을 품은 가라앉은 색이라 차가움과 따뜻함이 부딪히지 않습니다. 다만 블루 × 브라운만큼 검증된 조합은 아니라 가점을 낮게 둡니다.`
        : `<b>딥 저대비 보색 (${pt('structure', n, dw < 1 ? '세미 딥 저대비 보색' : '딥 저대비 보색', 'B')})</b> 깊게 가라앉은 차가운 색과 따뜻한 색(에스프레소·올리브·버건디)을 같은 깊이(명도 46 이하)로 맞춘 지적인 저대비 배색입니다.${semi}`);
    } else if (chromatic.every(i => mutedOK(i) && i.lightness <= 58)
               && Math.max(...chromatic.map(i => i.lightness)) - Math.min(...chromatic.map(i => i.lightness)) <= 25) {
      hueHarmony = true;
      parts.push(`<b>뮤트 한난 조화 (${pt('structure', PTS.mutedWarmCool, '뮤트 한난 조화', 'B')})</b> 차가운 색과 따뜻한 색이 섞였지만 둘 다 채도를 낮춘 중간 톤이라 결이 같습니다.`);
    } else {
      parts.push(`<b>색 계열이 따로 놂 (${pt('structure', PTS.apart, '색 계열이 따로 놂', 'B')})</b> 차가운 색과 따뜻한 색이 명도나 채도의 결까지 달라 하나의 톤으로 묶이지 않습니다.`);
    }

    // ②-1 큰 면의 유채색이 세 가지 이상이면 저대비에서는 색끼리 뭉개짐 (-2)
    const majorFams = groupFamilies(major);
    if (majorFams.length >= 3) {
      tagsB.push('#큰면3색');
      parts.push(`<b>큰 면에 색이 셋 (±0점, 감점은 ③ 3색 법칙에서 한 번만)</b> ${majorFams.map(f => f.map(nameOf).join('·')).join(' / ')}처럼 넓은 면에 색이 세 가지나 있습니다. 명도 차이가 작은 톤 배색에서는 색끼리 뭉개져 흐릿해지기 쉽습니다.`);
    }

    // ③ 톤 단계 (+5 / +2, 순수 원톤은 위에서 구조 반영)
    if (!pureMono) {
      const stepN = hasStep && !hasFlat ? PTS.toneStep : hasStep ? PTS.toneStepPartial : 0;
      if (near.length && Math.round(stepN * keep) < stepN) parts.push(`<b>근접색 (${stepN ? pt('structure', Math.round(stepN * keep), '톤 단계 (근접색으로 일부만)', 'B') : '±0점'})</b> 맞닿은 면의 색차가 ${near.map(r => r.d).join(', ')}로 같은 색도 다른 색도 아닙니다. 감점은 ② 인접 경계에서 한 번만 적용합니다.`);
      else if (hasStep && !hasFlat) parts.push(`<b>톤 단계 (${pt('structure', PTS.toneStep, '톤 단계', 'B')})</b> 맞닿은 면끼리 색차 ${rel.map(r => r.d).join(' · ')}로, 같은 깊이 안에서 명도나 색상이 한 단계씩 또렷이 달라집니다.`);
      else if (hasStep) parts.push(`<b>부분 톤 단계 (${pt('structure', PTS.toneStepPartial, '부분 톤 단계', 'B')})</b> 맞닿은 면 중 일부(색차 ${rel.map(r => r.d).join(' · ')})는 단계가 생기지만, 나머지는 같은 계열에서 명도 차이 5 미만으로 평탄합니다.`);
      else if (rel.some(r => r.kind === 'flat')) parts.push(`<b>명도 평탄 (±0점)</b> 같은 계열인데 명도가 거의 같아(차이 5 미만) 톤의 단계가 생기지 않습니다.`);
    }

    // ④ 깊이 / 라이트 뉴트럴 톤온톤 (색이 이미 조화를 이룰 때만: '어둡고 탁함' 자체는 가점이 아님)
    const lightNeutral = i => i.lightness >= 60 && ['mono', 'earth'].includes(i.tone) && i.chroma <= 28;
    // 딥 톤: 저대비 명도 통일의 일부로만 최대 +2 (예전 +3과 키 컬러 +2를 합쳐 트렌드 가점이 최대 +5였음)
    const deepPts = Math.round(PTS.deepTone * deepWeight * keep);
    if (deepPts > 0 && hueHarmony) {
      tagsB.push('#2026딥톤');
      parts.push(`<b>2026 F/W 딥 톤 (${pt('structure', deepPts, deepWeight >= 1 ? '딥 톤' : '세미 딥 톤', 'B')})</b> 큰 색 면의 최대 명도가 ${maxMajL}로 깊이감이 있으며 ${hasStep ? '명도 단계가' : '색의 통일이'} 분명합니다.`);
    } else if (major.length >= 2 && major.every(lightNeutral) && Math.round(PTS.lightNeutral * keep) >= 1) {
      tagsB.push('#윈터화이트');
      parts.push(`<b>윈터 화이트 / 라이트 뉴트럴 톤온톤 (${pt('structure', Math.round(PTS.lightNeutral * keep), '라이트 뉴트럴 톤온톤', 'B')})</b> 크림·오프화이트·베이지·카멜·라이트 그레이(명도 60 이상)로만 엮은 타임리스 콰이어트 럭셔리 배색입니다.`);
    }

    // ⑤ 2026 F/W 키 컬러 팔레트 (+2 / +1)
    const keyFamily = i => (i.tone === 'mono' && i.lightness < 20 ? '블랙'
      : i.tone === 'earth' && i.lightness < 35 && i.hue < 90 ? '딥 초콜릿 브라운'
      : i.tone === 'mono' && i.lightness >= 20 && i.lightness <= 46 ? '차콜'
      : isOlive(i) ? '올리브'
      : i.tone === 'burgundy' ? '버건디'
      : isCool(i) && i.hue < 255 && i.lightness <= 46 && !isDenim(i) ? '페트롤·틸'
      : i.tone === 'navy' ? '네이비' : null);
    const keys = [...new Set(major.map(keyFamily).filter(Boolean))];
    const allKey = major.every(i => keys.includes(keyFamily(i)));
    if (keys.length >= 2 && hueHarmony) {
      // 시즌 트렌드는 색채 조화가 아니므로 점수 없이 태그·안내로만 보여 줌
      tagsB.push('#2026키컬러');
      parts.push(`<b>2026 F/W 키 컬러 (점수 미반영)</b> ${keys.join(' × ')}${allKey ? '로만 구성' : ' 포함'}. 시즌 감각 참고용입니다.`);
    }

    // ⑥ 딥 톤 결을 깨는 고채도 밝은 칼라 체크 (-3, 클래식 삭스블루 셔츠 계열은 예외)
    if (mode === 'layered' && Math.round(-PTS.loudCollar * deepWeight) >= 1 && shirt.lightness >= 70 && shirt.chroma >= 20 && !(shirt.tone === 'blue' && shirt.chroma <= 26)) {
      tagsB.push('#칼라결이탈');
      parts.push(`<b>딥 톤 결을 깨는 고채도 칼라 (${pt('structure', -Math.round(-PTS.loudCollar * deepWeight), '딥 톤 결을 깨는 고채도 칼라', 'B')})</b> 큰 면은 모두 깊은 저대비 딥 톤인데, 목 위로 튀어나온 ${hN}(명도 ${shirt.lightness}, 채도 ${shirt.chroma})의 강한 유채색이 차분한 결을 흔듭니다(화이트·그레이·클래식 삭스블루 칼라는 자연스럽게 어울립니다).`);
    }

    // ⑦ 경계 감쇠 (명도 폭 36~45 구간 선형 감쇠)
    const gainB = led.structure.filter(i => i.track === 'B' && i.n > 0).reduce((s, i) => s + i.n, 0);
    const cut = Math.round(gainB * (1 - toneFade));
    if (cut > 0) {
      parts.push(`<b>톤 트랙 경계 감쇠 (${pt('structure', -cut, '톤 트랙 경계 감쇠', 'B')})</b> 큰 면끼리 명도 폭이 ${spread}로 저대비(${TONE_FULL} 이하)와 대비(${TONE_OFF} 이상)의 경계에 있어 톤 트랙 가점 ${gainB}점 중 ${Math.round(toneFade * 100)}%만 인정합니다.`);
    }
    lessonB = parts.join('<br>');
  }

  return { on: toneTrackOn, spread, lesson: lessonB, tags: tagsB };
}

// ============================================================================
// ② 인접 경계 & 레이어 색 분리 (25점 | 기본 14, 4~25, 평균 품질 최대 +11)
//   반환: { lesson, edges }
// ============================================================================
function scoreEdges(ctx, colorTrack) {
  const { outer, sweat, shirt, bottom, shoes, mode, mainTop, oN, bN, sN, tN, fN, pt, tags } = ctx;
  const R = SCORE_RULES;
  const tonalMode = colorTrack === 'B';
  const edges = [];
  const addEdge = (x, y, type, label, w) => edges.push({ x, y, type, label, w, ...edgeEval(x, y, type, tonalMode) });
  if (!outer.none) addEdge(outer, mainTop, 'big', `${oN} ↔ ${tN}`, 1);
  addEdge(mainTop, bottom, 'big', `${tN} ↔ ${bN}${outer.none ? '' : ' (정면)'}`, 1);
  if (mode === 'layered') {
    addEdge(sweat, shirt, 'collar', `${sN} ↔ ${shirt.name} 칼라`, WEIGHTS.edgeCollar);
    if (!outer.none) addEdge(outer, shirt, 'collarOuter', `${oN} ↔ ${shirt.name} 칼라`, WEIGHTS.edgeCollarOuter);
  }
  // 앞을 연 아우터의 밑단은 하의와 맞닿음 (블루종·다운은 허리, 재킷은 엉덩이 높이) — 작은 면이라 비중 0.4
  if (!outer.none) addEdge(outer, bottom, 'hem', `${oN} 밑단 ↔ ${bN}`, WEIGHTS.edgeHem);
  if (!shoes.none) addEdge(bottom, shoes, 'shoe', `${bN} ↔ ${fN}`, WEIGHTS.edgeShoe);

  const collarMain = edges.find(e => e.type === 'collar');
  edges.filter(e => e.type === 'collarOuter' && e.pen < 0 && collarMain && collarMain.q >= 2).forEach(e => {
    e.pen = 0;
    e.note += ' (칼라는 스웨트 쪽에서 또렷이 읽혀 감점 없음)';
  });

  const avgQ = list => {
    const ws = list.reduce((s, e) => s + e.w, 0);
    return ws ? list.reduce((s, e) => s + e.w * Math.max(0, e.q), 0) / (3 * ws) : 0;
  };
  // 칼라는 '묻힌 정도(0~1)'만큼만 평균을 끌어내림: 전혀 안 묻힌 은은한 칼라는 다른 경계 평균 아래로 내리지 못하고,
  // 완전히 묻힌 칼라는 제 품질 그대로 반영 (회색 니트 아래 화이트 칼라를 받쳤다고 깎이지 않게, 감점 경계에서 점수가 튀지 않게)
  const isCollar = e => e.type === 'collar' || e.type === 'collarOuter';
  const othersQ = 3 * avgQ(edges.filter(e => !isCollar(e)));
  const effQ = e => (isCollar(e) ? e.q * (e.burial || 0) + Math.max(e.q, othersQ) * (1 - (e.burial || 0)) : e.q);
  const quality = avgQ(edges.map(e => ({ ...e, q: effQ(e) })));
  const edgeBonus = Math.round(R.edgeBonus * quality);
  const GRADE_KO = q => ['약함', '은은', '또렷', '선명'][Math.max(0, Math.min(3, Math.round(q)))];
  const edgeRows = edges.map(e => `· ${e.label} <b>ΔE00 ${e.d}</b> — ${e.pen < 0 ? `<span class="text-rose-700">${e.note}</span>` : `${GRADE_KO(e.q)} (${e.note})`}`);

  let edgeLesson = `<b>[경계 분리 품질 (${pt('edge', edgeBonus, `경계 ${edges.length}곳 평균 품질 ${Math.round(quality * 100)}%`)})]</b> 맞닿는 색 경계 ${edges.length}곳의 품질(0~3)을 면적 가중 평균해 최대 +${R.edgeBonus}점을 줍니다. ${tonalMode ? '톤 트랙에서는 ΔE00 20 이상(어두운 이질 계열은 12 이상)의 정제된 분리를 만점으로 봅니다.' : '평균이라 경계 수가 많다고 유리하지 않습니다.'}<br>${edgeRows.join('<br>')}`;

  edges.filter(e => e.pen < 0).forEach(e => {
    const tag = { near: '#근접색주의', offHue: '#어긋난유사색', dead: '#칼라묻힘', darkCollar: '#칼라묻힘', clash: '#색상충돌', hidden: '#칼라묻힘' }[e.kind];
    if (tag && !tags.includes(tag)) tags.push(tag);
    const kindLabel = ({ near: '근접색', offHue: '어긋난 유사색', dead: '칼라 소멸', darkCollar: '어두운 칼라 묻힘', clash: '색상 충돌', hidden: '칼라 묻힘' })[e.kind] || '경계 문제';
    edgeLesson += `<br><br>⚠️ <b>${e.label} (${pt('edge', e.pen, `${e.label.replace(/ \(정면\)/, '')} ${kindLabel}`)}):</b> ${e.note}. `
      + ({
        near: '같은 계열에서 ΔE00 6~8은 정확히 맞춘 같은 색(6 미만)도, 확실히 다른 색(8 이상)도 아닌 가장 어색한 거리입니다.',
        offHue: `명도 차 ${e.dl}로 밝기는 같은데 색상만 ${hueGap(e.x, e.y)}° 어긋나 톤 단계로도 같은 색으로도 읽히지 않습니다. 한쪽을 명도 10 이상 밝게·어둡게 가르세요.`,
        dead: '칼라의 존재 이유는 경계를 만드는 것인데, 명도와 색이 모두 뭉개져 경계가 완전히 사라집니다.',
        darkCollar: '어두운 면 위의 어두운 칼라는 색차 12 미만이면 거의 보이지 않습니다.',
        clash: '색차는 크지만 유사색·같은 색온도·뉴트럴 받침 어느 쪽도 아니라 서로 밀어냅니다.',
        hidden: '받쳐 입은 칼라가 바깥 색과 같아 경계가 생기지 않습니다.'
      }[e.kind] || '');
  });

  return { lesson: edgeLesson, edges };
}

// ============================================================================
// ③ 전체 팔레트 밸런스 & 완성도 (25점 | 기본 20, 4~25)
//   3색 법칙 · 밝은 뉴트럴 언더톤 · 원톤/컬러 컬럼/프레임 · 신발 하단 앵커
//   반환: { lesson: 설명 HTML, shoeLesson: 신발 판정 문구(신발을 넘겼을 때만) }
// ============================================================================
function scorePalette(ctx, { frameWeight, isFullFrame, spread }) {
  const { outer, sweat, shirt, bottom, shoes, mode, mainTop, oN, bN, tN, fN, nameOf, clothes, visible, major, pt, tags } = ctx;
  let paletteLesson = '';

  // 3색 법칙 (네이비·블루 통합, 채도 8 미만·아주 밝은 파스텔은 뉴트럴, 소면적 뮤트 포인트 예외)
  const isAccentColor = i => i.tone === 'accent' || (i.chroma >= 28 && i.lightness < 70 && !isDenim(i) && i.tone !== 'burgundy');
  const accents = visible.filter(isAccentColor);
  const accentSpread = accents.length >= 2
    ? Math.max(...accents.map(x => Math.min(...accents.filter(y => y !== x).map(y => hueGap(x, y)))))
    : 0;
  const accentPen = accents.length >= 2 && accentSpread > 60 ? PTS.accentMany : 0;

  const families = groupFamilies(visible);
  const majorFamilies = groupFamilies(major);
  const isSmallPiece = i => i === shoes || (mode === 'layered' && i === shirt);
  const thirdIsMutedAccent = families.length === 3
    && majorFamilies.length <= 2
    && families.some(f => f.every(i => isSmallPiece(i) && i.chroma <= 26));

  const familyPen = families.length >= 4 ? PTS.family4 : (families.length === 3 && !thirdIsMutedAccent) ? PTS.family3 : 0;
  // 큰 면적 고채도: 채도 30에서 시작해 50에서 최대 -3 (45에서 딱 끊기면 채도 44는 감점 0이었음)
  const loudW = i => (isDenim(i) ? 0 : clamp01((i.chroma - THRESH.calmChroma) / (THRESH.loudChroma - THRESH.calmChroma)));
  const loudMajor = major.filter(i => loudW(i) > 0);
  const loudPen = -Math.round(-PTS.loud * Math.max(0, ...major.map(loudW)));
  const famText = families.map(f => f.map(nameOf).join('·')).join(' / ');
  const countPen = Math.min(accentPen, familyPen, loudPen);

  if (countPen < 0) {
    tags.push('#색수과다');
    const also = [accentPen, familyPen, loudPen].filter(n => n < 0).length > 1
      ? ' 같은 이유의 다른 감점(포인트 과다·계열 과다·큰 면적 고채도)과 겹쳐 가장 큰 하나만 적용합니다.'
      : '';
    if (countPen === familyPen) {
      paletteLesson += `⚠️ <b>3색 법칙 초과 (${pt('palette', familyPen, `유채색 ${families.length}계열`)}):</b> 무채색·저채도(채도 8 미만)를 뺀 색이 ${families.length}개 계열(${famText})로 나뉩니다. 큰 색 면의 유채색은 두 계열 이내(네이비·블루는 한 계열)가 가장 정돈됩니다.${also}<br><br>`;
    } else if (countPen === accentPen) {
      paletteLesson += `⚠️ <b>포인트 컬러 과다 (${pt('palette', accentPen, '포인트 컬러 과다')}):</b> 채도 높은 색(${accents.map(nameOf).join(', ')})이 서로 다른 계열로 섞여 시선이 흩어집니다.${also}<br><br>`;
    } else {
      paletteLesson += `⚠️ <b>큰 면적 고채도 (${pt('palette', loudPen, '큰 면적 고채도')}):</b> ${loudMajor.map(i => `${nameOf(i)}(채도 ${i.chroma})`).join(', ')}처럼 넓은 면의 채도가 높으면(30부터 서서히, 50 이상 최대) 전체 팔레트를 끌고 갑니다.${also}<br><br>`;
    }
  } else {
    paletteLesson += `✅ <b>색 수 정돈 (±0점):</b> 유채색 ${families.length}계열${families.length ? `(${famText})` : ''}${thirdIsMutedAccent ? ' — 큰 색 면은 2계열 이내이고 3번째 계열은 소면적 뮤트 포인트(60:30:10)라 안정적입니다.' : ' — 네이비·블루를 한 계열로 묶고 저채도(채도 8 미만)를 뉴트럴로 본 3색 법칙 안에 안정적으로 들어옵니다.'}<br><br>`;
  }

  // 밝은 뉴트럴 언더톤 충돌 (ΔE00 6~10 구간만)
  const touch = [];
  if (!outer.none) touch.push([outer, mainTop, true]);
  touch.push([mainTop, bottom, true]);
  if (mode === 'layered') {
    touch.push([sweat, shirt, false]);
    if (!outer.none) touch.push([outer, shirt, false]);
  }
  const underClash = touch.map(([x, y, big]) => ({ x, y, big, s: underToneStrength(x, y), d: deltaE(x, y) })).filter(r => r.s > 0);
  const underSize = r => -(r.big ? PTS.undertone : PTS.undertoneCollar);
  const underPen = underClash.length ? -Math.max(...underClash.map(r => Math.round(underSize(r) * r.s))) : 0;
  if (underPen < 0) {
    const cl = underClash.reduce((m, r) => (underSize(r) * r.s > underSize(m) * m.s ? r : m));
    const [cool, warm] = labOf(cl.x).b <= 0.5 ? [cl.x, cl.y] : [cl.y, cl.x];
    tags.push('#언더톤주의');
    paletteLesson += `⚠️ <b>밝은 뉴트럴 언더톤 충돌 (${pt('palette', underPen, '밝은 뉴트럴 언더톤 충돌')}):</b> ${nameOf(cool)}(차가운 쪽, b* ${labOf(cool).b.toFixed(1)})${P.wa(nameOf(cool))} ${nameOf(warm)}(따뜻한 쪽, b* ${labOf(warm).b.toFixed(1)})${P.ga(nameOf(warm))} 비슷한 밝기(차이 ${Math.abs(cool.lightness - warm.lightness)})에서 ΔE00 ${cl.d}만큼 어긋나, 같은 색을 맞추다 만 것처럼 보입니다. ${UNDER_FULL}을 넘으면 감점이 서서히 줄고 ${UNDER_MAX} 이상이면 서로 다른 두 뉴트럴로 읽혀 문제가 없습니다.<br><br>`;
  }

  // 의도된 원톤 · 컬러 컬럼 · 클래식 프레임 배색
  const innerSame = sameColor(mainTop, bottom);
  // 비슷한 뉴트럴 컬럼(블랙 스웨트 + 차콜 치노 등): 같은 계열 뉴트럴이 명도 18 이내로 이어지면 색차에 비례해 일부 인정
  const nearColumnW = nearColumnWeight(outer, mainTop, bottom);
  const framePts = Math.round(2 * frameWeight);
  if (innerSame) {
    const fullMono = outer.none || sameColor(outer, bottom);
    if (fullMono && tonalNeutral(bottom)) {
      tags.push('#의도된원톤');
      paletteLesson += `🟫 <b>의도된 원톤 (±0점, ①에서 반영):</b> ${J.wa(tN)} ${J.ga(bN)} ΔE00 ${deltaE(mainTop, bottom)}로 정확히 같은 뉴트럴입니다. 어정쩡하게 비슷한 것이 아니라 정확히 맞춘 한 톤이라 의도된 배색으로 읽힙니다.<br><br>`;
    } else if (!fullMono && Math.abs(outer.lightness - bottom.lightness) >= 25) {
      tags.push('#컬러컬럼');
      paletteLesson += `🏛️ <b>컬러 컬럼 (±0점, ①에서 반영):</b> ${J.wa(tN)} ${J.ga(bN)} 같은 색으로 목부터 발목까지 한 줄로 이어지고, 앞을 연 ${J.ga(oN)} 양옆을 명도 차 ${Math.abs(outer.lightness - bottom.lightness)}의 대비색으로 감쌉니다.<br><br>`;
    } else {
      paletteLesson += `🟫 <b>같은 색 상·하 (±0점):</b> ${J.wa(tN)} ${J.ga(bN)} 같은 색입니다. ${tonalNeutral(bottom) ? '' : '채도가 있는 색을 위아래로 맞추면 개성은 강하지만 호불호가 큽니다.'}<br><br>`;
    }
  } else if (nearColumnW >= 0.34) {
    tags.push('#컬러컬럼');
    paletteLesson += `🏛️ <b>뉴트럴 컬럼 (±0점, ①에서 반영):</b> ${J.wa(tN)} ${J.ga(bN)} 같은 계열의 비슷한 뉴트럴(ΔE00 ${deltaE(mainTop, bottom)})로 목부터 발목까지 이어지고, 앞을 연 ${J.ga(oN)} 양옆을 감쌉니다. 정확히 같은 색은 아니라 일부만 반영합니다.<br><br>`;
  } else if (framePts > 0) {
    if (!tags.includes('#프레임배색')) tags.push('#프레임배색');
    paletteLesson += `🖼️ <b>${isFullFrame ? '프레임 배색' : '세미 프레임 배색'} (±0점, ①에서 반영):</b> ${J.wa(oN)} ${J.ga(bN)} 어두운 바깥 틀을 잡고 가운데 ${J.ga(tN)} 중심을 열어 주는 테일러드 프레임 구조입니다.<br><br>`;
  } else if (!outer.none && normTone(outer.tone) === normTone(bottom.tone) && Math.abs(outer.lightness - bottom.lightness) <= 12 && Math.abs(mainTop.lightness - bottom.lightness) >= 25) {
    if (!tags.includes('#프레임배색')) tags.push('#프레임배색');
    paletteLesson += `🖼️ <b>프레임 배색 (±0점):</b> ${J.wa(oN)} ${J.ga(bN)} 같은 계열로 바깥 틀을 만들고 가운데 ${J.ga(tN)} 포인트가 됩니다.<br><br>`;
  }

  // 같은 유채색 아우터·하의 (예: 블루 패딩 × 데님 '청청') — 뉴트럴 셋업(네이비·차콜·베이지)은 예외
  if (!outer.none && sameColor(outer, bottom) && !tonalNeutral(outer)) {
    tags.push('#청청주의');
    paletteLesson += `⚠️ <b>아우터·하의가 같은 유채색 (${pt('palette', PTS.chromaMatch, '아우터·하의 같은 유채색')}):</b> ${J.wa(oN)} ${J.ga(bN)} ΔE00 ${deltaE(outer, bottom)}로 거의 같은 색입니다. 소재가 다른 두 옷(나일론 패딩 × 데님 등)이 같은 유채색이면 의도된 셋업이 아니라 맞추다 만 한 벌처럼 읽힙니다. 네이비·차콜·베이지 같은 뉴트럴 셋업은 예외입니다.<br><br>`;
  }

  // 신발 색(하단 앵커) — 점수에는 넣지 않고, 신발 색 단서(recommend.js의 shoeHints)를 만들 때만 신발을 넘겨 판정합니다.
  let shoeLesson = '';
  if (!shoes.none) {
    const allDarkClothes = clothes.every(i => i.lightness < 40);
    const oneToneLook = major.length >= 2 && spread <= 12;
    const lightShoe = shoes.lightness >= 85 && shoes.chroma < 10;
    const tops = [outer, mainTop, ...(mode === 'layered' ? [shirt] : [])].filter(i => !i.none);
    const sandwichTop = tops.find(t => deltaE(t, shoes) < 15 && Math.abs(t.lightness - shoes.lightness) <= 12);
    const dBS = deltaE(bottom, shoes);

    if (lightShoe && (allDarkClothes || oneToneLook)) {
      tags.push('#화이트슈즈브레이크');
      shoeLesson = `👟 <b>밝은 신발이 무게를 끊음 (${pt('palette', 2, '밝은 신발 브레이크')}):</b> ${allDarkClothes ? '옷이 모두 명도 40 미만의 다크 톤' : `큰 면의 명도 폭이 ${spread}뿐인 원톤`}인데 명도 ${shoes.lightness}의 ${J.ga(fN)} 맨 아래에서 한 번 끊어 줘, 전신이 한 덩어리로 가라앉지 않습니다.`;
    } else if (sandwichTop && dBS >= 15) {
      tags.push('#샌드위치배색');
      shoeLesson = `👟 <b>샌드위치 배색 (${pt('palette', 2, '샌드위치 배색')}):</b> ${J.ga(fN)} ${nameOf(sandwichTop)}${P.wa(nameOf(sandwichTop))} 같은 톤(ΔE00 ${deltaE(sandwichTop, shoes)})으로 위아래에서 ${J.eul(bN)} 감쌉니다. 위·아래 색이 호응해 전체가 한 팔레트로 묶입니다.`;
    } else if (sameFamily(bottom, shoes) && shoes.lightness < bottom.lightness - 8) {
      const anchorPts = ['mono', 'earth'].includes(bottom.tone) ? 2 : 1;
      shoeLesson = `👟 <b>하의와 톤 앵커 연결 (${pt('palette', anchorPts, '하단 톤 앵커 연결')}):</b> ${J.ga(fN)} ${bN}${P.wa(bN)} 같은 계열의 한 단계 더 짙은 색이라 다리선이 자연스럽게 아래로 고정되며 무게 중심이 안정됩니다.`;
    } else if (shoes.tone === 'earth' && shoes.lightness <= 30 && shoes.hue < 90 && (isDenim(bottom) || bottom.tone === 'navy')) {
      tags.push('#브라운앵커');
      shoeLesson = `👟 <b>데님·네이비 × 다크 브라운 앵커 (${pt('palette', 2, '데님·네이비 × 브라운 앵커')}):</b> 차가운 푸른 계열 하의(${bN}) 아래를 깊은 ${J.ga(fN)} 따뜻한 색온도로 눌러 주어 클래식한 하단 앵커를 만듭니다.`;
    } else if (dBS < 6) {
      shoeLesson = `👟 <b>하의와 같은 색 연결 (${pt('palette', 1, '신발 같은 색 연결')}):</b> ${J.ga(fN)} ${bN}${P.wa(bN)} 같은 색이라 다리선이 끊기지 않고 길게 이어집니다.`;
    } else if (clothes.every(i => i.lightness >= 55) && shoes.lightness < 25) {
      shoeLesson = `👟 <b>신발만 동떨어지게 어두움 (${pt('palette', -2, '밝은 옷 + 어두운 신발')}):</b> 옷이 모두 명도 55 이상으로 가벼운데 ${fN}(명도 ${shoes.lightness})만 어둡고, 위에서 그 어두운 색을 받아 주는 옷이 없어 시선이 발끝으로 떨어집니다. 브라운 구두나 밝은 스니커가 자연스럽습니다.`;
    } else {
      shoeLesson = `👟 <b>신발 색 (±0점):</b> ${fN}(명도 ${shoes.lightness})${P.eun(fN)} 충돌 없이 받쳐 주지만, 원톤 브레이크·샌드위치·톤 앵커 같은 추가 효과는 없습니다.`;
    }
  }

  return { lesson: paletteLesson.replace(/(<br>)+$/, ''), shoeLesson };
}

// ============================================================================
// 핵심 채점 엔진: 100점 전체가 순수 색채 조화 (아우터·스웨트·셔츠·하의 4가지)
//   신발은 점수에 넣지 않습니다. shoes 인자는 신발 색 단서(recommend.js의 shoeHints)가
//   '이 신발을 신으면 어떻게 달라지는지' 비교할 때만 넘깁니다.
// ============================================================================
function scoreLook(outer, sweat, shirt, bottom, shoes) {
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
    edges: edges.map(e => ({ label: e.label, type: e.type, d: e.d, q: e.q, pen: e.pen, kind: e.kind, note: e.note, withOuter: !outer.none && (e.x === outer || e.y === outer) }))
  };
}

// ============================================================================
// 겉옷 보정: 조화로운 겉옷은 점수를 깎지 않음
//   앞을 연 겉옷을 더하면 큰 면·경계가 늘어 평균이 내려가거나 톤 트랙이 꺼질 수 있음.
//   겉옷이 하의·이너와 색상 충돌이 없고, 겉옷 때문에 생긴 경계 감점·팔레트 악화(색 수·고채도·언더톤)도 없으면
//   '겉옷 없이 이너 + 하의만 입었을 때' 점수보다 낮아지지 않게 함. (청청처럼 문제가 있는 겉옷은 그대로 깎음)
// ============================================================================
export function evaluateOutfit(outer, sweat, shirt, bottom, shoes) {
  const r = scoreLook(outer, sweat, shirt, bottom, shoes);
  if (outer.none) return r;
  const mode = getWearingMode(sweat, shirt);
  const mainTop = mode === 'shirt_only' ? shirt : sweat;
  const base = scoreLook(NONE_OUTER, sweat, shirt, bottom, shoes);
  const harmonious = (outer.chroma < THRESH.calmChroma || isDenim(outer))   // 차분한 겉옷만 (고채도 겉옷은 보정하지 않음)
    && !(sameColor(outer, bottom) && !tonalNeutral(outer))
    && hueRelation(outer, bottom) !== 'clash' && hueRelation(outer, mainTop) !== 'clash'
    && r.edges.filter(e => e.withOuter).every(e => e.pen >= 0)
    && r.paletteScore >= base.paletteScore;
  const lift = harmonious ? base.total - r.total : 0;
  if (lift <= 0) return r;

  // 올려 줄 점수는 구조 → 경계 → 팔레트 순으로 각 상한 안에서 채움
  const L = SCORE_RULES.limits;
  let left = lift;
  const add = (key, scoreKey) => {
    const room = L[key][1] - r[scoreKey];
    const k = Math.min(room, left);
    if (k <= 0) return;
    left -= k;
    r[scoreKey] += k;
    r.ledger[key].items.push({ n: k, label: '겉옷 보정 (겉옷 없이 입을 때 점수 유지)', track: r.colorTrack });
    r.ledger[key].raw += k;
    r.ledger[key].score += k;
  };
  add('structure', 'structureScore');
  add('edge', 'edgeScore');
  add('palette', 'paletteScore');
  r.total = r.structureScore + r.edgeScore + r.paletteScore;
  r.structureLesson += `<br><br>🧥 <b>겉옷 보정 (+${lift - left}점):</b> 겉옷이 하의·이너와 부딪히지 않고 겉옷 때문에 생긴 감점도 없어, 겉옷 없이 이너 + 하의만 입었을 때 점수(${base.total}점)보다 낮아지지 않게 합니다. 잘 어울리는 겉옷을 걸쳤다고 평균 때문에 점수가 내려가지 않게 하는 장치입니다.`;
  let grade = 'C';
  let mood = SCORE_RULES.gradeC;
  for (const [min, g, , m] of SCORE_RULES.grade) {
    if (r.total >= min) { grade = g; mood = m; break; }
  }
  r.grade = grade;
  r.mood = mood;
  return r;
}
