import { CATEGORIES, DEFAULT_STATE, WARDROBE_ITEMS } from './wardrobe.js';
import { buildWardrobe, P, J, swatchBackground } from './color.js';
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
import { outfitSvg } from './figure.js';

// ============================================================================
// 화면 동작 (index.html이 불러오는 유일한 스크립트)
//
//   이 파일의 순서
//     1. 앱 상태            옷장 목록·선택 상태(state)·고정(locks)
//     2. 채점 설명 카드      한눈에 보기·한 벌 바꾸기·👟 신발 색 단서·자세한 근거
//     3. 화면 그리기         옷 칩·점수판·오늘의 추천 (renderAll)
//     4. 버튼 동작          옷 선택·고정·추천 적용·🎲 랜덤 추천
//     5. 클릭 연결 & 시작
// ============================================================================

// ============================================================================
// 앱 상태 — 옷장 목록, 현재 선택(state), 고정(locks), 화면 임시값(ui)
// ============================================================================
const wardrobe = buildWardrobe(WARDROBE_ITEMS);
const items = wardrobe.items;
const state = { ...DEFAULT_STATE };
const locks = { outer: false, sweat: false, shirt: false, bottom: false };

// 다른 파일에서 바꿔 쓰는 값은 객체 속성으로 둡니다 (picks: 오늘의 추천 목록, noteTimer: 🎲 안내 문구 타이머)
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
// 채점 설명 카드 (#learningCards) — 한눈에 보기 · 한 벌 바꾸기 · 👟 신발 색 단서 · 자세한 채점 근거
//   res: evaluateOutfit() 결과, fg: finalGrade() 결과, rank: 순위 문구, cur: 지금 입은 옷 {outer, sweat, ...}
// ============================================================================
function learningCardsHtml(res, fg, rank, cur, sh) {
  const M = SCORE_RULES.max;

  const ledgerLine = L => `<div class="text-[10px] text-slate-500 mb-1.5 leading-relaxed">기본 ${L.base}`
    + L.items.map(i => ` · <span class="font-bold ${i.n > 0 ? 'text-emerald-700' : 'text-rose-700'}">${i.label} ${i.n > 0 ? '+' : ''}${i.n}</span>`).join('')
    + ` = <b class="text-slate-700">${L.raw}점</b>${L.raw !== L.score ? ` → ${L.raw > L.max ? `상한 ${L.max}점` : `하한 ${L.min}점`} 적용` : ''}</div>`;

  const allItems = ['structure', 'edge', 'palette'].flatMap(k => res.ledger[k].items);
  const plus = allItems.filter(i => i.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
  const minus = allItems.filter(i => i.n < 0).sort((a, b) => a.n - b.n);
  const swaps = bestSwaps(items, cur, res.total);

  const swapHtml = swaps.length
    ? swaps.map(w => `<li class="flex items-center justify-between gap-2"><span>${w.item.none ? `${J.eul(CAT_KO[w.cat])} 빼면` : `${J.eul(CAT_KO[w.cat])} <b>${w.item.short || w.item.name}</b>${P.ro(w.item.short || w.item.name)} 바꾸면`} <b class="text-emerald-700">${w.total}점 (+${w.total - res.total})</b></span><button data-action="select" data-cat="${w.cat}" data-id="${w.item.id}" class="flex-shrink-0 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">입어 보기</button></li>`).join('')
    : `<li>${['S+', 'S'].includes(fg.grade) ? '한 벌만 바꿔서는 더 올릴 곳이 없는 완성형 배색입니다.' : '한 벌만 바꿔서는 2점 이상 오르지 않습니다. 위의 오늘의 추천이나 🎲 추천 코디를 써 보세요.'}</li>`;

  // 👟 신발 색 단서: 점수에는 넣지 않고 '어울리는 색 / 피할 색'만 알려 줍니다
  const dot = s => `<span class="inline-block w-2.5 h-2.5 rounded-full border border-black/20 align-middle mr-1" style="background:${s.hex}"></span>`;
  const shoeHtml = !sh.good.length && !sh.avoid.length
    ? ''
    : `<div class="pt-2 mt-1 border-t border-slate-100"><b class="text-slate-900">👟 신발 색 단서</b> <span class="text-[10px] text-slate-400">(점수 미반영)</span><ul class="mt-1 space-y-1">`
      + sh.good.map(x => `<li>${dot(x.shoe)}<b>${x.name}</b> ${sh.allNeutral ? '무난' : '추천'} — <span class="text-slate-600">${x.why || '충돌 없이 받쳐 줍니다.'}</span></li>`).join('')
      + sh.avoid.map(x => `<li>${dot(x.shoe)}<b>${x.name}</b> <span class="text-rose-700">피하기</span> — <span class="text-slate-600">${x.problem}</span></li>`).join('')
      + `</ul></div>`;

  return `
    <div class="p-3 rounded-xl bg-white border border-slate-300 text-slate-800">
      <div class="font-extrabold text-slate-900 mb-1.5">🧭 한눈에 보기 — ${res.total}점 · ${fg.grade} · ${rank}</div>
      <div class="text-[11px] leading-relaxed space-y-1">
        <div><b class="text-emerald-700">잘된 점</b> ${plus.length ? plus.map(i => `${i.label} +${i.n}`).join(' · ') : '뚜렷한 가점이 없습니다'}</div>
        <div><b class="text-rose-700">아쉬운 점</b> ${minus.length ? minus.map(i => `${i.label} ${i.n}`).join(' · ') : '감점이 없습니다'}</div>
        <div class="pt-1"><b class="text-slate-900">한 벌만 바꾼다면</b><ul class="mt-1 space-y-1">${swapHtml}</ul></div>
        ${shoeHtml}
      </div>
    </div>
    <details class="group">
      <summary class="cursor-pointer list-none text-[11px] font-bold text-slate-500 py-1">▸ 자세한 채점 근거 보기 <span class="font-normal">(구조 ${res.structureScore} · 경계 ${res.edgeScore} · 팔레트 ${res.paletteScore})</span></summary>
      <div class="space-y-3 mt-2">
        <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-slate-800">
          <div class="font-extrabold text-indigo-900 mb-1">🎨 1. 메인 배색 구조 — ${res.structureScore} / ${M.structure}</div>
          ${ledgerLine(res.ledger.structure)}
          <p>${res.structureLesson}</p>
        </div>
        <div class="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100 text-slate-800">
          <div class="font-extrabold text-emerald-900 mb-1">🧱 2. 인접 경계 &amp; 레이어 색 분리 — ${res.edgeScore} / ${M.edge}</div>
          ${ledgerLine(res.ledger.edge)}
          <p>${res.edgeLesson}</p>
        </div>
        <div class="p-3 rounded-xl bg-amber-50/60 border border-amber-100 text-slate-800">
          <div class="font-extrabold text-amber-900 mb-1">🖌️ 3. 팔레트 밸런스 &amp; 완성도 — ${res.paletteScore} / ${M.palette}</div>
          ${ledgerLine(res.ledger.palette)}
          <p>${res.paletteLesson}</p>
        </div>
      </div>
    </details>
  `;
}

// ============================================================================
// 렌더링 도우미
// ============================================================================
function gradeTheme(grade) {
  if (grade === 'S+') return { badge: 'bg-emerald-400 text-slate-900', score: 'text-emerald-400' };
  if (grade === 'S')  return { badge: 'bg-amber-400 text-slate-900',   score: 'text-amber-400' };
  if (grade === 'A')  return { badge: 'bg-sky-400 text-slate-900',     score: 'text-sky-400' };
  if (grade === 'B')  return { badge: 'bg-slate-300 text-slate-900',   score: 'text-slate-200' };
  return { badge: 'bg-rose-400 text-slate-900', score: 'text-rose-400' };
}

function createChipHtml(item, isSelected) {
  return `
    <button data-action="select" data-cat="${item.category}" data-id="${item.id}" class="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 bg-white text-left transition ${isSelected ? 'chip-active' : 'hover:bg-slate-50'}">
      <span class="w-6 h-6 rounded-full border border-black/15 flex-shrink-0 shadow-inner" style="background:${swatchBackground(item)}"></span>
      <div class="min-w-0 flex-1">
        <div class="text-[11px] font-extrabold truncate">${item.code}</div>
        <div class="text-[11px] text-slate-500 sub-text truncate">${item.short}</div>
      </div>
    </button>
  `;
}

// ============================================================================
// 옷장 데이터 상태 배지 & 입력 오류 경고 (시작할 때 한 번)
// ============================================================================
function renderDataStatus() {
  const realCount = items.filter(i => !i.none).length;
  const badge = document.getElementById('dataSourceBadge');
  if (badge) badge.textContent = `내 옷장 ${realCount}벌 · 클래식 + 2026 F/W`;

  const box = document.getElementById('dataWarningBox');
  if (!box) return;
  if (!wardrobe.warnings.length) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `<div class="font-extrabold">⚠️ wardrobe.js 데이터 확인 필요</div>`
    + wardrobe.warnings.map(m => `<div>${m}</div>`).join('');
}

// ============================================================================
// 오늘의 추천 목록
// ============================================================================
function renderTopPicks() {
  const { picks, fallback } = getTopPicks(items, state, locks, 5);
  ui.picks = picks;
  const curKey = lookKey(currentCombo());

  document.getElementById('topPicksNote').textContent = !picks.length
    ? ''
    : (fallback ? '고정 조건에선 S 이상이 없어 가장 나은 3개' : `${picks.length}가지`);

  document.getElementById('topPicks').innerHTML = picks.length
    ? picks.map((c, i) => {
      const fg = finalGrade(items, c.total, tierOf(c.o));
      const gt = gradeTheme(fg.grade);
      const dots = [c.o, c.sw, c.sh, c.b]
        .filter(x => !x.none)
        .map(x => `<span class="w-4 h-4 rounded-full border border-black/20" style="background:${swatchBackground(x)}"></span>`)
        .join('');
      const on = lookKey(c) === curKey;
      return `<li class="flex items-center gap-2 p-2 rounded-xl border ${on ? 'border-slate-900 bg-slate-50' : 'border-slate-200'}">
          <div class="flex -space-x-1 flex-shrink-0">${dots}</div>
          <div class="min-w-0 flex-1">
            <div class="text-[11px] font-extrabold text-slate-800 leading-snug">${comboLabel(c)}</div>
            <div class="text-[10px] text-slate-500 leading-snug mt-0.5">${comboReason(c)}</div>
          </div>
          <span class="px-1.5 py-0.5 text-[10px] font-black rounded ${gt.badge}">${fg.grade}</span>
          <button data-action="apply-pick" data-idx="${i}" class="flex-shrink-0 px-2 py-1 rounded-md ${on ? 'bg-slate-300 text-slate-600' : 'bg-slate-900 text-white'} text-[10px] font-bold">${on ? '입는 중' : '입어 보기'}</button>
        </li>`;
    }).join('')
    : '<li class="text-[11px] text-slate-500">고정한 조건으로는 만들 수 있는 코디가 없어요. 고정을 하나 풀어 주세요.</li>';
}

// ============================================================================
// 전체 화면 다시 그리기: 옷 칩 → 고정 버튼 → 선택 라벨·팔레트 → 점수판 → 설명 카드 → 일러스트 → 추천
// ============================================================================
function renderAll() {
  const byCat = c => items.filter(i => i.category === c);
  CATEGORIES.forEach(c => {
    document.getElementById(c + 'Container').innerHTML = byCat(c)
      .map(item => createChipHtml(item, state[c] === item.id))
      .join('');
    const row = document.getElementById(c + 'Container');
    const on = row.querySelector('.chip-active');
    if (on) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
  });

  const cur = {};
  CATEGORIES.forEach(c => { cur[c] = getItem(state[c]) || byCat(c)[0]; });
  const { outer: curOuter, sweat: curSweat, shirt: curShirt, bottom: curBottom } = cur;

  CATEGORIES.forEach(c => {
    const b = document.getElementById('lock_' + c);
    if (!b) return;
    b.textContent = locks[c] ? '🔒 고정됨' : '🔓 고정';
    b.className = 'ml-2 px-1.5 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap '
      + (locks[c] ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-400 border-slate-200');
  });

  document.getElementById('selectedOuterLabel').textContent = curOuter.short;
  document.getElementById('selectedSweatLabel').textContent = curSweat.none ? '착용 안 함' : `${curSweat.code} (${curSweat.name})`;
  document.getElementById('selectedShirtLabel').textContent = curShirt.none ? '착용 안 함' : `${curShirt.code} (${curShirt.name})`;
  document.getElementById('selectedBottomLabel').textContent = `${curBottom.code} (${curBottom.name})`;

  const activeItems = [curOuter, curSweat, curShirt, curBottom].filter(i => !i.none);
  document.getElementById('palettePreview').innerHTML = activeItems.map(i =>
    `<div class="w-7 h-7 rounded-full border-2 border-slate-900 shadow" style="background:${swatchBackground(i)}"></div>`
  ).join('');
  document.getElementById('comboSummaryText').textContent = activeItems
    .map(i => i.short)
    .join(' + ');

  const res = evaluateOutfit(curOuter, curSweat, curShirt, curBottom);
  const fg = finalGrade(items, res.total, tierOf(curOuter));
  const rank = rankText(items, res.total, tierOf(curOuter));
  const gt = gradeTheme(fg.grade);

  document.getElementById('totalScore').textContent = res.total;
  document.getElementById('totalScoreWrap').className = `text-2xl font-black leading-none ${gt.score}`;
  const gb = document.getElementById('gradeBadge');
  gb.textContent = fg.grade;
  gb.className = `px-1.5 py-0.5 text-[11px] font-black rounded ${gt.badge}`;
  document.getElementById('wearingTypeBadge').textContent = res.colorTrack === 'A' ? '대비 트랙' : '톤 트랙';
  document.getElementById('rankBadge').textContent = rank;
  document.getElementById('moodTitle').textContent = fg.mood;

  const M = SCORE_RULES.max;
  [
    ['Structure', res.structureScore, M.structure],
    ['Edge', res.edgeScore, M.edge],
    ['Palette', res.paletteScore, M.palette]
  ].forEach(([k, v, m]) => {
    document.getElementById('score' + k).textContent = `${v} / ${m}`;
    document.getElementById('bar' + k).style.width = `${(v / m) * 100}%`;
  });

  document.getElementById('toneTags').innerHTML = res.tags.slice(0, 3).map(t =>
    `<span class="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-extrabold">${t}</span>`
  ).join('');

  // 👟 신발 색 단서: 점수에는 넣지 않고, 설명 카드와 그림(1순위 추천 신발 색)에만 씁니다
  const shoeTip = shoeHints(items, cur);
  const tipShoe = shoeTip.good.length ? shoeTip.good[0].shoe : null;

  document.getElementById('learningCards').innerHTML = learningCardsHtml(res, fg, rank, cur, shoeTip);

  document.getElementById('figureBox').innerHTML = outfitSvg(curOuter, curSweat, curShirt, curBottom, tipShoe);
  renderTopPicks();
}

// ============================================================================
// 사용자 조작 액션 — 상태를 바꾼 뒤 renderAll()로 화면을 다시 그립니다
// ============================================================================
function selectItem(category, id) {
  clearTimeout(ui.noteTimer);
  if (category === 'sweat' && getItem(id).none && getItem(state.shirt).none) {
    state.shirt = firstReal('shirt').id;
  } else if (category === 'shirt' && getItem(id).none && getItem(state.sweat).none) {
    state.sweat = firstReal('sweat').id;
  }
  state[category] = id;
  renderAll();
}

function toggleLock(cat) {
  clearTimeout(ui.noteTimer);
  locks[cat] = !locks[cat];
  renderAll();
}

function applyPick(idx) {
  const c = ui.picks[idx];
  if (!c) return;
  clearTimeout(ui.noteTimer);
  state.outer = c.o.id;
  state.sweat = c.sw.id;
  state.shirt = c.sh.id;
  state.bottom = c.b.id;
  renderAll();
}

function showRandomNote(msg) {
  const el = document.getElementById('comboSummaryText');
  if (!el) return;
  el.textContent = msg;
  clearTimeout(ui.noteTimer);
  ui.noteTimer = setTimeout(renderAll, 3500);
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
    ? `🔒 고정 조건에선 S 이상이 없어, 가장 나은 조합 중에서 골랐어요 (${pick.total}점)`
    : `🎲 S 이상 ${poolCount}가지 중에서 골랐어요${fixed ? ` · 🔒 ${fixed}가지 고정` : ''} (${pick.total}점)`);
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
