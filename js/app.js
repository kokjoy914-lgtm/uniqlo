// ============================================================================
// 앱 진입점 — 클릭 이벤트 연결 & 시작
//   app/state.js    옷장 목록·선택 상태·고정 상태
//   app/actions.js  옷 선택·고정·추천 적용·🎲 랜덤 추천
//   app/render.js   화면 그리기 (옷 칩·점수판·오늘의 추천)
//   app/report.js   채점 설명 카드 (한눈에 보기·한 벌 바꾸기·자세한 근거)
// ============================================================================
import { normalizeState } from './app/state.js';
import { selectItem, toggleLock, applyPick, recommendBestRandom } from './app/actions.js';
import { renderDataStatus, renderAll } from './app/render.js';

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
