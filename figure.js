import { stripeLine, shoeName } from './color.js';

// ============================================================================
// 배색 블록 일러스트 (정면 SVG)
// ============================================================================
export const DEFAULT_LEN = {
  blazer: 72,
  coat: 100,
  blouson: 63,
  vest: 65,
  jacket: 68,
  down: 66,
  sweat: 68,
  shirt: 74
};

export const SHIRT_TAIL = 4;

export function outfitSvg(outer, sweat, shirt, bottom, shoes, opts = {}) {
  const legend = opts.legend !== false;
  const HPS = 27.5;
  const WAIST = 70;
  const HEM_Y = 175;
  const style = outer.none ? 'none' : (outer.style || 'jacket');
  const shirtOn = !shirt.none;
  const sweatOn = !sweat.none;
  const outerOn = !outer.none;
  const SKIN = '#f6dcc8';
  const SKIN_EDGE = '#9c735e';
  const INK = '#2a2420';
  const r1 = v => Math.round(v * 10) / 10;

  const rgb = hex => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const scale = (hex, f) => toHex(rgb(hex).map(v => v * f));
  const lum = hex => {
    const [r, g, b] = rgb(hex);
    return 0.3 * r + 0.59 * g + 0.11 * b;
  };
  const lineOf = hex => (lum(hex) > 140 ? scale(hex, 0.62) : toHex(rgb(hex).map(v => v + (255 - v) * 0.32)));
  const edgeOf = hex => toHex(rgb(hex).map((v, i) => v * 0.38 + rgb(INK)[i] * 0.62));
  const detailOf = hex => (lum(hex) > 140 ? scale(hex, 0.86) : toHex(rgb(hex).map(v => v + (255 - v) * 0.12)));

  const defs = [];
  const fillOf = it => {
    if (!it.patterned) return it.hex;
    const id = `pt-${it.id}`;
    if (!defs.some(d => d.includes(`id="${id}"`))) {
      defs.push(`<pattern id="${id}" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="${it.hex}"/><rect width="0.8" height="2.4" fill="${stripeLine(it)}"/></pattern>`);
    }
    return `url(#${id})`;
  };
  const piece = (d, it, opts = {}) =>
    `<path d="${d}" fill="${opts.fill || fillOf(it)}" stroke="${edgeOf(it.hex)}" stroke-width="${opts.sw || 0.55}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const castShadow = (d, dx, dy) =>
    `<path d="${d}" transform="translate(${r1(dx)} ${r1(dy)})" fill="#1b1410" opacity=".13" pointer-events="none"/>`;
  const fold = (d, it, w = 0.4) =>
    `<path d="${d}" fill="none" stroke="${edgeOf(it.hex)}" stroke-width="${w}" stroke-linecap="round" opacity=".75"/>`;
  const seam = (d, it, w = 0.3, dash = '') =>
    `<path d="${d}" fill="none" stroke="${lineOf(it.hex)}" stroke-width="${w}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;

  const ARM = s => [[s * 20.8, 34], [s * 25.8, 60.5], [s * 28, 89], [s * 28.4, 98]];
  const unit = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  };
  const outward = (s, u) => [s * u[1], -s * u[0]];

  const sleevePath = (s, T, P, wE, wW, extra) => {
    const A = ARM(s);
    const uUp = unit(A[0], A[2]);
    const uFore = unit(A[1], A[3]);
    const oE = outward(s, uUp);
    const oW = outward(s, uFore);
    const end = [A[2][0] + uFore[0] * extra, A[2][1] + uFore[1] * extra];
    const Eo = [A[1][0] + oE[0] * wE, A[1][1] + oE[1] * wE];
    const Ei = [A[1][0] - oE[0] * wE, A[1][1] - oE[1] * wE];
    const Wo = [end[0] + oW[0] * wW, end[1] + oW[1] * wW];
    const Wi = [end[0] - oW[0] * wW, end[1] - oW[1] * wW];
    const c1 = [(T[0] + Eo[0]) / 2 + oE[0] * 0.9, (T[1] + Eo[1]) / 2 + oE[1] * 0.9];
    const c2 = [(P[0] + Ei[0]) / 2, (P[1] + Ei[1]) / 2];
    const f = p => `${r1(p[0])},${r1(p[1])}`;
    const inner = [P[0] - s * 3.2, (P[1] + T[1]) / 2];
    const d = `M ${f(T)} Q ${f(c1)} ${f(Eo)} L ${f(Wo)} L ${f(Wi)} L ${f(Ei)} Q ${f(c2)} ${f(P)} L ${f(inner)} Z`;
    const fp = (k, t) => f([Ei[0] + oE[0] * k, Ei[1] + oE[1] * k + t]);
    const folds = `M ${fp(0.6, -0.6)} Q ${fp(1.6, -1.4)} ${fp(2.8, -0.4)} M ${fp(0.6, 1.4)} Q ${fp(1.4, 0.8)} ${fp(2.2, 1.6)}`;
    return { d, end, endL: Wo, endR: Wi, dir: uFore, folds };
  };

  const cuffBand = (sl, len, it, fill) => {
    const [ux, uy] = sl.dir;
    const a = [sl.endL[0] - ux * len, sl.endL[1] - uy * len];
    const b = [sl.endR[0] - ux * len, sl.endR[1] - uy * len];
    return piece(
      `M ${r1(a[0])},${r1(a[1])} L ${r1(sl.endL[0])},${r1(sl.endL[1])} L ${r1(sl.endR[0])},${r1(sl.endR[1])} L ${r1(b[0])},${r1(b[1])} Z`,
      it,
      { fill, sw: 0.55 }
    );
  };

  // 실측(spec, cm)이 있으면 실루엣에 반영: 세로 1cm = 1, 가로(단면 너비)는 몸통 비율에 맞춰 0.72배
  const H_SCALE = 0.72;
  const spec = (outerOn && outer.spec) || {};
  const outerHalf = spec.chest
    ? r1(spec.chest / 2 * H_SCALE)
    : ({ blazer: 20, coat: 21, jacket: 21.5, blouson: 24.5, vest: 21, down: 23.4 }[style] || 0);
  const fit = w => (outerOn && style !== 'vest' ? Math.min(w, outerHalf - 1.2) : w);
  const len = (it, kind) => HPS + ((it.spec && it.spec.length) || DEFAULT_LEN[kind]);
  const roomy = style === 'vest' || style === 'blouson' || style === 'down';   // 이너 위에 넉넉하게 걸치는 아우터

  const back = [];
  const labels = [];

  // 머리·목·손
  if (shirtOn) {
    back.push(`<path d="M -5.9,25.6 Q -5.7,23.4 -4.9,23.1 Q 0,22.5 4.9,23.1 Q 5.7,23.4 5.9,25.6 L 5.6,28.4 L -5.6,28.4 Z" fill="${fillOf(shirt)}" stroke="${edgeOf(shirt.hex)}" stroke-width="0.45"/>`);
  }
  back.push(`<path d="M -4.9,16 L -5.3,29 Q 0,31.2 5.3,29 L 4.9,16 Z" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="0.5"/>`);
  back.push(`<path d="M -5,19.4 Q 0,25.9 5,19.4 L 5,22.2 Q 0,28.6 -5,22.2 Z" fill="#7a4a36" opacity=".18"/>`);
  back.push(`<g transform="translate(0 19) scale(1.3) translate(0 -19)">`);
  [-1, 1].forEach(s => {
    back.push(`<path d="M ${s * 6.9},9.6 Q ${s * 9},9 ${s * 8.8},12 Q ${s * 8.6},14.6 ${s * 6.8},14.4" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="0.5"/>`);
  });
  back.push(`<path d="M -7.2,8 Q -7.3,15 -3.8,19.2 Q 0,21.8 3.8,19.2 Q 7.3,15 7.2,8 Q 7,0.6 0,0.5 Q -7,0.6 -7.2,8 Z" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="0.5"/>`);
  [-1, 1].forEach(s => {
    back.push(`<path d="M ${s * 1.8},10.1 Q ${s * 3.2},9.5 ${s * 4.7},9.9" fill="none" stroke="#3a2c24" stroke-width="0.6" stroke-linecap="round"/>`);
    back.push(`<ellipse cx="${s * 3.1}" cy="12.4" rx="0.78" ry="1.1" fill="#2a2420"/><circle cx="${r1(s * 3.1 - 0.25)}" cy="12" r="0.25" fill="#fff"/>`);
    back.push(`<ellipse cx="${s * 4.5}" cy="15.2" rx="1.2" ry="0.5" fill="#ee9c88" opacity=".3"/>`);
  });
  back.push(`<path d="M 0.2,13.6 L 0.6,15.3 L -0.2,15.4" fill="none" stroke="${SKIN_EDGE}" stroke-width="0.4" stroke-linecap="round" stroke-linejoin="round"/>`);
  back.push(`<path d="M -1,17.6 Q 0,18.1 1,17.6" fill="none" stroke="#8a4f3e" stroke-width="0.45" stroke-linecap="round"/>`);
  back.push(`<path d="M -7.7,12.2 Q -8.9,4 -5.6,0.8 Q -1.4,-2.4 3.9,-1 Q 8.9,0.6 8.3,8.6 L 7.7,12 Q 7.4,8.8 6.5,7.4 Q 5.6,8.9 4.3,8.3 Q 3.8,6.4 2.8,6 Q 1.9,8.3 -0.3,8.2 Q -1.1,6.1 -2.3,5.8 Q -3,8.3 -5.1,8.6 Q -5.8,7.3 -6.4,7.3 Q -7.1,8.9 -7.7,12.2 Z" fill="#1f1f24" stroke="#111114" stroke-width="0.45" stroke-linejoin="round"/>`);
  back.push(`<path d="M -4.6,2.6 Q -1.2,0.9 2.6,1.9" fill="none" stroke="#4a5060" stroke-width="0.7" stroke-linecap="round"/>`);
  back.push('</g>');
  [-1, 1].forEach(s => {
    const [x, y] = ARM(s)[2];
    const X = v => r1(x + s * v);
    const Y = v => r1(y + v);
    back.push(
      `<path d="M ${X(-2.3)},${Y(-0.6)} Q ${X(-2.9)},${Y(3.6)} ${X(-1.7)},${Y(6.6)} Q ${X(-0.4)},${Y(8.6)} ${X(1.1)},${Y(7.6)} Q ${X(2.6)},${Y(5.8)} ${X(2.5)},${Y(2.4)} L ${X(2.3)},${Y(-0.6)} Z" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="0.5" stroke-linejoin="round"/>`
      + `<path d="M ${X(-2.2)},${Y(1.6)} Q ${X(-3.3)},${Y(3.8)} ${X(-2.4)},${Y(5.2)}" fill="none" stroke="${SKIN_EDGE}" stroke-width="0.45" stroke-linecap="round"/>`
    );
  });

  // 바지
  const pantsD = `M -18.6,${WAIST} L 18.6,${WAIST} Q 20.8,80 21,90 Q 20.4,134 18.4,${HEM_Y} Q 11,${HEM_Y + 1.3} 3.6,${HEM_Y} Q 3.9,134 1,94 Q 0,92.6 -1,94 Q -3.9,134 -3.6,${HEM_Y} Q -11,${HEM_Y + 1.3} -18.4,${HEM_Y} Q -20.4,134 -21,90 Q -20.8,80 -18.6,${WAIST} Z`;
  const pantsParts = [];
  pantsParts.push(piece(pantsD, bottom));
  pantsParts.push(`<path d="M -18.6,${WAIST} L 18.6,${WAIST} L 18.9,${WAIST + 3.2} L -18.9,${WAIST + 3.2} Z" fill="${detailOf(bottom.hex)}" stroke="${edgeOf(bottom.hex)}" stroke-width="0.45"/>`);
  pantsParts.push(seam(`M 0.2,${WAIST + 3.2} L 0.2,86 Q 0.2,89 -3,89.5`, bottom, 0.3));
  [-1, 1].forEach(s => pantsParts.push(seam(`M ${s * 13.5},${WAIST + 3.2} Q ${s * 16.5},79 ${s * 20.4},84`, bottom, 0.3)));
  [-1, 1].forEach(s => pantsParts.push(seam(`M ${s * 11},${WAIST + 6} Q ${s * 11.2},125 ${s * 11},${HEM_Y - 3}`, bottom, 0.18)));
  [-1, 1].forEach(s => pantsParts.push(fold(`M ${s * 1.4},95.6 Q ${s * 4},97.4 ${s * 7.4},96.6 M ${s * 6},128 Q ${s * 9.6},129.6 ${s * 13.4},127.6 M ${s * 7},${HEM_Y - 3.6} Q ${s * 10.6},${HEM_Y - 1.6} ${s * 15},${HEM_Y - 3.8}`, bottom)));
  [-1, 1].forEach(s => [7.5, 15].forEach(x => {
    pantsParts.push(`<rect x="${s * x - 0.5}" y="${WAIST - 0.3}" width="1" height="3.8" fill="${detailOf(bottom.hex)}" stroke="${edgeOf(bottom.hex)}" stroke-width="0.45"/>`);
  }));

  // 신발
  const shoesOn = shoes && !shoes.none;
  [-1, 1].forEach(s => {
    const d = `M ${s * 3.2},${HEM_Y - 0.5} Q ${s * 2.4},${HEM_Y + 4.6} ${s * 6},${HEM_Y + 5.2} L ${s * 19},${HEM_Y + 5.2} Q ${s * 21.5},${HEM_Y + 4.6} ${s * 19.6},${HEM_Y - 0.5} Z`;
    back.push(shoesOn
      ? `<path d="${d}" fill="${fillOf(shoes)}" stroke="${edgeOf(shoes.hex)}" stroke-width="0.7" stroke-linejoin="round"/><path d="M ${s * 2.7},${HEM_Y + 4.1} L ${s * 20.6},${HEM_Y + 4.1}" stroke="${lineOf(shoes.hex)}" stroke-width="0.8"/>`
      : `<path d="${d}" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.5" stroke-dasharray="1.2 0.9" stroke-linejoin="round"/>`);
  });

  // 셔츠
  const shirtParts = [];
  const shirtTop = [];
  if (shirtOn) {
    const w = fit(19.5);
    const hemY = len(shirt, 'shirt') - SHIRT_TAIL;
    const hip = outerOn && !roomy ? 21 : sweatOn ? 21 : 21.8;
    const sides = `L -${w},41 L -${hip},${hemY - 4.5} Q -${hip * 0.45},${hemY + 0.6} 0,${hemY} Q ${hip * 0.45},${hemY + 0.6} ${hip},${hemY - 4.5} L ${w},41`;
    const [shX, shY] = sweatOn ? [18.5, 33] : [21.4, 31.3];
    const bodyD = `M -6.4,27.6 L -${shX},${shY} ${sides} L ${shX},${shY} L 6.4,27.6 Q 0,30.4 -6.4,27.6 Z`;
    const shirtSleeves = [-1, 1].map(s => sleevePath(s, [s * 21.6, 31.3], [s * w, 41], 5.6, 4.6, 1.2));
    if (!sweatOn && !(outerOn && style !== 'vest')) {
      shirtSleeves.forEach(sl => shirtParts.push(piece(sl.d, shirt), fold(sl.folds, shirt)));
    }
    if (!sweatOn) {
      shirtParts.push(castShadow(bodyD, 0, 1.2));
      shirtParts.push(piece(bodyD, shirt));
      [-1, 1].forEach(s => shirtParts.push(fold(`M ${s * 9.4},62 Q ${s * 10.4},${r1((62 + hemY) / 2)} ${s * 9.8},${hemY - 3} M ${s * 15},74 Q ${s * 16},84 ${s * 15.8},${hemY - 4.6}`, shirt)));
      shirtParts.push(seam(`M 0.6,30 L 0.6,${hemY - 0.5}`, shirt, 0.3));
      shirtParts.push(seam(`M -1.2,30 L -1.2,${hemY - 0.5}`, shirt, 0.22));
      for (let y = 36; y < hemY - 3; y += 8.5) {
        shirtParts.push(`<circle cx="-0.3" cy="${y}" r="0.55" fill="${lineOf(shirt.hex)}"/>`);
      }
      shirtParts.push(seam(`M -14.5,42 L -9,42 L -9,48.5 L -14.5,48.5 Z`, shirt, 0.22));
    }
    shirtSleeves.forEach(sl => shirtTop.push({ cuff: sl }));
  }

  // 스웨트
  const sweatParts = [];
  if (sweatOn) {
    const w = fit(22.5);
    const hemY = len(sweat, 'sweat');
    // 다운은 넉넉하지만 어깨가 블루종보다 좁아, 스웨트 어깨는 재킷 안쪽 폭으로 그림
    const underJacket = outerOn && (!roomy || style === 'down');
    const shX = underJacket ? 21.5 : 26;
    const shY = underJacket ? 32 : 35;
    const puff = underJacket ? 0 : 1.1;
    const midY = r1((46 + hemY - 5) / 2);
    const bodyD = `M -7.4,27.5 Q -16,28 -${shX},${shY} Q -${w + 0.4},40 -${w},46 Q -${w + puff},${midY} -${w},${hemY - 5} L -${w - 1.4},${hemY} L ${w - 1.4},${hemY} L ${w},${hemY - 5} Q ${w + puff},${midY} ${w},46 Q ${w + 0.4},40 ${shX},${shY} Q 16,28 7.4,27.5 Q 0,31.8 -7.4,27.5 Z`;
    const sweatSleeves = [];
    if (!(outerOn && style !== 'vest')) {
      [-1, 1].forEach(s => {
        const sl = sleevePath(s, [s * 26, 35], [s * w, 46], 6.8, 5.6, 0.2);
        sweatSleeves.push(piece(sl.d, sweat), fold(sl.folds, sweat));
        sweatSleeves.push(cuffBand(sl, 4.5, sweat, detailOf(sweat.hex)));
        const A = ARM(s);
        sweatSleeves.push(seam(`M ${r1(A[2][0] - s * 3.8)},${r1(A[2][1] - 9)} q ${s * 2},1.2 ${s * 4},0.3`, sweat, 0.2));
      });
    }
    sweatParts.push(...sweatSleeves);
    sweatParts.push(castShadow(bodyD, 0, 1.3), piece(bodyD, sweat));
    [-1, 1].forEach(s => sweatParts.push(fold(`M ${s * (w - 7)},${hemY - 6.4} Q ${s * (w - 4.4)},${hemY - 5.2} ${s * (w - 1.6)},${hemY - 7} M ${s * (w - 3)},${hemY - 10} Q ${s * (w - 1.8)},${hemY - 8.4} ${s * (w - 0.6)},${hemY - 8.6}`, sweat)));
    sweatParts.push(`<path d="M -${w},${hemY - 5} L ${w},${hemY - 5} L ${w - 1.4},${hemY} L -${w - 1.4},${hemY} Z" fill="${detailOf(sweat.hex)}" stroke="${edgeOf(sweat.hex)}" stroke-width="0.45"/>`);
    for (let x = -w + 1.2; x < w - 1; x += 1.3) {
      sweatParts.push(seam(`M ${r1(x)},${hemY - 4.6} L ${r1(x * 0.97)},${hemY - 0.4}`, sweat, 0.12));
    }
    sweatParts.push(`<path d="M -7.4,27.5 Q 0,31.8 7.4,27.5 Q 7.9,29.6 7.3,30.4 Q 0,34.4 -7.3,30.4 Q -7.9,29.6 -7.4,27.5 Z" fill="${detailOf(sweat.hex)}" stroke="${edgeOf(sweat.hex)}" stroke-width="0.45"/>`);
  }

  // 아우터 (앞을 연 상태 — 채점도 앞을 연 상태 기준)
  const outerParts = [];
  const outerTop = [];
  if (outerOn) {
    const hemY = len(outer, style);
    const o = outer;
    if (style === 'coat') {
      // 싱글 체스터 코트: 노치 라펠이 깊게(첫 단추까지) 내려오고, 몸판은 바지를 덮도록 곧게 떨어지는 박시 실루엣,
      // 3단추 · 사선 웰트 포켓 · 무릎 아래 기장
      const w = Math.max(outerHalf, 22.6);
      const btnTop = 60;
      [-1, 1].forEach(s => {
        const panel = `M ${s * 6.3},28.2 Q ${s * 14},26.9 ${s * 23.2},30.6 Q ${s * 23},35 ${s * (w + 0.2)},41 L ${s * (w + 0.4)},70 L ${s * (w + 1.4)},${hemY} L ${s * 7.6},${hemY} Q ${s * 6.4},${hemY - 0.3} ${s * 6.2},${hemY - 1.5} L ${s * 5.4},${btnTop} L ${s * 4.6},40 Z`;
        outerParts.push(castShadow(panel, -s * 1.3, 1.1), piece(panel, o));
        // 칼라(목을 감싸고 노치 위쪽까지) + 라펠(노치에서 넓게 벌어졌다가 첫 단추까지 곧게 좁아짐)
        //   노치: 칼라 끝(11.8,35.4) · 고지 선(10,37.2) · 라펠 끝(14.2,38.6) 사이의 작은 V자 틈
        const facing = scale(o.hex, lum(o.hex) > 140 ? 0.94 : 1.12);
        const collar = `M ${s * 5.4},27.2 Q ${s * 7.6},27 ${s * 9},28.6 L ${s * 11.8},35.4 L ${s * 10},37.2 L ${s * 6.8},33.2 Q ${s * 5.8},30.6 ${s * 5.4},27.2 Z`;
        const lapel = `M ${s * 6.8},33.2 L ${s * 10},37.2 L ${s * 14.2},38.6 Q ${s * 13.9},40.8 ${s * 13},43.4 L ${s * 5.8},${btnTop} L ${s * 4.7},40 Z`;
        outerParts.push(piece(lapel, o, { fill: facing, sw: 0.55 }));
        outerParts.push(piece(collar, o, { fill: facing, sw: 0.55 }));
        // 라펠이 접혀 넘어가는 선(꺾임선) — 은은하게
        outerParts.push(seam(`M ${s * 7.1},34.2 L ${s * 5.6},${btnTop - 1}`, o, 0.25));
        // 사선 웰트 포켓
        outerParts.push(seam(`M ${s * 12.6},90 L ${s * 16.4},99.5`, o, 0.55));
        outerParts.push(fold(`M ${s * (w - 2.6)},76 Q ${s * (w - 1.8)},${r1((76 + hemY) / 2)} ${s * (w - 1.4)},${hemY - 4}`, o));
        // 코트 소매는 셔츠 커프스를 덮을 만큼만 길게(손목 바로 아래까지)
        const sl = sleevePath(s, [s * 23.2, 30.6], [s * (w + 0.2), 41], sweatOn ? 7.2 : 6.6, sweatOn ? 6.2 : 5.7, 1.7);
        outerParts.unshift(piece(sl.d, o) + fold(sl.folds, o));
      });
      [btnTop + 1.5, btnTop + 17.5, btnTop + 33.5].forEach(y => {
        outerTop.push(`<circle cx="-6.6" cy="${y}" r="1.05" fill="${lum(o.hex) > 120 ? '#2b2826' : lineOf(o.hex)}" stroke="#1b1918" stroke-width="0.2"/>`);
      });
    } else if (style === 'blazer' || style === 'jacket') {
      const w = outerHalf;
      [-1, 1].forEach(s => {
        const panel = `M ${s * 6.3},28.2 Q ${s * 14},26.9 ${s * 23.2},30.6 Q ${s * 22.8},35 ${s * (w + 0.2)},41 Q ${s * (w - 0.7)},55 ${s * (w - 0.6)},64 Q ${s * (w + 1)},${hemY - 12} ${s * (w + 2)},${hemY} L ${s * 12.5},${hemY} Q ${s * 11},${hemY} ${s * 9.5},${hemY - 0.6} Q ${s * 6.6},${hemY - 9} ${s * 5.2},56 L ${s * 4.6},40 Z`;
        outerParts.push(castShadow(panel, -s * 1.3, 1.1), piece(panel, o));
        const lapel = `M ${s * 6.3},28.2 L ${s * 8.6},31.4 L ${s * 11.9},33.6 L ${s * 11.3},35.4 L ${s * 13},36.3 L ${s * 5.6},55.4 L ${s * 4.6},40 Z`;
        outerParts.push(piece(lapel, o, { fill: scale(o.hex, lum(o.hex) > 140 ? 0.94 : 1.12), sw: 0.55 }));
        outerParts.push(seam(`M ${s * 11.9},33.6 L ${s * 11.3},35.4`, o, 0.35));
        const py = Math.min(hemY - 14, 82);
        outerParts.push(piece(`M ${s * 10.5},${py} L ${s * 18.2},${py - 0.2} L ${s * 18.4},${py + 3.2} L ${s * 10.7},${py + 3.4} Z`, o, { sw: 0.5 }));
        const sl = sleevePath(s, [s * 23.2, 30.6], [s * (w + 0.2), 41], sweatOn ? 7 : 6.2, sweatOn ? 6 : 5.2, -0.4);
        outerParts.unshift(piece(sl.d, o) + fold(sl.folds, o));
        [1.8, 3.2].forEach(k => {
          const [ux, uy] = sl.dir;
          outerTop.push(`<circle cx="${r1(sl.end[0] - ux * k + s * (sweatOn ? 3 : 2.4))}" cy="${r1(sl.end[1] - uy * k)}" r="0.5" fill="${lineOf(o.hex)}"/>`);
        });
      });
      outerParts.push(seam(`M 11,47.5 L 16.5,47.3`, o, 0.4));
      [62, 72].forEach(y => {
        outerTop.push(`<circle cx="-6.1" cy="${y}" r="0.95" fill="${style === 'blazer' ? '#c9a54a' : lineOf(o.hex)}" stroke="#8a6d2a" stroke-width="0.2"/>`);
      });
    } else if (style === 'down') {
      // 라이트 다운 볼륨 재킷: 스탠드 칼라 · 가로 퀼팅(볼륨 배플) · 지퍼 앞여밈을 연 상태 · 밴딩 소매
      const w = outerHalf;
      // 어깨는 그림 속 팔 위치(인체 어깨)에 맞춰 0.92배 — 몸통 단면(0.72배)과 비율이 달라 따로 잡음
      const shX = spec.shoulder ? r1(spec.shoulder / 2 * 0.92) : 23.5;
      const frontTop = 6;
      const frontHem = 10;
      const frontX = y => frontTop + (frontHem - frontTop) * (y - 30.5) / (hemY - 30.5);
      const joints = [];
      for (let y = 56; y < hemY - 6; y += 10.5) joints.push(y);
      // 화장(뒷목 중심~소매 끝)에서 어깨 절반을 빼면 소매 길이: 그림 팔(어깨~손목 약 59.5)보다 긴 만큼 손등을 덮음
      // 화장(뒷목 중심~소매 끝) − 어깨 절반 = 소매 길이. 그림 팔(어깨~손목 약 59.5)보다 길면
      // 밴딩 소매가 손목에서 잡아 주므로 손은 보이고, 남는 길이는 커프스 위에 주름으로 쌓임
      const sleeveLen = spec.sleeve ? spec.sleeve - (spec.shoulder || 51) / 2 : 60;
      const extra = 0.8;
      const stack = Math.max(0, Math.min(3, Math.ceil((sleeveLen - 59.5) / 2.2)));
      [-1, 1].forEach(s => {
        const side = [46, ...joints, hemY - 0.6].slice(1).reduce((acc, y, k, arr) => {
          const y0 = k === 0 ? 46 : arr[k - 1];
          return acc + ` Q ${r1(s * (w + 1.7))},${r1((y0 + y) / 2)} ${r1(s * (k === arr.length - 1 ? w - 0.6 : w))},${r1(y)}`;
        }, '');
        const panel = `M ${s * 6.6},28 Q ${s * 12},26.6 ${s * shX},30.6 Q ${r1(s * (shX + 3.8))},36.6 ${s * w},46${side} Q ${r1(s * (w + frontHem) / 2)},${r1(hemY + 0.7)} ${s * frontHem},${r1(hemY)} L ${s * frontTop},30.5 Z`;
        outerParts.push(castShadow(panel, -s * 1.3, 1.1), piece(panel, o));
        // 배플(볼륨 칸)마다 위쪽에 은은한 하이라이트, 경계에 퀼팅 스티치
        [41, ...joints].forEach((y, k, arr) => {
          const xi = s * (frontX(y) + 0.5);
          const xo = s * (w - 0.3);
          if (k > 0) outerParts.push(seam(`M ${r1(xi)},${r1(y)} Q ${r1((xi + xo) / 2)},${r1(y + 1.3)} ${r1(xo)},${r1(y)}`, o, 0.36));
          const yN = k + 1 < arr.length ? arr[k + 1] : hemY;
          const yh = y + (yN - y) * 0.38;
          outerParts.push(`<path d="M ${r1(s * (frontX(yh) + 1.6))},${r1(yh)} Q ${r1(s * (w / 2 + 4))},${r1(yh - 1.2)} ${r1(s * (w - 2.2))},${r1(yh)}" fill="none" stroke="${detailOf(o.hex)}" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>`);
        });
        outerParts.push(seam(`M ${s * 6.6},28 Q ${s * 12},26.6 ${s * shX},30.6`, o, 0.3));
        // 지퍼 테이프
        outerParts.push(seam(`M ${s * (frontTop + 0.55)},30.8 L ${s * (frontHem + 0.55)},${r1(hemY - 0.4)}`, o, 0.55, '0.45 0.35'));
        // 손난로 포켓
        outerParts.push(seam(`M ${r1(s * (w - 9))},${r1(hemY - 25)} L ${r1(s * (w - 6.2))},${r1(hemY - 13)}`, o, 0.45));
        // 스탠드 칼라 (열린 상태)
        outerParts.push(piece(`M ${s * 5.4},30.8 L ${s * 5.5},22.6 Q ${s * 8.8},21.6 ${s * 11.8},23.4 L ${s * 12.4},29.4 Q ${s * 9},28.2 ${s * 5.4},30.8 Z`, o, { fill: detailOf(o.hex), sw: 0.55 }));
        outerParts.push(seam(`M ${s * 5.5},25.6 Q ${s * 8.8},24.6 ${s * 12},26.4`, o, 0.3));
        // 소매: 볼륨 퀼팅 + 밴딩 커프스
        const wE = 8.2, wW = 6.6;
        const sl = sleevePath(s, [s * shX, 30.6], [s * w, 46], wE, wW, extra);
        const A = ARM(s);
        const oE = outward(s, unit(A[0], A[2]));
        const oW = outward(s, unit(A[1], A[3]));
        // 퀼팅 선은 소매 너비 안쪽(90%)에서만: 위팔 끝(팔꿈치 근처) 1줄 + 아래팔 2줄
        const sleeveSeams = [[A[0], A[1], 0.8, oE, wE], [A[1], sl.end, 0.35, oW, wE + (wW - wE) * 0.35], [A[1], sl.end, 0.72, oW, wE + (wW - wE) * 0.72]].map(([p, q, t, u, hw]) => {
          const c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          const k = hw * 0.9;
          return seam(`M ${r1(c[0] - u[0] * k)},${r1(c[1] - u[1] * k)} Q ${r1(c[0])},${r1(c[1] + 1.2)} ${r1(c[0] + u[0] * k)},${r1(c[1] + u[1] * k)}`, o, 0.34);
        }).join('');
        // 남는 소매 길이 → 커프스 바로 위 겹주름
        const stackFolds = Array.from({ length: stack }, (_, k) => {
          const t = 0.86 - k * 0.055;
          const c = [A[1][0] + (sl.end[0] - A[1][0]) * t, A[1][1] + (sl.end[1] - A[1][1]) * t];
          const hw = wW * 0.92;
          return fold(`M ${r1(c[0] - oW[0] * hw)},${r1(c[1] - oW[1] * hw)} Q ${r1(c[0])},${r1(c[1] - 1.1)} ${r1(c[0] + oW[0] * hw)},${r1(c[1] + oW[1] * hw)}`, o, 0.45);
        }).join('');
        outerParts.unshift(piece(sl.d, o) + sleeveSeams + stackFolds + cuffBand(sl, 2.6, o, detailOf(o.hex)));
      });
    } else if (style === 'blouson' || style === 'vest') {
      const isVest = style === 'vest';
      const w = outerHalf;
      const bandH = isVest ? 1.4 : 4;
      [-1, 1].forEach(s => {
        const shoulder = isVest
          ? `Q ${s * 11},27.6 ${s * 15.5},28.9 Q ${s * 16.4},39 ${s * w},45.5`
          : `Q ${s * 16},27.2 ${s * 27.2},34.2 Q ${s * (w + 1)},40 ${s * w},46`;
        const sideBottom = isVest ? `L ${s * w},${hemY}` : `L ${s * w},${hemY - bandH} L ${s * (w - 2)},${hemY - bandH}`;
        const frontX0 = 5.6;
        const frontX1 = isVest ? 6.6 : 7.2;
        const panel = `M ${s * 7},28 ${shoulder} ${sideBottom} L ${s * frontX1},${isVest ? hemY : hemY - bandH} L ${s * frontX0},30.5 Z`;
        outerParts.push(castShadow(panel, -s * 1.3, 1.1), piece(panel, o));
        for (let y = isVest ? 48 : 41; y < hemY - bandH - 3; y += 8.5) {
          const xi = s * (frontX0 + (frontX1 - frontX0) * (y - 30) / (hemY - 30)) + s * 0.4;
          const xo = s * (w - 0.4);
          outerParts.push(seam(`M ${r1(xi)},${y} Q ${r1((xi + xo) / 2)},${y + 0.9} ${r1(xo)},${y}`, o, 0.28));
        }
        outerParts.push(seam(`M ${s * (frontX0 + 0.5)},30.6 L ${s * (frontX1 + 0.5)},${isVest ? hemY - 0.3 : hemY - bandH}`, o, 0.5, '0.5 0.4'));
        outerParts.push(piece(`M ${s * 5.6},30.6 L ${s * 5.9},26.4 Q ${s * 8.4},25.9 ${s * 10.6},27.4 L ${s * 11.2},30.2 Q ${s * 8.6},29 ${s * 5.6},30.6 Z`, o, { fill: detailOf(o.hex), sw: 0.55 }));
        if (!isVest) {
          outerParts.push(`<path d="M ${s * w},${hemY - bandH} L ${s * frontX1},${hemY - bandH} L ${s * frontX1},${hemY} L ${s * (w - 2)},${hemY} Z" fill="${detailOf(o.hex)}" stroke="${edgeOf(o.hex)}" stroke-width="0.45"/>`);
          const sl = sleevePath(s, [s * 27.2, 34.2], [s * w, 46], 7.6, 6.2, -0.2);
          outerParts.unshift(piece(sl.d, o) + fold(sl.folds, o) + cuffBand(sl, 3.8, o, detailOf(o.hex)));
        } else {
          outerParts.push(`<path d="M ${s * w},${hemY} L ${s * frontX1},${hemY} L ${s * frontX1},${hemY - bandH} L ${s * w},${hemY - bandH} Z" fill="${detailOf(o.hex)}" stroke="${edgeOf(o.hex)}" stroke-width="0.45"/>`);
        }
      });
    }
  }

  // 셔츠 칼라와 커프스
  const collarParts = [];
  const cuffParts = [];
  if (shirtOn) {
    const cf = fillOf(shirt);
    const inJacket = outerOn && !roomy;
    const W = inJacket ? 6 : outerOn ? 6.2 : sweatOn ? 6.8 : 7;
    const px = inJacket ? 4.5 : 4.9;
    const py = inJacket ? 35.4 : 35.8;
    const wy = sweatOn ? 26 : 27;
    [-1, 1].forEach(s => {
      const cd = `M ${s * 5.2},24 Q ${s * (W - 0.6)},${wy - 2.4} ${s * W},${wy} Q ${s * (W - 0.2)},31.6 ${s * px},${py} L ${s * 0.35},30.6 Q ${s * 3.1},28.4 ${s * 5.2},24 Z`;
      collarParts.push(
        castShadow(cd, s * 0.3, 1)
        + piece(cd, shirt, { fill: cf, sw: 0.55 })
        + `<circle cx="${r1(s * (px + 0.2))}" cy="${r1(py - 1.6)}" r="0.4" fill="${lineOf(shirt.hex)}"/>`
      );
    });
    shirtTop.forEach(({ cuff }) => {
      const sleeveCovered = sweatOn || (outerOn && style !== 'vest');
      cuffParts.push(cuffBand(cuff, sleeveCovered ? 2.2 : 4.2, shirt, cf));
    });
  }

  const order = [
    ...back,
    ...pantsParts,
    ...shirtParts,
    ...cuffParts,
    ...(sweatOn ? [...collarParts, ...sweatParts] : [...sweatParts, ...collarParts]),
    ...outerParts,
    ...outerTop
  ];

  // 오른쪽 세로 배색 칩 범례
  if (shirtOn && sweatOn) labels.push({ y: 27, x: 7, it: shirt, text: `${shirt.short} 칼라` });
  if (outerOn) labels.push({ y: 42, x: 22, it: outer, text: outer.short });
  if (sweatOn) labels.push({ y: 54, x: 18, it: sweat, text: sweat.short });
  else if (shirtOn) labels.push({ y: 54, x: 18, it: shirt, text: shirt.short });
  labels.push({ y: 118, x: 19, it: bottom, text: bottom.short });
  labels.push({ y: HEM_Y + 2.5, x: 20, it: shoesOn ? shoes : null, text: shoesOn ? `${shoeName(shoes)} (추천)` : '신발 (점수 제외)' });

  let lastY = -99;
  const lab = labels.map(l => {
    const ty = Math.max(l.y, lastY + 7);
    lastY = ty;
    const chip = l.it
      ? `<rect x="47" y="${r1(ty - 2.6)}" width="7" height="5.2" rx="1" fill="${fillOf(l.it)}" stroke="${INK}" stroke-width="0.35"/>`
      : `<rect x="47" y="${r1(ty - 2.6)}" width="7" height="5.2" rx="1" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.35" stroke-dasharray="1 0.8"/>`;
    return `<path d="M ${l.x},${r1(l.y)} L 41,${r1(l.y)} L 46,${r1(ty)}" fill="none" stroke="#a8a29e" stroke-width="0.3" stroke-dasharray="1.1 0.9"/>`
      + chip
      + `<text x="56" y="${r1(ty + 1.2)}" font-size="3.4" fill="#44403c" font-family="Pretendard,-apple-system,sans-serif">${l.text}</text>`;
  }).join('');

  // legend: false → 오른쪽 범례 없이 인물만 (화면 상단 그림용, 배경 투명)
  if (!legend) {
    return `<svg viewBox="-36 -10 72 194" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="입은 모습 일러스트" style="width:100%;display:block">`
      + `<defs>${defs.join('')}</defs>`
      + `<ellipse cx="0" cy="${HEM_Y + 5.6}" rx="27" ry="2.4" fill="#5b4636" opacity=".13"/>`
      + order.join('') + `</svg>`;
  }

  return `<svg viewBox="-40 -11 132 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="배색 블록 일러스트" style="width:100%;max-width:320px;display:block;margin:0 auto">`
    + `<defs>${defs.join('')}</defs>`
    + `<rect x="-40" y="-11" width="132" height="196" rx="4" fill="#fbf7ef"/>`
    + `<ellipse cx="0" cy="${HEM_Y + 5.6}" rx="27" ry="2.4" fill="#5b4636" opacity=".13"/>`
    + order.join('') + lab + `</svg>`;
}
