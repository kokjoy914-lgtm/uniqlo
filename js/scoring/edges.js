import { hueGap } from '../color.js';
import { SCORE_RULES } from './rules.js';
import { edgeEval } from './pair.js';

// ============================================================================
// ② 인접 경계 & 레이어 색 분리 (25점 | 기본 14, 4~25, 평균 품질 최대 +11)
//   반환: { lesson, edges }
// ============================================================================
export function scoreEdges(ctx, colorTrack) {
  const { outer, sweat, shirt, bottom, shoes, mode, mainTop, oN, bN, sN, tN, fN, pt, tags } = ctx;
  const R = SCORE_RULES;
  const tonalMode = colorTrack === 'B';
  const edges = [];
  const addEdge = (x, y, type, label, w) => edges.push({ x, y, type, label, w, ...edgeEval(x, y, type, tonalMode) });
  if (!outer.none) addEdge(outer, mainTop, 'big', `${oN} ↔ ${tN}`, 1);
  addEdge(mainTop, bottom, 'big', `${tN} ↔ ${bN}${outer.none ? '' : ' (정면)'}`, 1);
  if (mode === 'layered') {
    addEdge(sweat, shirt, 'collar', `${sN} ↔ ${shirt.name} 칼라`, 0.6);
    if (!outer.none) addEdge(outer, shirt, 'collarOuter', `${oN} ↔ ${shirt.name} 칼라`, 0.4);
  }
  if (!shoes.none) addEdge(bottom, shoes, 'shoe', `${bN} ↔ ${fN}`, 0.6);

  const collarMain = edges.find(e => e.type === 'collar');
  edges.filter(e => e.type === 'collarOuter' && e.pen < 0 && collarMain && collarMain.q >= 2).forEach(e => {
    e.pen = 0;
    e.note += ' (칼라는 스웨트 쪽에서 또렷이 읽혀 감점 없음)';
  });

  const wSum = edges.reduce((s, e) => s + e.w, 0);
  const quality = edges.reduce((s, e) => s + e.w * Math.max(0, e.q), 0) / (3 * wSum);
  const edgeBonus = Math.round(R.edgeBonus * quality);
  const GRADE_KO = q => ['약함', '은은', '또렷', '선명'][Math.max(0, Math.min(3, q))];
  const edgeRows = edges.map(e => `· ${e.label} <b>ΔE00 ${e.d}</b> — ${e.pen < 0 ? `<span class="text-rose-700">${e.note}</span>` : `${GRADE_KO(e.q)} (${e.note})`}`);

  let edgeLesson = `<b>[경계 분리 품질 (${pt('edge', edgeBonus, `경계 ${edges.length}곳 평균 품질 ${Math.round(quality * 100)}%`)})]</b> 맞닿는 색 경계 ${edges.length}곳의 품질(0~3)을 면적 가중 평균해 최대 +${R.edgeBonus}점을 줍니다. ${tonalMode ? '톤 트랙에서는 ΔE00 20 이상(어두운 이질 계열은 12 이상)의 정제된 분리를 만점으로 봅니다.' : '평균이라 경계 수가 많다고 유리하지 않습니다.'}<br>${edgeRows.join('<br>')}`;

  edges.filter(e => e.pen < 0).forEach(e => {
    const tag = { near: '#근접색주의', offHue: '#어긋난유사색', dead: '#칼라묻힘', darkCollar: '#칼라묻힘', clash: '#색상충돌', hidden: '#칼라묻힘' }[e.kind];
    if (tag && !tags.includes(tag)) tags.push(tag);
    const kindLabel = ({ near: '근접색', offHue: '어긋난 유사색', dead: '칼라 소멸', darkCollar: '어두운 칼라 묻힘', clash: '색상 충돌', hidden: '칼라 묻힘' })[e.kind] || '경계 문제';
    edgeLesson += `<br><br>⚠️ <b>${e.label} (${pt('edge', e.pen, `${e.label.replace(/ \(정면\)/, '')} ${kindLabel}`)}):</b> ${e.note}. `
      + ({
        near: '같은 계열에서 ΔE00 6~8은 정확히 맞춘 같은 색(6 미만)도, 확실히 다른 색(8 이상)도 아닌 가장 어색한 거리입니다.',
        offHue: `명도 차 ${e.dl}로 밝기는 같은데 색상만 ${hueGap(e.x, e.y)}° 어긋나 톤 단계로도 같은 색으로도 읽히지 않습니다. 한쪽을 명도 10 이상 밝게·어둡게 가르세요.`,
        dead: '칼라의 존재 이유는 경계를 만드는 것인데, 명도와 색이 모두 뭉개져 경계가 완전히 사라집니다.',
        darkCollar: '어두운 면 위의 어두운 칼라는 색차 12 미만이면 거의 보이지 않습니다.',
        clash: '색차는 크지만 유사색·같은 색온도·뉴트럴 받침 어느 쪽도 아니라 서로 밀어냅니다.',
        hidden: '받쳐 입은 칼라가 바깥 색과 같아 경계가 생기지 않습니다.'
      }[e.kind] || '');
  });

  return { lesson: edgeLesson, edges };
}
