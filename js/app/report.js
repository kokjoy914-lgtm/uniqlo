import { P, J } from '../color.js';
import { SCORE_RULES } from '../scoring.js';
import { bestSwaps, shoeHints } from '../recommend.js';
import { items, CAT_KO } from './state.js';

// ============================================================================
// 채점 설명 카드 (#learningCards) — 한눈에 보기 · 한 벌 바꾸기 · 👟 신발 색 단서 · 자세한 채점 근거
//   res: evaluateOutfit() 결과, fg: finalGrade() 결과, rank: 순위 문구, cur: 지금 입은 옷 {outer, sweat, ...}
// ============================================================================
export function learningCardsHtml(res, fg, rank, cur) {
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
  const sh = shoeHints(items, cur);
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
