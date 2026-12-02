import {
  isOlive,
  isCool,
  isDenim,
  hueGap,
  deltaE,
  sameColor,
  sameFamily,
  tonalNeutral,
  underToneClash,
  P
} from '../color.js';
import {
  MONO_BREAK,
  MONO_FLAT_COLOR,
  MONO_FLAT_GRAY
} from './rules.js';

// ============================================================================
// ① 메인 배색 구조 — 톤 트랙(B): 2026 저대비·콰이어트 럭셔리
//   탁도 통일 · 색상·색온도 조화 · 톤 단계 · 딥 톤 · 키 컬러 · 칼라 결 · 경계 감쇠
//   큰 면끼리 명도 폭(spread)이 46 미만일 때만 채점합니다.
//   반환: { on, spread, lesson, tags }
// ============================================================================
export function scoreToneTrack(ctx) {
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
  const allDeep = maxMajL <= 46;
  const deepWeight = maxMajL <= 46 ? 1 : Math.max(0, (52 - maxMajL) / 6);
  const TONE_FULL = 35;
  const TONE_OFF = 46;
  const toneTrackOn = spread < TONE_OFF;
  const toneFade = spread <= TONE_FULL ? 1 : (TONE_OFF - spread) / (TONE_OFF - TONE_FULL);

  if (toneTrackOn) {
    const parts = [];
    const adj = [];
    if (!outer.none) adj.push([outer, mainTop]);
    adj.push([mainTop, bottom]);
    const rel = adj.map(([x, y]) => {
      const d = deltaE(x, y), dl = Math.abs(x.lightness - y.lightness);
      return { d, kind: d < 6 ? 'same' : d < 8 ? 'near' : (dl >= 5 || !sameFamily(x, y)) ? 'step' : 'flat' };
    });
    const near = rel.filter(r => r.kind === 'near');
    const hasStep = rel.some(r => r.kind === 'step');
    const hasFlat = rel.some(r => r.kind === 'flat');
    const noUnderClash = !adj.some(([x, y]) => underToneClash(x, y));
    const pureMono = major.length >= 2 && major.every(i => sameColor(i, major[0]) && tonalNeutral(i));
    const hasMonoBreak = (mode === 'layered' && deltaE(mainTop, shirt) >= 15) || (!shoes.none && deltaE(bottom, shoes) >= 15);

    // ① 탁도 통일 (+2 / -4)
    if (major.every(mutedOK)) {
      parts.push(`<b>탁도 통일 (${pt('structure', 2, '탁도 통일', 'B')})</b> 큰 색 면이 모두 채도를 억제한 뮤트 톤이라 시각적 결이 하나로 모입니다.`);
    } else {
      const loud = major.filter(i => !mutedOK(i));
      parts.push(`<b>탁도 불일치 (${pt('structure', -4, '탁도 불일치', 'B')})</b> ${loud.map(i => `${nameOf(i)}(채도 ${i.chroma})`).join(', ')}의 채도가 튀어 뮤트 톤의 결이 깨집니다.`);
    }

    // ② 색상·색온도 조화
    let hueHarmony = false;
    if (pureMono) {
      hueHarmony = true;
      tagsB.push('#원톤모노크롬');
      // 의도된 원톤은 여기서 한 번만 보상합니다(③에서는 따로 가점하지 않음).
      const warmMono = major[0].tone !== 'mono' && major[0].chroma >= 6;
      const monoPts = hasMonoBreak ? MONO_BREAK : (warmMono ? MONO_FLAT_COLOR : MONO_FLAT_GRAY);
      parts.push(hasMonoBreak
        ? `<b>원톤 + 포인트 브레이크 (${pt('structure', monoPts, '원톤(브레이크 있음)', 'B')})</b> 큰 색 면을 정확히 같은 색(${nameOf(major[0])})으로 맞추고, 칼라나 신발이 한 번 끊어 주는 완성형 원톤입니다.`
        : warmMono
          ? `<b>브레이크 없는 색 원톤 (${pt('structure', monoPts, '원톤(브레이크 없음, 유채색)', 'B')})</b> 전신을 같은 ${nameOf(major[0])} 계열로 맞춘 톤온톤입니다. 색에 온기가 있어 평면적이지는 않지만, 밝은 칼라나 신발로 한 번 끊으면 더 또렷해집니다.`
          : `<b>브레이크 없는 회색 원톤 (${pt('structure', monoPts, '원톤(브레이크 없음, 무채색)', 'B')})</b> 전신이 같은 무채색(${nameOf(major[0])})으로 이어지는데 끊어 주는 밝은 신발이나 칼라가 없어 평면적으로 읽힙니다.`);
    } else if (chromatic.length === 0 && hasStep && !near.length) {
      hueHarmony = true;
      tagsB.push('#모노크롬톤온톤');
      parts.push(`<b>모노크롬 무채색 톤온톤 (${pt('structure', 5, '모노크롬 무채색 톤온톤', 'B')})</b> 블랙·차콜·그레이 같은 무채색 안에서 명도 단계만으로 깊이를 만드는 절제된 미니멀 배색입니다.`);
    } else if (chromatic.length === 1 && !hasNeutralBase) {
      parts.push(`<b>한 색의 원톤 (±0점)</b> 큰 색 면이 모두 같은 색이라 색의 조화는 ③ 원톤 판정에서 다룹니다.`);
    } else if (chromatic.length === 1 && mutedOK(chromatic[0]) && ['earth', 'navy', 'green', 'blue', 'mauve', 'burgundy'].includes(chromatic[0].tone)) {
      hueHarmony = true;
      parts.push(`<b>무채색 + 뮤트 한 색 (${pt('structure', 6, '무채색 + 뮤트 한 색', 'B')})</b> 무채색 바탕에 ${nameOf(chromatic[0])}의 가라앉은 색 하나를 얹었습니다. 블랙 × 네이비, 차콜 × 다크 브라운처럼 무채색이 뮤트 컬러 하나를 조용히 받칩니다.`);
    } else if (chromatic.length <= 1) {
      parts.push(`<b>무채색 바탕 (${pt('structure', 1, '무채색 바탕', 'B')})</b> 색이 있는 면이 ${chromatic.length ? '한 가지뿐이고 뮤트하지 않아' : '없고 단계도 약해'} 기본 점수만 부여합니다.`);
    } else if (maxHueGap <= 60) {
      const offHue = chromatic.flatMap((x, k) => chromatic.slice(k + 1).map(y => [x, y])).find(([x, y]) => Math.abs(x.lightness - y.lightness) <= 5 && hueGap(x, y) >= 15);
      if (offHue) {
        const [x, y] = offHue;
        tagsB.push('#어긋난유사색');
        parts.push(`<b>같은 밝기의 어긋난 유사색 (${pt('structure', 1, '유사색 (같은 밝기·색상 어긋남)', 'B')})</b> ${nameOf(x)}(명도 ${x.lightness})${P.wa(nameOf(x))} ${nameOf(y)}(명도 ${y.lightness})${P.eun(nameOf(y))} 명도가 거의 같은 채 색상만 ${hueGap(x, y)}° 어긋나 '맞추다 만 색'으로 읽힙니다.`);
      } else {
        hueHarmony = true;
        parts.push(`<b>유사색 조화 (${pt('structure', 7, '유사색 조화', 'B')})</b> 색이 있는 면들의 색상 차이가 ${maxHueGap}° 이내라 자연스럽게 한 계열로 이어집니다.`);
      }
    } else if (temps.size <= 1) {
      hueHarmony = true;
      parts.push(`<b>색온도 통일 (${pt('structure', 5, '색온도 통일', 'B')})</b> 색상은 ${maxHueGap}° 다르지만 모두 ${[...temps][0] === 'warm' ? '따뜻한' : '차가운'} 쪽이라 온도가 맞습니다.`);
    } else if (chromatic.every(i => mutedOK(i) && i.lightness <= 46)) {
      hueHarmony = true;
      const greenish = chromatic.some(i => i.tone === 'earth' && i.hue > 100) && chromatic.some(i => isCool(i) && i.hue < 255);
      parts.push(greenish
        ? `<b>청록 × 올리브 뮤트 조화 (${pt('structure', 4, '청록 × 올리브 조화', 'B')})</b> 둘 다 초록 기운을 품은 가라앉은 색이라 차가움과 따뜻함이 부딪히지 않습니다. 다만 블루 × 브라운만큼 검증된 조합은 아니라 가점을 낮게 둡니다.`
        : `<b>딥 저대비 보색 (${pt('structure', 6, '딥 저대비 보색', 'B')})</b> 깊게 가라앉은 차가운 색과 따뜻한 색(에스프레소·올리브·버건디)을 같은 깊이(명도 46 이하)로 맞춘 지적인 저대비 배색입니다.`);
    } else if (chromatic.every(i => mutedOK(i) && i.lightness <= 58)
               && Math.max(...chromatic.map(i => i.lightness)) - Math.min(...chromatic.map(i => i.lightness)) <= 25) {
      hueHarmony = true;
      parts.push(`<b>뮤트 한난 조화 (${pt('structure', 5, '뮤트 한난 조화', 'B')})</b> 차가운 색과 따뜻한 색이 섞였지만 둘 다 채도를 낮춘 중간 톤이라 결이 같습니다.`);
    } else {
      parts.push(`<b>색 계열이 따로 놂 (${pt('structure', -4, '색 계열이 따로 놂', 'B')})</b> 차가운 색과 따뜻한 색이 명도나 채도의 결까지 달라 하나의 톤으로 묶이지 않습니다.`);
    }

    // ②-1 큰 면의 유채색이 세 가지 이상이면 저대비에서는 색끼리 뭉개짐 (-2)
    if (chromatic.length >= 3) {
      tagsB.push('#큰면3색');
      parts.push(`<b>큰 면에 색이 셋 (${pt('structure', -2, '큰 면에 유채색 3가지', 'B')})</b> ${chromatic.map(nameOf).join(' · ')}처럼 넓은 면에 색이 세 가지나 있습니다. 명도 차이가 작은 톤 배색에서는 색끼리 뭉개져 흐릿해지기 쉽습니다.`);
    }

    // ③ 톤 단계 (+5 / +2, 순수 원톤은 위에서 구조 반영)
    if (!pureMono) {
      if (near.length) parts.push(`<b>근접색 (±0점)</b> 맞닿은 면의 색차가 ${near.map(r => r.d).join(', ')}로 같은 색도 다른 색도 아닙니다. 감점은 ② 인접 경계에서 한 번만 적용합니다.`);
      else if (hasStep && !hasFlat) parts.push(`<b>톤 단계 (${pt('structure', 5, '톤 단계', 'B')})</b> 맞닿은 면끼리 색차 ${rel.map(r => r.d).join(' · ')}로, 같은 깊이 안에서 명도나 색상이 한 단계씩 또렷이 달라집니다.`);
      else if (hasStep) parts.push(`<b>부분 톤 단계 (${pt('structure', 2, '부분 톤 단계', 'B')})</b> 맞닿은 면 중 일부(색차 ${rel.map(r => r.d).join(' · ')})는 단계가 생기지만, 나머지는 같은 계열에서 명도 차이 5 미만으로 평탄합니다.`);
      else if (rel.some(r => r.kind === 'flat')) parts.push(`<b>명도 평탄 (±0점)</b> 같은 계열인데 명도가 거의 같아(차이 5 미만) 톤의 단계가 생기지 않습니다.`);
    }

    // ④ 깊이 / 라이트 뉴트럴 톤온톤 (색이 이미 조화를 이룰 때만: '어둡고 탁함' 자체는 가점이 아님)
    const lightNeutral = i => i.lightness >= 60 && ['mono', 'earth'].includes(i.tone) && i.chroma <= 28;
    const deepPts = Math.round(3 * deepWeight);
    if (deepPts > 0 && !near.length && hueHarmony) {
      tagsB.push('#2026딥톤');
      parts.push(`<b>2026 F/W 딥 톤 (${pt('structure', deepPts, deepWeight >= 1 ? '딥 톤' : '세미 딥 톤', 'B')})</b> 큰 색 면의 최대 명도가 ${maxMajL}로 깊이감이 있으며 ${hasStep ? '명도 단계가' : '색의 통일이'} 분명합니다.`);
    } else if (major.length >= 2 && major.every(lightNeutral) && !near.length && noUnderClash) {
      tagsB.push('#윈터화이트');
      parts.push(`<b>윈터 화이트 / 라이트 뉴트럴 톤온톤 (${pt('structure', 4, '라이트 뉴트럴 톤온톤', 'B')})</b> 크림·오프화이트·베이지·카멜·라이트 그레이(명도 60 이상)로만 엮은 타임리스 콰이어트 럭셔리 배색입니다.`);
    }

    // ⑤ 2026 F/W 키 컬러 팔레트 (+2 / +1)
    const keyFamily = i => (i.tone === 'mono' && i.lightness < 20 ? '블랙'
      : i.tone === 'earth' && i.lightness < 35 && i.hue < 90 ? '딥 초콜릿 브라운'
      : i.tone === 'mono' && i.lightness >= 20 && i.lightness <= 46 ? '차콜'
      : isOlive(i) ? '올리브'
      : i.tone === 'burgundy' ? '버건디'
      : isCool(i) && i.hue < 255 && i.lightness <= 46 && !isDenim(i) ? '페트롤·틸'
      : i.tone === 'navy' ? '네이비' : null);
    let keys = [...new Set(major.map(keyFamily).filter(Boolean))];
    if (keys.includes('네이비') && !keys.includes('블랙')) keys = keys.filter(k => k !== '네이비');
    const allKey = major.every(i => keys.includes(keyFamily(i)));
    if (keys.length >= 2 && !near.length && hueHarmony) {
      const n = allKey ? 2 : 1;
      tagsB.push('#2026키컬러');
      parts.push(`<b>2026 F/W 키 컬러 팔레트 (${pt('structure', n, allKey ? '2026 키 컬러 팔레트' : '2026 키 컬러 일부', 'B')})</b> ${keys.join(' × ')}. 시즌 감각을 더하는 정도로만 소폭 반영합니다.`);
    }

    // ⑥ 딥 톤 결을 깨는 고채도 밝은 칼라 체크 (-3, 클래식 삭스블루 셔츠 계열은 예외)
    if (mode === 'layered' && allDeep && shirt.lightness >= 70 && shirt.chroma >= 20 && !(shirt.tone === 'blue' && shirt.chroma <= 26)) {
      tagsB.push('#칼라결이탈');
      parts.push(`<b>딥 톤 결을 깨는 고채도 칼라 (${pt('structure', -3, '딥 톤 결을 깨는 고채도 칼라', 'B')})</b> 큰 면은 모두 깊은 저대비 딥 톤인데, 목 위로 튀어나온 ${hN}(명도 ${shirt.lightness}, 채도 ${shirt.chroma})의 강한 유채색이 차분한 결을 흔듭니다(화이트·그레이·클래식 삭스블루 칼라는 자연스럽게 어울립니다).`);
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
