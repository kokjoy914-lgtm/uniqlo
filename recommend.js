import { CATEGORIES } from './wardrobe.js';
import { shoeName } from './color.js';
import { SCORE_RULES } from './rules.js';
import { evaluateOutfit } from './scoring.js';

// ============================================================================
// 옷장 전수 조합 랭킹(인플레 방지) & 추천 엔진
// ============================================================================
const RANK = { items: null, combos: [], totals: [], tiers: {} };

// 등급은 같은 층 안에서 매김: 겉옷을 걸친 차림('outer')과 겉옷 없는 차림('bare')
//   큰 면이 셋인 차림은 명도 리듬·프레임을 받을 수 있어, 한 줄로 세우면 겉옷 없는 정석이 S에 닿지 못함
export const tierOf = outer => (outer && !outer.none ? 'outer' : 'bare');
export const TIER_KO = { outer: '겉옷 차림', bare: '겉옷 없는 차림' };
const CAT_FIELD = { outer: 'o', sweat: 'sw', shirt: 'sh', bottom: 'b' };
const RECENT_KEY = 'wardrobe_recent_picks';

export function buildRank(items) {
  const by = c => items.filter(i => i.category === c);
  const combos = [];
  by('outer').forEach(o => by('sweat').forEach(sw => by('shirt').forEach(sh => {
    if (sw.none && sh.none) return;
    by('bottom').forEach(b => {
      combos.push({ o, sw, sh, b, total: evaluateOutfit(o, sw, sh, b).total });
    });
  })));
  combos.sort((x, y) => y.total - x.total);
  RANK.items = items;
  RANK.combos = combos;
  RANK.totals = combos.map(c => c.total);
  RANK.tiers = {};
  for (const t of ['outer', 'bare']) RANK.tiers[t] = combos.filter(c => tierOf(c.o) === t).map(c => c.total);
  return RANK;
}

export function ensureRank(items) {
  if (RANK.items !== items) buildRank(items);
  return RANK;
}

// 이 점수보다 높은 조합이 (그 층 안에서) 몇 %인지 (같은 점수는 같은 순위). tier를 안 주면 옷장 전체 기준
export function topPctOf(items, total, tier) {
  ensureRank(items);
  const t = (tier && RANK.tiers[tier] && RANK.tiers[tier].length) ? RANK.tiers[tier] : RANK.totals;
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

// 화면에 보이는 위치 문구 — 퍼센트 대신 담백한 말로 (같은 층 안에서 어느 쪽인지만 알려 줌)
const RANK_WORDS = [
  [2, '특히 잘 맞는 편'],
  [6, '잘 맞는 편'],
  [25, '괜찮은 편'],
  [60, '보통'],
  [101, '아쉬운 편']
];

export function rankText(items, total, tier) {
  const p = topPctOf(items, total, tier);
  const who = tier ? TIER_KO[tier] : '옷장';
  const word = RANK_WORDS.find(([max]) => p < max)[1];
  return `${who} 중 ${word}`;
}

// 점수 하한과 (같은 층 안) 순위를 둘 다 넘어야 그 등급.
// 점수 하한은 층의 최고점이 옷장 최고점보다 낮은 만큼 같이 내려 줌 (겉옷 없는 층도 S가 나올 수 있게)
export function finalGrade(items, total, tier) {
  ensureRank(items);
  const p = topPctOf(items, total, tier);
  const tierTop = tier && RANK.tiers[tier] && RANK.tiers[tier].length ? RANK.tiers[tier][0] : RANK.totals[0];
  const offset = Math.max(0, (RANK.totals[0] || 0) - (tierTop || 0));
  for (const [min, g, maxPct, m] of SCORE_RULES.grade) {
    if (total >= min - offset && p < maxPct) return { grade: g, mood: m };
  }
  return { grade: 'C', mood: SCORE_RULES.gradeC };
}

export const isTopGrade = (items, c) => ['S+', 'S'].includes(finalGrade(items, c.total, tierOf(c.o)).grade);

export const lookKey = c => `${c.o.id}|${c.sw.none ? c.sh.id : c.sw.id}|${c.b.id}`;

// 고정한 옷은 지키고, 큰 색 면(아우터·상의·하의)이 같은 조합은 가장 좋은 하나만 남깁니다.
export function topLooks(items, state, locks, limit = 0, pred = null) {
  ensureRank(items);
  const seen = new Set();
  const out = [];
  for (const c of RANK.combos) {
    if (CATEGORIES.some(cat => locks[cat] && c[CAT_FIELD[cat]].id !== state[cat])) continue;
    if (pred && !pred(c)) continue;   // 층별 등급이라 점수가 낮아도 다른 층에서 S일 수 있음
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
    c.b.short
  ].filter(Boolean).join(' + ');
}

export function comboReason(c) {
  const r = evaluateOutfit(c.o, c.sw, c.sh, c.b);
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
      const t = evaluateOutfit(next.outer, next.sweat, next.shirt, next.bottom).total;
      if (!best || t > best.total) best = { cat: c, item: it, total: t };
    }
    if (best && best.total - total >= 2) out.push(best);
  }
  return out.sort((a, b) => b.total - a.total).slice(0, 2);
}

// ============================================================================
// 👟 신발 색 단서 (점수 미반영)
//   옷장의 신발을 하나씩 신겨 보고, 신발이 없을 때보다 배색이 얼마나 좋아지거나 나빠지는지(delta)로
//   '어울리는 신발 색'과 '피할 신발 색'을 고릅니다. 화면 점수에는 영향을 주지 않습니다.
//   cur: { outer, sweat, shirt, bottom }
// ============================================================================
export function shoeHints(items, cur) {
  const baseRes = evaluateOutfit(cur.outer, cur.sweat, cur.shirt, cur.bottom);
  const tidy = html => html.replace(/^👟\s*/, '').replace(/ \([+±-]?\d+점\)/, '');
  const list = items.filter(i => i.category === 'shoes' && !i.none).map(shoe => {
    const r = evaluateOutfit(cur.outer, cur.sweat, cur.shirt, cur.bottom, shoe);
    const edge = r.edges.find(e => e.type === 'shoe');
    const paletteDelta = r.ledger.palette.raw - baseRes.ledger.palette.raw;
    // '피할 색'은 뚜렷한 문제가 있을 때만: 하의와 경계가 묻힘 / 신발 판정 감점 / 신발 때문에 색 수 초과
    let problem = '';
    if (edge && edge.pen < 0) problem = `하의와 맞닿는 경계 — ${edge.note}`;
    else if (paletteDelta < 0) problem = /\(-\d+점\)/.test(r.shoeLesson) ? tidy(r.shoeLesson) : '신발 색까지 더하면 유채색 계열이 너무 많아집니다(3색 법칙 초과).';
    return { shoe, name: shoeName(shoe), delta: r.total - baseRes.total, why: tidy(r.shoeLesson), problem };
  });
  list.sort((a, b) => b.delta - a.delta);
  const top = list.length ? list[0].delta : 0;
  const good = list.filter(x => x.delta === top && x.delta >= 0 && !x.problem).slice(0, 2);
  const avoid = list.filter(x => x.problem && !good.includes(x));
  return { good, avoid, allNeutral: top <= 0 };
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
