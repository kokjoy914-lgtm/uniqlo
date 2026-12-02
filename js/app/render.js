import { CATEGORIES } from '../../data/wardrobe.js';
import { swatchBackground, shoeName } from '../color.js';
import { SCORE_RULES, evaluateOutfit } from '../scoring.js';
import { finalGrade, rankText, lookKey, comboLabel, comboReason, getTopPicks } from '../recommend.js';
import { outfitSvg } from '../figure.js';
import { wardrobe, items, state, locks, ui, getItem, currentCombo } from './state.js';
import { learningCardsHtml } from './report.js';

// ============================================================================
// 렌더링 도우미
// ============================================================================
export function gradeTheme(grade) {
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
export function renderDataStatus() {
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
  box.innerHTML = `<div class="font-extrabold">⚠️ data/wardrobe.js 데이터 확인 필요</div>`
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
      const fg = finalGrade(items, c.total);
      const gt = gradeTheme(fg.grade);
      const dots = [c.o, c.sw, c.sh, c.b, c.f]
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
export function renderAll() {
  const byCat = c => items.filter(i => i.category === c);
  CATEGORIES.forEach(c => {
    document.getElementById(c + 'Container').innerHTML = byCat(c)
      .map(item => createChipHtml(item, state[c] === item.id))
      .join('');
  });

  const cur = {};
  CATEGORIES.forEach(c => { cur[c] = getItem(state[c]) || byCat(c)[0]; });
  const { outer: curOuter, sweat: curSweat, shirt: curShirt, bottom: curBottom, shoes: curShoes } = cur;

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
  document.getElementById('selectedShoesLabel').textContent = curShoes.none ? '배색 제외' : curShoes.short;

  const activeItems = [curOuter, curSweat, curShirt, curBottom, curShoes].filter(i => !i.none);
  document.getElementById('palettePreview').innerHTML = activeItems.map(i =>
    `<div class="w-7 h-7 rounded-full border-2 border-slate-900 shadow" style="background:${swatchBackground(i)}"></div>`
  ).join('');
  document.getElementById('comboSummaryText').textContent = activeItems
    .map(i => (i.category === 'shoes' ? shoeName(i) : i.short))
    .join(' + ');

  const res = evaluateOutfit(curOuter, curSweat, curShirt, curBottom, curShoes);
  const fg = finalGrade(items, res.total);
  const rank = rankText(items, res.total);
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

  document.getElementById('learningCards').innerHTML = learningCardsHtml(res, fg, rank, cur);

  document.getElementById('figureBox').innerHTML = outfitSvg(curOuter, curSweat, curShirt, curBottom, curShoes);
  renderTopPicks();
}
