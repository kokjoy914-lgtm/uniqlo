// ============================================================================
// 채점 기준표 v3.0 — 점수 기준·등급 컷·대비 상수만 바꿀 때는 이 파일만 고치면 됩니다.
//  ① 메인 배색 구조 50점 (기본 26, 8~50)
//  ② 인접 경계 & 레이어 색 분리 25점 (기본 14, 4~25, 평균 품질 최대 +11)
//  ③ 전체 팔레트 밸런스 & 완성도 25점 (기본 20, 4~25)
//  등급은 '점수 하한'과 '내 옷장 안 순위'를 둘 다 넘어야 받습니다(인플레 방지).
//   예) S: 92점 이상 + 옷장 전체 조합 중 상위 6% 이내
// ============================================================================
export const SCORE_RULES = {
  base:   { structure: 26, edge: 14, palette: 20 },
  limits: { structure: [8, 50], edge: [4, 25], palette: [4, 25] },
  max:    { structure: 50, edge: 25, palette: 25 },
  edgeBonus: 11,
  // [점수 하한, 등급, 옷장 안 순위 상한(상위 %), 한 줄 평]
  grade: [
    [95, 'S+', 2,   '내 옷장에서 손꼽히는 배색'],
    [92, 'S',  6,   '오늘 자신 있게 입어도 되는 배색'],
    [88, 'A',  25,  '검증된 원리를 지킨 좋은 배색'],
    [82, 'B',  100, '무난한 배색']
  ],
  gradeC: '다른 조합을 권하는 배색'
};

// 상·하의 한 쌍의 명도 대비 판정 (0~12점 연속 램프)
export const CONTRAST_FULL = 52;
export const CONTRAST_MAX = 12;
export const COMPLEMENT_FLOOR = 7;
export const NEUTRAL_TEMP_FLOOR = 9;

// 톤온톤(같은 계열 명도 차): 12부터 점수가 서서히 오르고 18에서 다 받음 (예전엔 18에서 딱 끊김)
export const TONAL_FROM = 12;
export const TONAL_FULL = 18;

// 중명도 블루(명도 26~55)가 하의와 명도 차 15 미만일 때: 딥 네이비용 클래식 공식을 줄여서 적용
export const MIDBLUE_GAP = 15;
export const MIDBLUE_FLOOR = 4;

// 원톤 보상: 브레이크 있음 / 브레이크 없는 유채색(브라운·네이비 등) / 브레이크 없는 무채색
export const MONO_BREAK = 14;
export const MONO_FLAT_COLOR = 11;
export const MONO_FLAT_GRAY = 3;
