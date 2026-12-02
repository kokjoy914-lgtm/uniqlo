import {
  isCool,
  isMidBlue,
  hueGap,
  deltaE,
  sameColor,
  sameFamily,
  tonalNeutral,
  hueRelation,
  underToneClash
} from '../color.js';
import {
  CONTRAST_FULL,
  CONTRAST_MAX,
  COMPLEMENT_FLOOR,
  NEUTRAL_TEMP_FLOOR,
  TONAL_FROM,
  TONAL_FULL,
  MIDBLUE_GAP,
  MIDBLUE_FLOOR
} from './rules.js';

// ============================================================================
// 두 색 면 판정 (순수 함수): 상·하의 명도 대비 / 맞닿은 경계 품질
// ============================================================================

export function pairContrast(top, btm) {
  const d = Math.abs(top.lightness - btm.lightness);
  if (top.tone === btm.tone && d <= 8 && deltaE(top, btm) < 6) return { kind: 'clash', pts: 0, d };
  const ramp = Math.max(0, Math.min(CONTRAST_MAX, Math.round((d - 8) * CONTRAST_MAX / (CONTRAST_FULL - 8))));
  if (d >= 40) return { kind: 'strong', pts: ramp, d };
  // 톤온톤: 명도 차 12~17은 서서히(0→6), 18부터 최소 6점 (둘 다 아주 밝은 색끼리는 아래 'soft'로)
  const paleBoth = top.lightness >= 70 && btm.lightness >= 70;
  if (sameFamily(top, btm) && (d >= TONAL_FULL || (d >= TONAL_FROM && !paleBoth))) {
    const tonalPts = Math.round(6 * Math.min(1, (d - TONAL_FROM) / (TONAL_FULL - TONAL_FROM)));
    return { kind: 'tonal', pts: Math.max(ramp, tonalPts), d };
  }
  const greenPair = (c, e) => c.hue < 255 && e.hue > 100;
  if ((isCool(top) && btm.tone === 'earth' && !greenPair(top, btm)) || (top.tone === 'earth' && isCool(btm) && !greenPair(btm, top))) {
    const deep = Math.max(top.lightness, btm.lightness) < 30 && d < 15;
    // 중명도 블루 × 어스가 명도까지 비슷하면(예: 블루 40 × 올리브 37) 온도 차만으로는 밋밋하게 붙음
    const weak = !deep && isMidBlue(isCool(top) ? top : btm) && d < MIDBLUE_GAP;
    return { kind: 'complement', pts: Math.max(ramp, deep ? 4 : weak ? MIDBLUE_FLOOR : COMPLEMENT_FLOOR), d, deep, weak };
  }
  // 블랙·차콜(무채색 다크) × 베이지·카멜(밝은 어스): 명도에 색온도 차이까지 더해져 실제보다 또렷하게 갈림
  const darkMono = i => i.tone === 'mono' && i.lightness <= 35;
  const lightEarth = i => i.tone === 'earth' && i.lightness >= 55;
  if ((darkMono(top) && lightEarth(btm)) || (lightEarth(top) && darkMono(btm))) {
    return { kind: 'neutralTemp', pts: Math.max(ramp, NEUTRAL_TEMP_FLOOR), d };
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
  const r = (q, pen, kind, note) => ({ q, pen, kind, note, d, dl, rel });

  if (sameColor(x, y) || d < 6) {
    if (collar) {
      return darkBoth || Math.max(x.lightness, y.lightness) <= 40
        ? r(0, -3, 'dead', '칼라가 같은 어두운 색에 완전히 묻힘')
        : paleBoth
          ? r(1, 0, 'softTone', '밝은 같은 톤 — 칼라가 은은하게만 읽힘')
          : r(0, -1, 'hidden', '칼라가 같은 색에 묻힘');
    }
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
  if (d < 8) {
    if (collar) {
      return Math.max(x.lightness, y.lightness) <= 40
        ? r(0, -3, 'dead', '명도와 색이 모두 뭉개져 칼라가 사라짐')
        : paleBoth
          ? (under ? r(0, 0, 'under', '밝은 뉴트럴 언더톤이 엇갈림(③에서 판정)') : r(1, 0, 'softTone', '밝은 톤끼리 은은한 칼라'))
          : r(0, -2, 'near', '칼라가 흐릿하게 묻힘');
    }
    if (fam) return r(0, type === 'shoe' ? -2 : -4, 'near', '같은 계열인데 ΔE00 6~8 — 맞추다 만 색');
    if (under) return r(0, 0, 'under', '밝은 뉴트럴 언더톤이 엇갈림(③에서 판정)');
    return r(1, 0, darkBoth ? 'darkDuo' : 'soft', darkBoth ? '계열이 다른 다크 톤끼리의 은은한 분리' : '은은한 분리');
  }
  if (!collar && fam && dl < 5 && hueGap(x, y) >= 15 && d < 12) {
    return r(0, type === 'shoe' ? -2 : -3, 'offHue', '같은 밝기에서 색상만 어긋난 유사색');
  }
  if (collar && Math.max(x.lightness, y.lightness) <= 32 && d < 12) {
    return r(0, -2, 'darkCollar', '어두운 칼라가 어두운 면에 묻힘');
  }
  if (rel === 'clash') {
    return r(0, collar ? -1 : -2, 'clash', `어울리지 않는 유채색끼리(색상 차 ${hueGap(x, y)}°) — 색차만 크고 궁합이 없음`);
  }
  if (under) return r(0, 0, 'under', '밝은 뉴트럴 언더톤이 엇갈림(③에서 판정)');

  if (collar) {
    let q = tonalMode ? (d >= 24 ? 3 : d >= 14 ? 2 : 1) : (d >= 15 ? 2 : 1);
    if (!tonalMode && d >= 30 && rel === 'neutral') q = 3;
    if (x.patterned || y.patterned) q = Math.min(3, q + 1);
    const why = rel === 'neutral' ? '뉴트럴 받침' : rel === 'analog' ? '유사색' : rel === 'temp' ? '같은 색온도' : '뮤트 보색';
    const lvl = tonalMode
      ? (d >= 24 ? '정제된' : d >= 14 ? '또렷한' : '은은한')
      : (d >= 30 ? '선명한' : d >= 15 ? '또렷한' : '은은한');
    return r(q, 0, 'collar', `${why} · ${lvl} 칼라${x.patterned || y.patterned ? ' (패턴이 경계를 강조)' : ''}`);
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
    const q = d >= 20 ? 3 : d >= 12 ? 2 : 1;
    return r(q, 0, 'clear', d >= 30 ? '선명한 분리' : d >= 20 ? '저대비 톤에 맞는 정제된 분리' : d >= 12 ? '또렷한 분리' : '은은한 분리');
  }

  const q = d >= 30 ? 3 : d >= 15 ? 2 : 1;
  return r(q, 0, 'clear', d >= 30 ? '선명한 분리' : d >= 15 ? '또렷한 분리' : '은은한 분리');
}
