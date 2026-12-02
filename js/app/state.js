import { CATEGORIES, DEFAULT_STATE, WARDROBE_ITEMS } from '../../data/wardrobe.js';
import { buildWardrobe } from '../color.js';

// ============================================================================
// 앱 상태 — 옷장 목록, 현재 선택(state), 고정(locks), 화면 임시값(ui)
// ============================================================================
export const wardrobe = buildWardrobe(WARDROBE_ITEMS);
export const items = wardrobe.items;
export const state = { ...DEFAULT_STATE };
export const locks = { outer: false, sweat: false, shirt: false, bottom: false, shoes: false };

// 다른 파일에서 바꿔 쓰는 값은 객체 속성으로 둡니다 (picks: 오늘의 추천 목록, noteTimer: 🎲 안내 문구 타이머)
export const ui = { picks: [], noteTimer: null };

export const CAT_KO = { outer: '아우터', sweat: '스웨트', shirt: '셔츠', bottom: '하의', shoes: '신발' };

export function getItem(id) {
  return items.find(i => i.id === id);
}

export function firstReal(category) {
  return items.find(i => i.category === category && !i.none);
}

export function currentCombo() {
  return {
    o: getItem(state.outer),
    sw: getItem(state.sweat),
    sh: getItem(state.shirt),
    b: getItem(state.bottom),
    f: getItem(state.shoes)
  };
}

export function normalizeState() {
  CATEGORIES.forEach(c => {
    if (!getItem(state[c])) state[c] = (firstReal(c) || items.find(i => i.category === c)).id;
  });
  if (getItem(state.sweat).none && getItem(state.shirt).none) {
    state.shirt = firstReal('shirt').id;
  }
}
