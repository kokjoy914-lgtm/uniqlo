import { CATEGORIES, ITEM_CATEGORIES, NONE_ITEMS } from './wardrobe.js';

export const TONES = ['mono', 'navy', 'blue', 'earth', 'green', 'mauve', 'burgundy', 'accent'];

export const STYLE_KO = {
  blazer: '블레이저',
  coat: '코트',
  blouson: '블루종',
  vest: '베스트',
  jacket: '재킷',
  down: '다운 재킷'
};

export const TONE_KO = {
  mono: '무채색',
  navy: '네이비',
  blue: '블루',
  earth: '어스(베이지·브라운·카키)',
  green: '그린(세이지·민트)',
  mauve: '모브(뮤트 퍼플)',
  burgundy: '버건디(딥 와인)',
  accent: '유채색'
};

const COLOR_KO = [
  ['OFF WHITE', '오프화이트'], ['LIGHT GREEN', '라이트그린'], ['DARK GRAY', '차콜'],
  ['DARK BROWN', '다크브라운'], ['MID BLUE', '미드블루'], ['BEIGE', '베이지'],
  ['BLACK', '블랙'], ['NAVY', '네이비'], ['GRAY', '그레이'], ['WHITE', '화이트'],
  ['BROWN', '브라운'], ['OLIVE', '올리브'], ['KHAKI', '카키'], ['CAMEL', '카멜'],
  ['GREEN', '그린'], ['BLUE', '블루'], ['BURGUNDY', '버건디'], ['WINE', '와인'],
  ['RED', '레드'], ['PINK', '핑크'], ['PURPLE', '퍼플'], ['YELLOW', '옐로']
];

// ---------- 색 분석: hex → CIELAB 지각 명도(L*) / 채도(C) / 색상각(h) ----------
export function analyzeColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const lin = i => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = lin(0), g = lin(2), b = lin(4);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const L = 116 * f(Y) - 16;
  const a = 500 * (f(X) - f(Y));
  const bb = 200 * (f(Y) - f(Z));
  return {
    hex: '#' + m[1].toLowerCase(),
    L,
    a,
    b: bb,
    C: Math.hypot(a, bb),
    h: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360
  };
}

// 톤 자동 판정: mono / navy / blue / earth / green / mauve / burgundy / accent
export function deriveTone(c) {
  if (c.C < 6) return 'mono';
  if ((c.h >= 340 || c.h < 20) && c.L <= 35 && c.C < 38) return 'burgundy';
  if (c.h >= 225 && c.h <= 300) {
    if (c.C < 12) return 'mono';
    if (c.L <= 22) return 'navy';
    // 290~300°의 저채도 색은 블루보다 더스티 퍼플(모브)로 읽힘 (예: 슬레이트 퍼플 #75718f, 297°)
    if (c.h >= 290 && c.C < 25) return 'mauve';
    return 'blue';
  }
  if (c.h >= 200 && c.h < 225 && c.C < 35) {
    if (c.C < 8) return 'mono';
    return c.h < 212 ? 'green' : (c.L <= 22 ? 'navy' : 'blue');
  }
  if (c.h >= 20 && c.h < 105 && c.C < 35) return 'earth';
  if (c.h >= 105 && c.h < 140 && c.C < 35) return c.L <= 55 ? 'earth' : 'green';
  if (c.h >= 140 && c.h < 200 && c.C < 35) return 'green';
  if (c.h > 300 && c.h <= 340 && c.C < 25) return 'mauve';
  return c.C < 12 ? 'mono' : 'accent';
}

export function deriveTemp(c) {
  if (c.C < 6) return 'neutral';
  if (c.h > 140 && c.h <= 345) return 'cool';
  return 'warm';
}

export function colorNameKo(code, color, tone) {
  const up = String(code || '').toUpperCase();
  for (const [en, ko] of COLOR_KO) if (up.includes(en)) return ko;
  if (tone === 'navy') return '네이비';
  if (tone === 'mono') return color.L < 15 ? '블랙' : (color.L < 45 ? '차콜' : (color.L < 80 ? '그레이' : '화이트'));
  if (tone === 'earth') return color.L > 75 ? '베이지' : '브라운';
  if (tone === 'blue') return '블루';
  if (tone === 'green') return '그린';
  if (tone === 'mauve') return '모브';
  if (tone === 'burgundy') return '버건디';
  return '컬러';
}

export function inferOuterStyle(name) {
  if (/베스트|조끼|vest/i.test(name)) return 'vest';
  if (/다운|패딩|down|puffer/i.test(name)) return 'down';
  if (/블레이저|blazer/i.test(name)) return 'blazer';
  if (/코트|트렌치|coat|trench/i.test(name)) return 'coat';
  if (/블루종|봉버|bomber|blouson/i.test(name)) return 'blouson';
  return 'jacket';
}

// ---------- 원본 아이템 → 채점용 옷장 데이터 ----------
export function prepareNone(n) {
  return {
    ...n,
    short: n.short || n.name,
    hex: '#f8fafc',
    none: true,
    lightness: 95,
    chroma: 0,
    hue: 0,
    lab: { L: 98, a: 0, b: -1 },
    tone: 'none',
    temp: 'neutral',
    pattern: 'none',
    patterned: false,
    style: ''
  };
}

export const NONE_SHOES = prepareNone(NONE_ITEMS.find(n => n.category === 'shoes'));
export const NONE_OUTER = prepareNone(NONE_ITEMS.find(n => n.category === 'outer'));

export function buildWardrobe(rawList) {
  const warnings = [];
  const out = [];
  const seen = new Set();
  NONE_ITEMS.forEach(n => out.push(prepareNone(n)));

  rawList.forEach((raw, idx) => {
    const label = raw.id || `${idx + 1}번째 항목`;
    if (!raw.id) { warnings.push(`❌ ${label}: id가 비어 있어 제외했습니다.`); return; }
    if (/_none$/.test(raw.id)) return;
    if (seen.has(raw.id)) { warnings.push(`❌ ${label}: id가 중복되어 뒤의 항목을 제외했습니다.`); return; }
    if (!ITEM_CATEGORIES.includes(raw.category)) {
      warnings.push(`❌ ${label}: category는 ${ITEM_CATEGORIES.join('/')} 중 하나여야 합니다 (입력: "${raw.category || ''}").`);
      return;
    }
    const color = analyzeColor(raw.hex || '');
    if (!color) {
      warnings.push(`❌ ${label}: hex가 #RRGGBB 형식이 아니어서 제외했습니다 (입력: "${raw.hex || ''}").`);
      return;
    }
    seen.add(raw.id);

    const derivedTone = deriveTone(color);
    let tone = (raw.tone || '').toLowerCase();
    if (tone && !TONES.includes(tone)) {
      warnings.push(`⚠️ ${label}: tone "${raw.tone}"은 알 수 없는 값이라 자동 판정(${derivedTone})을 사용합니다.`);
      tone = '';
    }
    if (tone && tone !== derivedTone) {
      warnings.push(`ℹ️ ${label}: tone을 ${tone}로 지정했지만 색상값상 ${derivedTone}에 가깝습니다.`);
    }
    const lightness = Math.round(color.L);
    const pattern = (raw.pattern || 'solid').toLowerCase();
    const style = raw.category === 'outer'
      ? ((raw.style || '').toLowerCase() || inferOuterStyle(raw.name || ''))
      : '';
    const finalTone = tone || derivedTone;
    const shortName = (raw.short || '').trim() || (raw.category === 'outer'
      ? `${colorNameKo(raw.code, color, finalTone)} ${STYLE_KO[style] || '아우터'}`
      : (raw.name || raw.id));

    out.push({
      id: raw.id,
      category: raw.category,
      code: raw.code || raw.id,
      name: raw.name || raw.id,
      short: shortName,
      desc: raw.desc || '',
      spec: raw.spec || null,
      hex: color.hex,
      none: false,
      lightness,
      chroma: Math.round(color.C),
      hue: Math.round(color.h),
      lab: { L: color.L, a: color.a, b: color.b },
      tone: finalTone,
      temp: (raw.temp || '').toLowerCase() || deriveTemp(color),
      pattern,
      patterned: pattern !== 'solid' && pattern !== 'none',
      style
    });
  });

  CATEGORIES.forEach(c => {
    if (!out.some(i => i.category === c && !i.none)) {
      warnings.push(`❌ ${c} 카테고리에 옷이 하나도 없습니다.`);
    }
  });
  return { items: out, warnings };
}

export function getWearingMode(sweat, shirt) {
  if (!sweat.none && !shirt.none) return 'layered';
  if (!sweat.none && shirt.none) return 'sweat_only';
  return 'shirt_only';
}

// ---------- CIEDE2000 (ΔE00) 및 색 관계 판정 ----------
// 올리브: 명도 55까지 (어스 톤 판정과 같은 범위). 예전엔 46까지만이라, 같은 56 OLIVE도 명도 46→47에서 올리브가 아니게 됐음
export const isOlive = i => i.tone === 'earth' && i.hue >= 90 && i.hue <= 150 && i.lightness <= 55 && i.chroma >= 6;
export const isCool = i => i.tone === 'blue' || i.tone === 'navy';
// 중명도 블루(명도 26~55): 딥 네이비용 클래식 공식(블루×어스, 네이비×그레이)을 명도 차가 작을 때 온전히 받지 못함
export const isMidBlue = i => i.tone === 'blue' && i.lightness > 25 && i.lightness < 56;
// 데님: 이름·설명에 '데님·청바지·denim·jean(s)' 또는 '…진'으로 끝나는 말(블루진·스키니진·레귤러핏 진) — '진청 니트'·'진한'은 제외
export const isDenim = i => i.tone === 'blue' && /데님|청바지|denim|jeans?|진($|[\s)(])/i.test(`${i.name} ${i.desc} ${i.code}`);
export const hueGap = (x, y) => { const d = Math.abs(x.hue - y.hue); return Math.min(d, 360 - d); };
export const normTone = t => (t === 'navy' ? 'blue' : t);

export const labOf = i => i.lab || ({
  L: i.lightness,
  a: i.chroma * Math.cos(i.hue * Math.PI / 180),
  b: i.chroma * Math.sin(i.hue * Math.PI / 180)
});

export function ciede2000(p, q) {
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(p.a, p.b), C2 = Math.hypot(q.a, q.b), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1 = (1 + G) * p.a, a2 = (1 + G) * q.a;
  const C1p = Math.hypot(a1, p.b), C2p = Math.hypot(a2, q.b);
  const hp = (a, b) => {
    if (a === 0 && b === 0) return 0;
    const x = Math.atan2(b, a) * deg;
    return x < 0 ? x + 360 : x;
  };
  const h1 = hp(a1, p.b), h2 = hp(a2, q.b);
  const dL = q.L - p.L, dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2);
  const Lb = (p.L + q.L) / 2, Cbp = (C1p + C2p) / 2;
  let hb = h1 + h2;
  if (C1p * C2p !== 0) {
    hb = Math.abs(h1 - h2) > 180
      ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2
      : (h1 + h2) / 2;
  }
  const T = 1
    - 0.17 * Math.cos((hb - 30) * rad)
    + 0.24 * Math.cos(2 * hb * rad)
    + 0.32 * Math.cos((3 * hb + 6) * rad)
    - 0.20 * Math.cos((4 * hb - 63) * rad);
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2);
  const SC = 1 + 0.045 * Cbp;
  const SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(2 * dTh * rad) * RC;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

export const deltaE = (x, y) => Math.round(ciede2000(labOf(x), labOf(y)) * 10) / 10;

export const sameColor = (x, y) => x.tone === y.tone && Math.abs(x.lightness - y.lightness) <= 8 && deltaE(x, y) < 6;
export const sameFamily = (x, y) => normTone(x.tone) === normTone(y.tone)
  || (x.tone !== 'mono' && y.tone !== 'mono' && x.chroma >= 6 && y.chroma >= 6 && hueGap(x, y) <= 20);
export const tonalNeutral = i => ['mono', 'navy', 'earth'].includes(i.tone) && i.chroma < 28;
export const neutralish = i => i.tone === 'mono' || i.chroma < 10 || i.tone === 'navy' || i.tone === 'earth' || isDenim(i);

export function hueRelation(x, y) {
  if (neutralish(x) || neutralish(y)) return 'neutral';
  const g = hueGap(x, y);
  if (g <= 45) return 'analog';
  if (x.temp === y.temp && g <= 90) return 'temp';
  if (g >= 150 && x.chroma <= 25 && y.chroma <= 25) return 'complement';
  return 'clash';
}

// 밝은 뉴트럴 언더톤 충돌: 쿨(b* 0.5 이하) × 웜(b* 7.5 이상) ΔE00 6~10 구간
// ΔE00 6~10은 최대, 10~14에서 서서히 사라짐 (12에서 딱 끊기면 더 차가운 그레이가 오히려 감점을 피함)
export const UNDER_FULL = 10;
export const UNDER_MAX = 14;
export const paleNeutral = i => !i.none && i.lightness >= 82 && ['mono', 'earth'].includes(i.tone) && i.chroma < 18;
export const underToneStrength = (x, y) => {
  if (!paleNeutral(x) || !paleNeutral(y)) return 0;
  if (Math.abs(x.lightness - y.lightness) > 8) return 0;
  const d = deltaE(x, y), bx = labOf(x).b, by = labOf(y).b;
  if (!((bx <= 0.5 && by >= 7.5) || (by <= 0.5 && bx >= 7.5)) || d < 6) return 0;
  return d <= UNDER_FULL ? 1 : Math.max(0, (UNDER_MAX - d) / (UNDER_MAX - UNDER_FULL));
};
export const underToneClash = (x, y) => underToneStrength(x, y) > 0;

// ---------- 패턴 스와치 · 한국어 조사 도우미 ----------
export function stripeLine(item) {
  const n = parseInt(item.hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let hue = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    hue = mx === r ? ((g - b) / d + 6) % 6 : (mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
    hue *= 60;
  }
  const lineSat = s > 0.45 ? s : s * 0.5;
  return `hsl(${Math.round(hue)},${Math.round(lineSat * 100)}%,${Math.round(l * 100 * 0.65)}%)`;
}

export function swatchBackground(item) {
  if (item.none) return 'repeating-linear-gradient(45deg,#f8fafc,#f8fafc 5px,#e2e8f0 5px,#e2e8f0 10px)';
  if (!item.patterned) return item.hex;
  const line = stripeLine(item);
  return `repeating-linear-gradient(90deg,${item.hex},${item.hex} 4px,${line} 4px,${line} 6px)`;
}

export function josa(word, pair) {
  const w = String(word).replace(/[^가-힣0-9A-Za-z]+$/, '');
  const c = w.charCodeAt(w.length - 1);
  const [withFinal, noFinal] = pair.split('/');
  if (c >= 0xAC00 && c <= 0xD7A3) {
    const jong = (c - 0xAC00) % 28;
    if (pair === '으로/로' && jong === 8) return noFinal;
    return jong ? withFinal : noFinal;
  }
  return noFinal;
}

export const P = {
  ga: w => josa(w, '이/가'),
  eul: w => josa(w, '을/를'),
  eun: w => josa(w, '은/는'),
  wa: w => josa(w, '과/와'),
  ro: w => josa(w, '으로/로')
};

export const J = {
  ga: w => w + P.ga(w),
  eul: w => w + P.eul(w),
  eun: w => w + P.eun(w),
  wa: w => w + P.wa(w)
};

export const shoeName = s => (s.none
  ? '신발'
  : (/(신발|슈즈|스니커|부츠|로퍼|더비|구두)/.test(s.short || s.name)
    ? (s.short || s.name)
    : `${s.short || s.name} 신발`));
