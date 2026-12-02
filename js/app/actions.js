import { CATEGORIES } from '../../data/wardrobe.js';
import { pickBestRandom } from '../recommend.js';
import { items, state, locks, ui, getItem, firstReal, currentCombo } from './state.js';
import { renderAll } from './render.js';

// ============================================================================
// 사용자 조작 액션 — 상태를 바꾼 뒤 renderAll()로 화면을 다시 그립니다
// ============================================================================
export function selectItem(category, id) {
  clearTimeout(ui.noteTimer);
  if (category === 'sweat' && getItem(id).none && getItem(state.shirt).none) {
    state.shirt = firstReal('shirt').id;
  } else if (category === 'shirt' && getItem(id).none && getItem(state.sweat).none) {
    state.sweat = firstReal('sweat').id;
  }
  state[category] = id;
  renderAll();
}

export function toggleLock(cat) {
  clearTimeout(ui.noteTimer);
  locks[cat] = !locks[cat];
  renderAll();
}

export function applyPick(idx) {
  const c = ui.picks[idx];
  if (!c) return;
  clearTimeout(ui.noteTimer);
  state.outer = c.o.id;
  state.sweat = c.sw.id;
  state.shirt = c.sh.id;
  state.bottom = c.b.id;
  state.shoes = c.f.id;
  renderAll();
}

function showRandomNote(msg) {
  const el = document.getElementById('comboSummaryText');
  if (!el) return;
  el.textContent = msg;
  clearTimeout(ui.noteTimer);
  ui.noteTimer = setTimeout(renderAll, 3500);
}

export function recommendBestRandom() {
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
  state.shoes = pick.f.id;
  renderAll();

  const fixed = CATEGORIES.filter(c => locks[c]).length;
  showRandomNote(fallback
    ? `🔒 고정 조건에선 S 이상이 없어, 가장 나은 조합 중에서 골랐어요 (${pick.total}점)`
    : `🎲 S 이상 ${poolCount}가지 중에서 골랐어요${fixed ? ` · 🔒 ${fixed}가지 고정` : ''} (${pick.total}점)`);
}
