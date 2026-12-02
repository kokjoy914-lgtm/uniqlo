import {
  isDenim,
  hueGap,
  normTone,
  labOf,
  deltaE,
  sameColor,
  sameFamily,
  tonalNeutral,
  UNDER_MAX,
  underToneClash,
  P,
  J
} from '../color.js';

// ============================================================================
// ③ 전체 팔레트 밸런스 & 완성도 (25점 | 기본 20, 4~25)
//   3색 법칙 · 밝은 뉴트럴 언더톤 · 원톤/컬러 컬럼/프레임 · 신발 하단 앵커
//   반환: { lesson: 설명 HTML, shoeLesson: 신발 판정 문구(신발을 넘겼을 때만) }
// ============================================================================
export function scorePalette(ctx, { frameWeight, isFullFrame, spread }) {
  const { outer, sweat, shirt, bottom, shoes, mode, mainTop, oN, bN, tN, fN, nameOf, clothes, visible, major, pt, tags } = ctx;
  let paletteLesson = '';

  // 3색 법칙 (네이비·블루 통합, 채도 10 미만 뉴트럴 제외, 소면적 뮤트 포인트 예외)
  const isAccentColor = i => i.tone === 'accent' || (i.chroma >= 28 && i.lightness < 70 && !isDenim(i) && i.tone !== 'burgundy');
  const accents = visible.filter(isAccentColor);
  const accentSpread = accents.length >= 2
    ? Math.max(...accents.map(x => Math.min(...accents.filter(y => y !== x).map(y => hueGap(x, y)))))
    : 0;
  const accentPen = accents.length >= 2 && accentSpread > 60 ? -4 : 0;

  const FAMILY_HUE = 20;
  const groupFamilies = list => {
    const res = [];
    list.filter(i => i.tone !== 'mono' && i.chroma >= 10).forEach(i => {
      const hit = res.filter(f => f.some(y => normTone(y.tone) === normTone(i.tone) || hueGap(i, y) <= FAMILY_HUE));
      const merged = [i].concat(...hit);
      hit.forEach(f => res.splice(res.indexOf(f), 1));
      res.push(merged);
    });
    return res;
  };
  const families = groupFamilies(visible);
  const majorFamilies = groupFamilies(major);
  const isSmallPiece = i => i === shoes || (mode === 'layered' && i === shirt);
  const thirdIsMutedAccent = families.length === 3
    && majorFamilies.length <= 2
    && families.some(f => f.every(i => isSmallPiece(i) && i.chroma <= 26));

  const familyPen = families.length >= 4 ? -4 : (families.length === 3 && !thirdIsMutedAccent) ? -2 : 0;
  const loudMajor = major.filter(i => i.chroma >= 45 && !isDenim(i));
  const loudPen = loudMajor.length ? -3 : 0;
  const famText = families.map(f => f.map(nameOf).join('·')).join(' / ');
  const countPen = Math.min(accentPen, familyPen, loudPen);

  if (countPen < 0) {
    tags.push('#색수과다');
    const also = [accentPen, familyPen, loudPen].filter(n => n < 0).length > 1
      ? ' 같은 이유의 다른 감점(포인트 과다·계열 과다·큰 면적 고채도)과 겹쳐 가장 큰 하나만 적용합니다.'
      : '';
    if (countPen === familyPen) {
      paletteLesson += `⚠️ <b>3색 법칙 초과 (${pt('palette', familyPen, `유채색 ${families.length}계열`)}):</b> 무채색·저채도(채도 10 미만)를 뺀 색이 ${families.length}개 계열(${famText})로 나뉩니다. 큰 색 면의 유채색은 두 계열 이내(네이비·블루는 한 계열)가 가장 정돈됩니다.${also}<br><br>`;
    } else if (countPen === accentPen) {
      paletteLesson += `⚠️ <b>포인트 컬러 과다 (${pt('palette', accentPen, '포인트 컬러 과다')}):</b> 채도 높은 색(${accents.map(nameOf).join(', ')})이 서로 다른 계열로 섞여 시선이 흩어집니다.${also}<br><br>`;
    } else {
      paletteLesson += `⚠️ <b>큰 면적 고채도 (${pt('palette', loudPen, '큰 면적 고채도')}):</b> ${loudMajor.map(i => `${nameOf(i)}(채도 ${i.chroma})`).join(', ')}처럼 넓은 면의 채도가 45 이상이면 전체 팔레트를 끌고 갑니다.${also}<br><br>`;
    }
  } else {
    paletteLesson += `✅ <b>색 수 정돈 (±0점):</b> 유채색 ${families.length}계열${families.length ? `(${famText})` : ''}${thirdIsMutedAccent ? ' — 큰 색 면은 2계열 이내이고 3번째 계열은 소면적 뮤트 포인트(60:30:10)라 안정적입니다.' : ' — 네이비·블루를 한 계열로 묶고 저채도(채도 10 미만)를 뉴트럴로 본 3색 법칙 안에 안정적으로 들어옵니다.'}<br><br>`;
  }

  // 밝은 뉴트럴 언더톤 충돌 (ΔE00 6~10 구간만)
  const touch = [];
  if (!outer.none) touch.push([outer, mainTop, true]);
  touch.push([mainTop, bottom, true]);
  if (mode === 'layered') {
    touch.push([sweat, shirt, false]);
    if (!outer.none) touch.push([outer, shirt, false]);
  }
  const underClash = touch.filter(([x, y]) => underToneClash(x, y)).map(([x, y, big]) => ({ x, y, big, d: deltaE(x, y) }));
  if (underClash.length) {
    const big = underClash.some(r => r.big);
    const cl = underClash.find(r => r.big) || underClash[0];
    const [cool, warm] = labOf(cl.x).b <= 0.5 ? [cl.x, cl.y] : [cl.y, cl.x];
    tags.push('#언더톤주의');
    paletteLesson += `⚠️ <b>밝은 뉴트럴 언더톤 충돌 (${pt('palette', big ? -2 : -1, '밝은 뉴트럴 언더톤 충돌')}):</b> ${nameOf(cool)}(차가운 쪽, b* ${labOf(cool).b.toFixed(1)})${P.wa(nameOf(cool))} ${nameOf(warm)}(따뜻한 쪽, b* ${labOf(warm).b.toFixed(1)})${P.ga(nameOf(warm))} 비슷한 밝기(차이 ${Math.abs(cool.lightness - warm.lightness)})에서 ΔE00 ${cl.d}만큼 어긋나, 같은 색을 맞추다 만 것처럼 보입니다. ${UNDER_MAX} 이상 벌어지면 서로 다른 두 뉴트럴로 읽혀 문제가 없습니다.<br><br>`;
  }

  // 의도된 원톤 · 컬러 컬럼 · 클래식 프레임 배색
  const innerSame = sameColor(mainTop, bottom);
  const framePts = Math.round(2 * frameWeight);
  if (innerSame) {
    const fullMono = outer.none || sameColor(outer, bottom);
    if (fullMono && tonalNeutral(bottom)) {
      tags.push('#의도된원톤');
      paletteLesson += `🟫 <b>의도된 원톤 (±0점, ①에서 반영):</b> ${J.wa(tN)} ${J.ga(bN)} ΔE00 ${deltaE(mainTop, bottom)}로 정확히 같은 뉴트럴입니다. 어정쩡하게 비슷한 것이 아니라 정확히 맞춘 한 톤이라 의도된 배색으로 읽힙니다.<br><br>`;
    } else if (!fullMono && Math.abs(outer.lightness - bottom.lightness) >= 25) {
      tags.push('#컬러컬럼');
      paletteLesson += `🏛️ <b>컬러 컬럼 (${pt('palette', 3, '컬러 컬럼')}):</b> ${J.wa(tN)} ${J.ga(bN)} 같은 색으로 목부터 발목까지 한 줄로 이어지고, 앞을 연 ${J.ga(oN)} 양옆을 명도 차 ${Math.abs(outer.lightness - bottom.lightness)}의 대비색으로 감쌉니다.<br><br>`;
    } else {
      paletteLesson += `🟫 <b>같은 색 상·하 (±0점):</b> ${J.wa(tN)} ${J.ga(bN)} 같은 색입니다. ${tonalNeutral(bottom) ? '' : '채도가 있는 색을 위아래로 맞추면 개성은 강하지만 호불호가 큽니다.'}<br><br>`;
    }
  } else if (framePts > 0) {
    if (!tags.includes('#프레임배색')) tags.push('#프레임배색');
    paletteLesson += `🖼️ <b>${isFullFrame ? '프레임 배색' : '세미 프레임 배색'} (${pt('palette', framePts, isFullFrame ? '프레임 배색' : '세미 프레임 배색')}):</b> ${J.wa(oN)} ${J.ga(bN)} 어두운 바깥 틀을 잡고 가운데 ${J.ga(tN)} 중심을 열어 주는 테일러드 프레임 구조입니다.<br><br>`;
  } else if (!outer.none && normTone(outer.tone) === normTone(bottom.tone) && Math.abs(outer.lightness - bottom.lightness) <= 12 && Math.abs(mainTop.lightness - bottom.lightness) >= 25) {
    if (!tags.includes('#프레임배색')) tags.push('#프레임배색');
    paletteLesson += `🖼️ <b>프레임 배색 (±0점):</b> ${J.wa(oN)} ${J.ga(bN)} 같은 계열로 바깥 틀을 만들고 가운데 ${J.ga(tN)} 포인트가 됩니다.<br><br>`;
  }

  // 같은 유채색 아우터·하의 (예: 블루 패딩 × 데님 '청청') — 뉴트럴 셋업(네이비·차콜·베이지)은 예외
  if (!outer.none && sameColor(outer, bottom) && !tonalNeutral(outer)) {
    tags.push('#청청주의');
    paletteLesson += `⚠️ <b>아우터·하의가 같은 유채색 (${pt('palette', -3, '아우터·하의 같은 유채색')}):</b> ${J.wa(oN)} ${J.ga(bN)} ΔE00 ${deltaE(outer, bottom)}로 거의 같은 색입니다. 소재가 다른 두 옷(나일론 패딩 × 데님 등)이 같은 유채색이면 의도된 셋업이 아니라 맞추다 만 한 벌처럼 읽힙니다. 네이비·차콜·베이지 같은 뉴트럴 셋업은 예외입니다.<br><br>`;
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
