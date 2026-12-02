import {
  TONE_KO,
  isOlive,
  isCool,
  isMidBlue,
  sameColor,
  tonalNeutral,
  isDenim,
  hueGap,
  deltaE,
  sameFamily,
  hueRelation,
  P,
  J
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
import { pairContrast } from './pair.js';

// ============================================================================
// ① 메인 배색 구조 — 대비 트랙(A): 클래식·프레피·어반 테일러드
//   명도 대비 · 명도 블록 리듬 · 색상·색온도 궁합표 · 상·하 색상 충돌 · 전신 다크
//   반환: { lesson, tags, frameWeight, isFullFrame }
// ============================================================================
export function scoreContrastTrack(ctx) {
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

  const OUTER_W = 0.7;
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
    ? [{ it: outer, name: oN, p: outerPair, w: 0.6 }, { it: mainTop, name: tN, p: innerPair, w: 0.4 }]
    : (frameWeight > 0 && outerPair && innerPair.kind !== 'clash' && outerPair.kind !== 'clash')
      ? [{ it: outer, name: oN, p: outerPair, w: 0.65 }, { it: mainTop, name: tN, p: innerPair, w: 0.35 }]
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

    const n = blendList(contrastSurfaces, x => x.p.pts);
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
        + `<br>두 면이 모두 하의와 잘 갈려야 만점(+${CONTRAST_MAX})입니다.`;
    }
  }

  // 명도 구조: 3단 리듬(+4) / 깔끔한 2단 블록(간격 40+ → +4, 30~39 → +2)
  const STEP = 18;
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
  if (blocks.length >= 3) {
    tagsA.push('#명도3단리듬');
    lessonA += `<br><br>🎚️ <b>명도 3단 리듬 (${pt('structure', 4, '명도 3단 리듬', 'A')}):</b> 큰 색 면이 어두움(${blocks[0].join('·')})·중간(${blocks[1].join('·')})·밝음(${blocks[2].join('·')}) 세 단계로 18 이상씩 떨어져 있습니다.`;
  } else if (blocks.length === 2 && blockGap >= 30) {
    // 겹쳐 입은 셔츠 칼라가 가장 밝은 면보다 18 이상 밝으면 얼굴 아래 세 번째 단(밝은 포인트)을 만듦
    const collarStep = mode === 'layered' && shirt.lightness - Math.max(...major.map(i => i.lightness)) >= STEP;
    const n = blockGap >= 40 || collarStep ? 4 : 2;
    tagsA.push(collarStep && blockGap < 40 ? '#칼라3단리듬' : '#명도2단블록');
    lessonA += collarStep && blockGap < 40
      ? `<br><br>🎚️ <b>칼라가 만든 3단 리듬 (${pt('structure', n, '칼라가 만든 3단 리듬', 'A')}):</b> 큰 색 면은 어두운 블록(${blocks[0].join('·')})과 밝은 블록(${blocks[1].join('·')})으로 ${blockGap} 갈리고, 목 위의 ${shirt.name} 칼라(명도 ${shirt.lightness})가 가장 밝은 세 번째 단을 얹어 줍니다.`
      : `<br><br>🎚️ <b>깔끔한 2단 명도 블록 (${pt('structure', n, '깔끔한 2단 명도 블록', 'A')}):</b> 큰 색 면이 어두운 블록(${blocks[0].join('·')})과 밝은 블록(${blocks[1].join('·')}) 두 덩어리로 ${blockGap} 떨어져 갈립니다. 간격 40 이상이면 3단 리듬과 같은 +4점입니다(30~39는 +2).`;
  } else if (major.length >= 3 && (() => {
    // 18에서 딱 끊지 않도록: 간격이 15~17인 '완만한 3단'은 절반(+2)
    const Ls = major.map(i => i.lightness).sort((a, b) => a - b);
    return Ls[1] - Ls[0] >= 15 && Ls[2] - Ls[1] >= 15;
  })()) {
    const Ls = major.map(i => i.lightness).sort((a, b) => a - b);
    tagsA.push('#명도3단리듬');
    lessonA += `<br><br>🎚️ <b>완만한 명도 3단 리듬 (${pt('structure', 2, '완만한 명도 3단 리듬', 'A')}):</b> 큰 색 면이 ${Ls.join('·')}로 세 단계를 이루지만 간격(${Ls[1] - Ls[0]}·${Ls[2] - Ls[1]})이 18에 조금 못 미쳐 절반만 반영합니다.`;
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
            n: 2,
            label: '중명도 블루 × 어스 (명도 차 작음)',
            tag: '#블루어스',
            text: `블루 × 어스의 색온도 대비이긴 하지만, 블루가 중명도이고 명도 차이가 ${p.d}뿐이라 딥 네이비 × 카키 같은 클래식 효과는 절반 이하만 납니다`
          });
        } else {
          cands.push({
            n: p.kind === 'complement' ? 4 : (khaki ? 8 : 6),
            label: khaki ? '블루·네이비 × 카키·카멜 색온도 대비' : '블루·네이비 × 다크 어스 색온도 대비',
            tag: '#블루어스',
            text: `${khaki ? '블루·네이비 × 카키·카멜·베이지' : '블루·네이비 × 브라운·올리브'} — 차가운 색과 따뜻한 색이 서로를 살리는 가장 오래 검증된 색온도 대비${p.kind === 'complement' ? '(대비 판정에서 최소점을 보장받아 덤 +4)' : ''}`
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
            n: 4,
            label: '중명도 블루 × 그레이 (명도 차 작음)',
            tag: '#네이비그레이',
            text: `블루와 그레이 조합이지만 블루가 딥 네이비가 아닌 중명도이고 명도 차이가 ${p.d}뿐이라, 네이비 수트 × 차콜 같은 사르토리얼 효과는 일부만 납니다`
          }
          : {
            n: bothDark ? 6 : 7,
            label: '블루·네이비 × 그레이 (어반 클래식)',
            tag: '#네이비그레이',
            text: '네이비·블루와 그레이·차콜의 만남 — 테일러링과 도시적 미니멀리즘 양쪽에서 검증된 최상위 정석 배색'
          });
      }

      // 3. 블랙·차콜 × 베이지·카멜 (모던 뉴트럴, +6)
      if ((top.tone === 'mono' && top.lightness <= 35 && bottom.tone === 'earth' && bottom.lightness >= 55)
          || (bottom.tone === 'mono' && bottom.lightness <= 35 && top.tone === 'earth' && top.lightness >= 55)) {
        cands.push({
          n: 6,
          label: '블랙·차콜 × 베이지·카멜',
          tag: '#모던뉴트럴',
          text: '어두운 무채색이 따뜻한 베이지·카멜의 윤곽을 세련되게 눌러 주는 현대 클래식 핵심 뉴트럴 조합'
        });
      }

      // 4. 세이지·그린 × 어스 (+6) & 세이지·그린 × 무채색·네이비 (+5)
      if (((top.tone === 'green' && bottom.tone === 'earth') || (bottom.tone === 'green' && top.tone === 'earth')) && p.d >= 20) {
        cands.push({
          n: 6,
          label: '세이지·그린 × 어스 (보태니컬 배색)',
          tag: '#보태니컬어스',
          text: '부드러운 세이지·라이트 그린과 브라운·올리브·카멜 어스톤이 자연스럽게 어울리는 유기적 배색'
        });
      }
      if (((top.tone === 'green' && ['mono', 'navy'].includes(bottom.tone)) || (bottom.tone === 'green' && ['mono', 'navy'].includes(top.tone))) && p.d >= 25) {
        cands.push({
          n: 5,
          label: '세이지·그린 × 무채색·네이비',
          tag: '#모던세이지',
          text: '차분한 그린 톤을 차콜·블랙·네이비가 깔끔하게 눌러 주는 세련된 어반 배색'
        });
      }

      // 5. 올리브 중화 (+5) & 데님 중화 (+5)
      if (isOlive(bottom) && (['mono', 'navy'].includes(top.tone) || top.lightness >= 70)) {
        cands.push({ n: 5, label: '올리브의 중화 작용', tag: '#올리브', text: `채도가 빠진 올리브(채도 ${bottom.chroma})는 무채색·네이비·밝은 색 어디에나 붙는 '제2의 데님'` });
      }
      // 위아래가 바뀌어도 같은 원리: 올리브 아우터·상의 × 무채색·네이비·데님·밝은 하의 (M-65 필드 재킷 + 데님 같은 정석)
      if (isOlive(top) && (['mono', 'navy'].includes(bottom.tone) || isDenim(bottom) || bottom.lightness >= 70)) {
        cands.push({ n: 5, label: '올리브의 중화 작용', tag: '#올리브', text: `채도가 빠진 올리브(채도 ${top.chroma})는 무채색·네이비·데님 어디에나 붙는 중간색 — 필드 재킷 + 데님 같은 정석` });
      }
      if (isDenim(bottom) && ['mono', 'earth'].includes(top.tone)) {
        cands.push({ n: 5, label: '데님 × 뉴트럴', tag: '#데님', text: '중청 데님의 푸른 기가 무채색·어스 색과 색온도로 자연스러운 분리를 만듦' });
      }

      // 6. 같은 계열 톤온톤 (+5, 명도 차 12~17은 서서히)
      const tonalN = Math.round(5 * Math.min(1, (p.d - TONAL_FROM) / (TONAL_FULL - TONAL_FROM)));
      if (top.tone !== 'mono' && sameFamily(top, bottom) && tonalN >= 1) {
        cands.push({ n: tonalN, label: '같은 계열 톤온톤', tag: '#톤온톤', text: `같은 ${TONE_KO[bottom.tone]} 계열에서 명도만 ${p.d} 차이 — 색상은 하나로 통일하고 깊이만 조절${tonalN < 5 ? ` (명도 차 ${TONAL_FULL} 미만이라 일부만 반영)` : ''}` });
      }

      // 7. 화이트·오프화이트 캔버스 (+4)
      if (top.lightness >= 88 && top.chroma < 8 && bottom.lightness < 88) {
        cands.push({ n: 4, label: '화이트·오프화이트 캔버스', tag: '#화이트캔버스', text: `화이트·오프화이트(명도 ${top.lightness})는 어떤 하의 색도 또렷하게 살려 주는 보편 뉴트럴 캔버스` });
      }

      // 8. 무채색 × 어스 뉴트럴 (+3) & 무채색 명도 대비 (+3)
      if (((bottom.tone === 'earth' && top.tone === 'mono') || (bottom.tone === 'mono' && top.tone === 'earth')) && p.d >= 18) {
        cands.push({ n: 3, label: '무채색 × 어스 뉴트럴', tag: '#뉴트럴', text: `무채색과 따뜻한 어스 뉴트럴이 명도 차이 ${p.d}로 갈림 — 무채색끼리보다 온기가 있음` });
      }
      if (bottom.tone === 'mono' && top.tone === 'mono' && p.d >= 40) {
        cands.push({ n: 3, label: '무채색 명도 대비', tag: '#모노크롬', text: `밝은 무채색 × 다크 무채색(차이 ${p.d})의 선명하고 군더더기 없는 모노크롬 대비` });
      }

      return cands.length ? cands.reduce((m, c) => (c.n > m.n ? c : m)) : null;
    };

    const hs = harmonySurfaces.map(x => ({ x, h: harmonyFor(x) }));
    const n = blendList(harmonySurfaces, x => (hs.find(e => e.x === x).h || { n: 0 }).n);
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
    const n = blendList(harmonySurfaces, x => (clashes.includes(x) ? -3 : 0));
    if (n < 0) {
      tagsA.push('#색상충돌');
      lessonA += `<br><br>⚠️ <b>상·하 색상 충돌 (${pt('structure', n, '상·하 색상 충돌', 'A')}):</b> ${clashes.map(x => `${x.name} × ${bN} (색상 차 ${hueGap(x.it, bottom)}°)`).join(', ')} — 유사색도 같은 색온도도 뮤트 보색도 아닌 유채색끼리입니다.`;
    }
  }

  // 전신 다크 (대비 트랙 한정)
  if (major.length >= 2 && major.every(i => i.lightness < 32)) {
    tagsA.push('#전신다크');
    lessonA += `<br><br>⚠️ <b>밝은 면이 없는 다크 (${pt('structure', -4, '전신 다크', 'A')}):</b> 큰 색 면이 모두 명도 32 미만이라 대비 기준으로는 윤곽이 묻힙니다. 이런 룩은 톤 트랙(B)의 깊이·톤 단계로 평가받습니다.`;
  }

  return { lesson: lessonA, tags: tagsA, frameWeight, isFullFrame };
}
