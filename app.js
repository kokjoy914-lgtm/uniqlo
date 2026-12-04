import { CATEGORIES, DEFAULT_STATE, WARDROBE_ITEMS } from './wardrobe.js';
import { buildWardrobe, P, J, swatchBackground, shoeName } from './color.js';
import { SCORE_RULES } from './rules.js';
import { evaluateOutfit } from './scoring.js';
import {
  bestSwaps,
  shoeHints,
  tierOf,
  finalGrade,
  rankText,
  lookKey,
  comboLabel,
  comboReason,
  getTopPicks,
  pickBestRandom
} from './recommend.js';
import { outfitSvg } from './figure.js?v=20261204a';

// ============================================================================
// 화면 동작 (index.html이 불러오는 유일한 스크립트)
//
//   이 파일의 순서
//     1. 앱 상태            옷장 목록·선택 상태(state)·고정(locks)
//     2. 채점 해설          요약·한 벌 바꾸기·신발 색·자세한 근거
//     3. 화면 그리기         그림·점수·옷 고르기·추천 (renderAll)
//     4. 버튼 동작          옷 선택·고정·추천 적용·랜덤 추천
//     5. 클릭 연결 & 시작
// ============================================================================

// ============================================================================
// 앱 상태 — 옷장 목록, 현재 선택(state), 고정(locks), 화면 임시값(ui)
// ============================================================================
const wardrobe = buildWardrobe(WARDROBE_ITEMS);
const items = wardrobe.items;
const state = { ...DEFAULT_STATE };
const locks = { outer: false, sweat: false, shirt: false, bottom: false };

// 다른 파일에서 바꿔 쓰는 값은 객체 속성으로 둡니다 (picks: 오늘의 추천 목록, noteTimer: 추천 안내 문구 타이머)
const ui = { picks: [], noteTimer: null };

const CAT_KO = { outer: '아우터', sweat: '스웨트', shirt: '셔츠', bottom: '하의' };

function getItem(id) {
  return items.find(i => i.id === id);
}

function firstReal(category) {
  return items.find(i => i.category === category && !i.none);
}

function currentCombo() {
  return {
    o: getItem(state.outer),
    sw: getItem(state.sweat),
    sh: getItem(state.shirt),
    b: getItem(state.bottom)
  };
}

function normalizeState() {
  CATEGORIES.forEach(c => {
    if (!getItem(state[c])) state[c] = (firstReal(c) || items.find(i => i.category === c)).id;
  });
  if (getItem(state.sweat).none && getItem(state.shirt).none) {
    state.shirt = firstReal('shirt').id;
  }
}

// ============================================================================
// 채점 해설 (#learningCards) — 요약 · 한 벌 바꾸기 · 신발 색 · 자세한 근거
//   res: evaluateOutfit() 결과, fg: finalGrade() 결과, rank: 순위 문구, cur: 지금 입은 옷, sh: shoeHints() 결과
// ============================================================================
const nameOf = it => it.short || it.name;

function learningCardsHtml(res, fg, rank, cur, sh) {
  const M = SCORE_RULES.max;

  const ledgerLine = L => `<div class="ledger">기본 ${L.base}`
    + L.items.map(i => ` · <span class="${i.n > 0 ? 'pos' : 'neg'}">${i.label} ${i.n > 0 ? '+' : ''}${i.n}</span>`).join('')
    + ` = <b>${L.raw}점</b>${L.raw !== L.score ? ` → ${L.raw > L.max ? `상한 ${L.max}점` : `하한 ${L.min}점`} 적용` : ''}</div>`;

  const allItems = ['structure', 'edge', 'palette'].flatMap(k => res.ledger[k].items);
  const plus = allItems.filter(i => i.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
  const minus = allItems.filter(i => i.n < 0).sort((a, b) => a.n - b.n);
  const swaps = bestSwaps(items, cur, res.total);

  const swapHtml = swaps.length
    ? swaps.map(w => `<li class="swap"><span>${w.item.none
        ? `${J.eul(CAT_KO[w.cat])} 빼면`
        : `${J.eul(CAT_KO[w.cat])} <b>${nameOf(w.item)}</b>${P.ro(nameOf(w.item))} 바꾸면`} <span class="pos">${w.total}점 (+${w.total - res.total})</span></span>`
        + `<button class="btn-line" data-action="select" data-cat="${w.cat}" data-id="${w.item.id}">입어 보기</button></li>`).join('')
    : `<li>${['S+', 'S'].includes(fg.grade) ? '한 벌만 바꿔서는 더 올릴 곳이 없는 완성형 배색입니다.' : '한 벌만 바꿔서는 2점 이상 오르지 않습니다. Picks나 추천 코디를 써 보세요.'}</li>`;

  // 신발 색: 점수에는 넣지 않고 '어울리는 색 / 피할 색'만 알려 줍니다
  const dot = s => `<span class="shoe-dot" style="background:${s.hex}"></span>`;
  const shoeHtml = !sh.good.length && !sh.avoid.length
    ? ''
    : `<div class="row"><div class="eyebrow">Shoes</div><ul>`
      + sh.good.map(x => `<li>${dot(x.shoe)}<b>${x.name}</b> <span class="pos">${sh.allNeutral ? '무난' : '추천'}</span> — ${x.why || '충돌 없이 받쳐 줍니다.'}</li>`).join('')
      + sh.avoid.map(x => `<li>${dot(x.shoe)}<b>${x.name}</b> <span class="neg">피하기</span> — ${x.problem}</li>`).join('')
      + `</ul></div>`;

  return `
    <div class="row"><div class="eyebrow">Good</div><div>${plus.length ? plus.map(i => `${i.label} <span class="pos">+${i.n}</span>`).join('<br>') : '뚜렷한 가점이 없습니다'}</div></div>
    <div class="row"><div class="eyebrow">Weak</div><div>${minus.length ? minus.map(i => `${i.label} <span class="neg">${i.n}</span>`).join('<br>') : '감점이 없습니다'}</div></div>
    <div class="row"><div class="eyebrow">Swap</div><ul>${swapHtml}</ul></div>
    ${shoeHtml}
    <details class="deep">
      <summary>자세한 채점 근거<span>구조 ${res.structureScore} · 경계 ${res.edgeScore} · 팔레트 ${res.paletteScore}</span><span class="chev">›</span></summary>
      <div class="blk"><h4>배색 구조<span>${res.structureScore} / ${M.structure}</span></h4>${ledgerLine(res.ledger.structure)}<p>${res.structureLesson}</p></div>
      <div class="blk"><h4>경계 · 레이어 분리<span>${res.edgeScore} / ${M.edge}</span></h4>${ledgerLine(res.ledger.edge)}<p>${res.edgeLesson}</p></div>
      <div class="blk"><h4>팔레트 밸런스<span>${res.paletteScore} / ${M.palette}</span></h4>${ledgerLine(res.ledger.palette)}<p>${res.paletteLesson}</p></div>
    </details>
  `;
}

// ============================================================================
// 옷 고르기 — 카테고리마다 납작한 한 줄: 이름·고정(왼쪽) + 색 동그라미(오른쪽)
//   고른 옷 이름은 위쪽 범례에 나오므로 여기선 생략합니다
// ============================================================================
const CAT_EN = { outer: 'Outer', sweat: 'Sweat', shirt: 'Shirt', bottom: 'Bottom' };
const LOCK_ICON = on => `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="5.5" width="8" height="5.5" rx="1"/><path d="${on ? 'M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5' : 'M3.8 5.5V4a2.2 2.2 0 0 1 4.3-.6'}"/></svg>`;

// 아우터는 종류끼리 모아 보여 주고, 동그라미 위에 종류 이름을 묶어서 표시합니다
const KIND_ORDER = ['blazer', 'jacket', 'coat', 'blouson', 'down', 'vest'];
const KIND_KO = { blazer: '블레이저', jacket: '재킷', coat: '코트', blouson: '블루종', down: '다운 패딩', vest: '베스트' };
const kindOf = i => (i.none ? '' : (i.style || 'jacket'));
const kindRank = i => (i.none ? -1 : KIND_ORDER.indexOf(kindOf(i)) + 1 || 99);

const COLS = 8;   // 한 줄 동그라미 칸 수 (index.html .dots와 같음)

// 같은 종류끼리 덩어리로 묶고, 8칸을 넘으면 덩어리가 끊기지 않게 다음 줄로 넘깁니다
function kindLines(list) {
  const runs = [];
  list.forEach(i => {
    const k = kindOf(i);
    const last = runs[runs.length - 1];
    if (last && last.k === k) last.items.push(i);
    else runs.push({ k, items: [i] });
  });
  const lines = [[]];
  runs.forEach(r => {
    const line = lines[lines.length - 1];
    const used = line.reduce((n, x) => n + x.items.length, 0);
    if (used && used + r.items.length > COLS) lines.push([r]);
    else line.push(r);
  });
  return lines;
}

const dotHtml = (c, i) => {
  const label = i.none ? '입지 않음' : `${i.code} ${i.short}`;
  return `<button class="dot${i.none ? ' none' : ''}${state[c] === i.id ? ' on' : ''}" data-action="select" data-cat="${c}" data-id="${i.id}" title="${label}" aria-label="${label}" style="background:${swatchBackground(i)}"></button>`;
};

function pickersHtml() {
  return CATEGORIES.map(c => {
    const list = items.filter(i => i.category === c);
    let body;
    if (c === 'outer') {
      list.sort((x, y) => kindRank(x) - kindRank(y));
      body = kindLines(list).map(line =>
        `<div class="kinds">${line.map(r => `<span class="${r.k ? '' : 'blank'}" style="grid-column: span ${r.items.length}">${KIND_KO[r.k] || ''}</span>`).join('')}</div>`
        + `<div class="dots">${line.flatMap(r => r.items).map(i => dotHtml(c, i)).join('')}</div>`
      ).join('');
    } else {
      body = `<div class="dots">${list.map(i => dotHtml(c, i)).join('')}</div>`;
    }
    const lockLabel = `${CAT_KO[c]} ${locks[c] ? '고정 풀기' : '고정하기'}`;
    return `<div class="pick">
      <div class="pick-head">
        <span class="eyebrow">${CAT_EN[c]}</span>
        <button class="lock${locks[c] ? ' on' : ''}" data-action="lock" data-cat="${c}" aria-pressed="${locks[c]}" aria-label="${lockLabel}" title="${lockLabel}">${LOCK_ICON(locks[c])}</button>
      </div>
      <div class="board">${body}</div>
    </div>`;
  }).join('');
}

// ============================================================================
// 옷장 데이터 입력 오류 경고 (시작할 때 한 번)
// ============================================================================
function renderDataStatus() {
  const box = document.getElementById('dataWarningBox');
  if (!box || !wardrobe.warnings.length) return;
  box.innerHTML = `<b>wardrobe.js 데이터 확인 필요</b><br>` + wardrobe.warnings.join('<br>');
}

// ============================================================================
// 오늘의 추천 (Picks)
// ============================================================================
function renderTopPicks() {
  const { picks, fallback } = getTopPicks(items, state, locks, 5);
  ui.picks = picks;
  const curKey = lookKey(currentCombo());

  document.getElementById('topPicksNote').textContent = !picks.length
    ? ''
    : (fallback ? '고정 조건에선 S 이상이 없어 가장 나은 3개' : `S 이상 ${picks.length}가지`);

  document.getElementById('topPicks').innerHTML = picks.length
    ? picks.map((c, i) => {
      const fg = finalGrade(items, c.total, tierOf(c.o));
      const stack = [c.o, c.sw, c.sh, c.b].filter(x => !x.none)
        .map(x => `<span style="background:${swatchBackground(x)}"></span>`).join('');
      const on = lookKey(c) === curKey;
      return `<li>
          <div class="stack">${stack}</div>
          <div><div class="t">${comboLabel(c)}</div><div class="r">${comboReason(c)}</div></div>
          <div class="end"><span class="g">${fg.grade}</span><button class="btn-line" data-action="apply-pick" data-idx="${i}"${on ? ' disabled' : ''}>${on ? '착용 중' : '입어 보기'}</button></div>
        </li>`;
    }).join('')
    : '<li class="empty">고정한 조건으로는 만들 수 있는 코디가 없어요. 고정을 하나 풀어 주세요.</li>';
}

// ============================================================================
// 전체 화면 다시 그리기: 그림·점수 → 범례 → 옷 고르기 → 해설 → 추천
// ============================================================================
function renderAll() {
  const cur = {};
  CATEGORIES.forEach(c => { cur[c] = getItem(state[c]) || items.find(i => i.category === c); });
  const { outer: curOuter, sweat: curSweat, shirt: curShirt, bottom: curBottom } = cur;

  const res = evaluateOutfit(curOuter, curSweat, curShirt, curBottom);
  const fg = finalGrade(items, res.total, tierOf(curOuter));
  const rank = rankText(items, res.total, tierOf(curOuter));

  // 신발 색: 점수에는 넣지 않고, 해설과 그림(1순위 추천 신발 색)에만 씁니다
  const shoeTip = shoeHints(items, cur);
  const tipShoe = shoeTip.good.length ? shoeTip.good[0].shoe : null;

  document.getElementById('figureBox').innerHTML = outfitSvg(curOuter, curSweat, curShirt, curBottom, tipShoe, { legend: false });
  document.getElementById('totalScore').textContent = res.total;
  const gb = document.getElementById('gradeBadge');
  gb.textContent = fg.grade;
  gb.className = 'grade' + (['S+', 'S'].includes(fg.grade) ? ' top' : '');
  document.getElementById('wearingTypeBadge').textContent = res.colorTrack === 'A' ? '대비 트랙' : '톤 트랙';
  document.getElementById('rankBadge').textContent = rank;
  document.getElementById('moodTitle').textContent = fg.mood;

  // 범례: 위에서 아래로 보이는 옷 + 추천 신발
  const rows = [
    !curOuter.none && [curOuter, 'Outer'],
    !curSweat.none && [curSweat, 'Sweat'],
    !curShirt.none && [curShirt, curSweat.none ? 'Shirt' : 'Collar'],
    [curBottom, 'Bottom']
  ].filter(Boolean).map(([it, tag]) =>
    `<li><span class="sw" style="background:${swatchBackground(it)}"></span><span class="nm"><span class="tx"><b>${it.short}</b><small>${it.code}</small></span><em>${tag}</em></span></li>`);
  if (tipShoe) rows.push(`<li class="shoe"><span class="sw" style="background:${tipShoe.hex}"></span><span class="nm"><b>${shoeName(tipShoe)}</b><em>Shoes</em></span></li>`);
  document.getElementById('legend').innerHTML = rows.join('');

  document.getElementById('pickers').innerHTML = pickersHtml();

  const M = SCORE_RULES.max;
  [
    ['Structure', res.structureScore, M.structure],
    ['Edge', res.edgeScore, M.edge],
    ['Palette', res.paletteScore, M.palette]
  ].forEach(([k, v, m]) => {
    document.getElementById('score' + k).textContent = v;
    document.getElementById('bar' + k).style.width = `${(v / m) * 100}%`;
  });

  document.getElementById('toneTags').innerHTML = res.tags.slice(0, 3).map(t => `<span>${t.replace(/^#/, '')}</span>`).join('');
  document.getElementById('learningCards').innerHTML = learningCardsHtml(res, fg, rank, cur, shoeTip);
  renderTopPicks();
}

// ============================================================================
// 사용자 조작 액션 — 상태를 바꾼 뒤 renderAll()로 화면을 다시 그립니다
// ============================================================================
function clearNote() {
  clearTimeout(ui.noteTimer);
  document.getElementById('noteText').textContent = '';
}

function selectItem(category, id) {
  clearNote();
  if (category === 'sweat' && getItem(id).none && getItem(state.shirt).none) {
    state.shirt = firstReal('shirt').id;
  } else if (category === 'shirt' && getItem(id).none && getItem(state.sweat).none) {
    state.sweat = firstReal('sweat').id;
  }
  state[category] = id;
  renderAll();
}

function toggleLock(cat) {
  clearNote();
  locks[cat] = !locks[cat];
  renderAll();
}

function applyPick(idx) {
  const c = ui.picks[idx];
  if (!c) return;
  clearNote();
  state.outer = c.o.id;
  state.sweat = c.sw.id;
  state.shirt = c.sh.id;
  state.bottom = c.b.id;
  renderAll();
}

function showRandomNote(msg) {
  const el = document.getElementById('noteText');
  el.textContent = msg;
  clearTimeout(ui.noteTimer);
  ui.noteTimer = setTimeout(() => { el.textContent = ''; }, 3500);
}

function recommendBestRandom() {
  const result = pickBestRandom(items, state, locks, currentCombo());
  if (!result) {
    showRandomNote('고정한 조건으로는 만들 수 있는 코디가 없어요. 고정을 하나 풀어 주세요.');
    return;
  }
  const { pick, poolCount, fallback } = result;
  state.outer = pick.o.id;
  state.sweat = pick.sw.id;
  state.shirt = pick.sh.id;
  state.bottom = pick.b.id;
  renderAll();

  const fixed = CATEGORIES.filter(c => locks[c]).length;
  showRandomNote(fallback
    ? `고정 조건에선 S 이상이 없어, 가장 나은 조합 중에서 골랐어요 (${pick.total}점)`
    : `S 이상 ${poolCount}가지 중에서 골랐어요${fixed ? ` · ${fixed}가지 고정` : ''} (${pick.total}점)`);
}

// ============================================================================
// 클릭 연결 & 시작
// ============================================================================
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'random') recommendBestRandom();
  else if (action === 'select') selectItem(btn.dataset.cat, btn.dataset.id);
  else if (action === 'lock') toggleLock(btn.dataset.cat);
  else if (action === 'apply-pick') applyPick(Number(btn.dataset.idx));
});

window.addEventListener('DOMContentLoaded', () => {
  normalizeState();
  renderDataStatus();
  renderAll();
});
