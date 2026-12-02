import { CATEGORIES } from '../data/wardrobe.js';
import { shoeName } from './color.js';
import { SCORE_RULES, evaluateOutfit } from './scoring.js';

// ============================================================================
// 옷장 전수 조합 랭킹(인플레 방지) & 추천 엔진
// ============================================================================
const RANK = { items: null, combos: [], totals: [] };
const CAT_FIELD = { outer: 'o', sweat: 'sw', shirt: 'sh', bottom: 'b', shoes: 'f' };
const RECENT_KEY = 'wardrobe_recent_picks';

export function buildRank(items) {
  const by = c => items.filter(i => i.category === c);
  const combos = [];
  by('outer').forEach(o => by('sweat').forEach(sw => by('shirt').forEach(sh => {
    if (sw.none && sh.none) return;
    by('bottom').forEach(b => by('shoes').forEach(f => {
      combos.push({ o, sw, sh, b, f, total: evaluateOutfit(o, sw, sh, b, f).total });
    }));
  })));
  combos.sort((x, y) => y.total - x.total);
  RANK.items = items;
  RANK.combos = combos;
  RANK.totals = combos.map(c => c.total);
  return RANK;
}

export function ensureRank(items) {
  if (RANK.items !== items) buildRank(items);
  return RANK;
}

// 이 점수보다 높은 조합이 옷장 전체의 몇 %인지 (같은 점수는 같은 순위)
export function topPctOf(items, total) {
  ensureRank(items);
  const t = RANK.totals;
  const n = t.length;
  if (!n) return 100;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] > total) lo = mid + 1;
    else hi = mid;
  }
  return (lo / n) * 100;
}

export function rankText(items, total) {
  const p = topPctOf(items, total);
  return p < 1 ? '옷장 상위 1% 이내' : `옷장 상위 ${Math.ceil(p)}%`;
}

// 점수 하한과 옷장 안 순위를 둘 다 넘어야 그 등급
export function finalGrade(items, total) {
  const p = topPctOf(items, total);
  for (const [min, g, maxPct, m] of SCORE_RULES.grade) {
    if (total >= min && p < maxPct) return { grade: g, mood: m };
  }
  return { grade: 'C', mood: SCORE_RULES.gradeC };
}

export const isTopGrade = (items, c) => ['S+', 'S'].includes(finalGrade(items, c.total).grade);

export const lookKey = c => `${c.o.id}|${c.sw.none ? c.sh.id : c.sw.id}|${c.b.id}`;

// 고정한 옷은 지키고, 큰 색 면(아우터·상의·하의)이 같은 조합은 가장 좋은 하나만 남깁니다.
export function topLooks(items, state, locks, limit = 0, pred = null) {
  ensureRank(items);
  const seen = new Set();
  const out = [];
  for (const c of RANK.combos) {
    if (CATEGORIES.some(cat => locks[cat] && c[CAT_FIELD[cat]].id !== state[cat])) continue;
    if (pred && !pred(c)) break;
    const k = lookKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
    if (limit && out.length >= limit) break;
  }
  return out;
}

export function comboLabel(c) {
  const top = c.sw.none
    ? c.sh.short
    : (c.sh.none ? c.sw.short : `${c.sw.short}(${c.sh.short} 칼라)`);
  return [
    c.o.none ? null : c.o.short,
    top,
    c.b.short,
    c.f.none ? null : shoeName(c.f)
  ].filter(Boolean).join(' + ');
}

export function comboReason(c) {
  const r = evaluateOutfit(c.o, c.sw, c.sh, c.b, c.f);
  return r.ledger.structure.items
    .filter(i => i.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map(i => i.label)
    .join(' · ');
}

// 추천 5개가 한 벌에 몰리지 않도록, 같은 아우터·같은 하의는 최대 2번까지만 (고정한 칸은 예외)
export function diversePicks(list, locks, limit) {
  const used = {};
  const out = [];
  for (const c of list) {
    const over = ['o', 'b'].some(f => !locks[f === 'o' ? 'outer' : 'bottom'] && (used[f + c[f].id] || 0) >= 2);
    if (over) continue;
    ['o', 'b'].forEach(f => { used[f + c[f].id] = (used[f + c[f].id] || 0) + 1; });
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

export function getTopPicks(items, state, locks, limit = 5) {
  let picks = diversePicks(topLooks(items, state, locks, 0, c => isTopGrade(items, c)), locks, limit);
  let fallback = false;
  if (!picks.length) {
    picks = topLooks(items, state, locks, 3);
    fallback = true;
  }
  return { picks, fallback };
}

// 한 벌만 바꿔서 2점 이상 오르는 상위 2개 제안
export function bestSwaps(items, cur, total) {
  const out = [];
  for (const c of CATEGORIES) {
    let best = null;
    for (const it of items.filter(i => i.category === c && i.id !== cur[c].id)) {
      const next = { ...cur, [c]: it };
      if (next.sweat.none && next.shirt.none) continue;
      const t = evaluateOutfit(next.outer, next.sweat, next.shirt, next.bottom, next.shoes).total;
      if (!best || t > best.total) best = { cat: c, item: it, total: t };
    }
    if (best && best.total - total >= 2) out.push(best);
  }
  return out.sort((a, b) => b.total - a.total).slice(0, 2);
}

// 최근 뽑은 추천 코디 기록 (로컬 스토리지)
export function recentPicks() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch (e) {
    return [];
  }
}

export function rememberPick(k) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([k, ...recentPicks().filter(x => x !== k)].slice(0, 7)));
  } catch (e) {}
}

// 🎲 추천 코디: S 이상 조합 안에서만 고르고, 최근에 고른 조합은 한동안 피합니다.
export function pickBestRandom(items, state, locks, curCombo) {
  let pool = topLooks(items, state, locks, 0, c => isTopGrade(items, c));
  let fallback = false;
  if (!pool.length) {
    pool = topLooks(items, state, locks, 3);
    fallback = true;
  }
  if (!pool.length) return null;

  const curKey = lookKey(curCombo);
  const recent = recentPicks();
  const notNow = pool.filter(c => lookKey(c) !== curKey);
  const fresh = notNow.filter(c => !recent.includes(lookKey(c)));
  const cand = fresh.length ? fresh : (notNow.length ? notNow : pool);
  const pick = cand[Math.floor(Math.random() * cand.length)];
  rememberPick(lookKey(pick));
  return { pick, poolCount: pool.length, fallback };
}
