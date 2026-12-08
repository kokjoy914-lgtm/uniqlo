// ============================================================================
// 내 옷장 데이터 (유일한 원본 · Single Source of Truth)
// ----------------------------------------------------------------------------
// 필수: id, category('outer'|'sweat'|'shirt'|'bottom'|'shoes'), code, name, hex
//   ※ shoes(신발)는 고르거나 점수에 넣지 않고, '이 차림엔 어떤 신발 색이 좋은지' 단서에만 씁니다.
// 선택: desc, pattern('solid'|'stripe-*'), style('blazer'|'coat'|'blouson'|'vest'|'jacket'|'down'),
//       short, tone, temp, spec(실측 cm — 채점 미사용, 그림 실루엣에만 사용.
//       예: { size: 'L', length: 66(총기장), shoulder: 51(어깨너비), chest: 65(가슴단면), sleeve: 91(화장) })
// ============================================================================

// 화면에서 고르고 점수에 넣는 옷 칸 (신발 제외)
export const CATEGORIES = ['outer', 'sweat', 'shirt', 'bottom'];
// 데이터에 넣을 수 있는 칸 (신발은 단서용)
export const ITEM_CATEGORIES = [...CATEGORIES, 'shoes'];

export const NONE_ITEMS = [
  { id: 'outer_none', category: 'outer', code: 'NONE', name: '아우터 없음', desc: '상의 + 하의만' },
  { id: 'sweat_none', category: 'sweat', code: 'NONE', name: '❌ 스웨트 안 입음', desc: '옥스포드 셔츠 단독' },
  { id: 'shirt_none', category: 'shirt', code: 'NONE', name: '❌ 셔츠 안 입음', desc: '스웨트셔츠 단독' },
  { id: 'shoes_none', category: 'shoes', code: 'NONE', name: '선택 안 함', short: '선택 안 함(배색 제외)', desc: '신발 색을 배색에서 제외' }
];

export const DEFAULT_STATE = {
  outer: 'outer_69',
  sweat: 'sweat_none',
  shirt: 'shirt_01',
  bottom: 'bottom_08'
};

export const WARDROBE_ITEMS = [
  // ---------- 1. 아우터 ----------
  { id: 'outer_31', category: 'outer', code: '31 BEIGE', name: '퍼프텍 쇼트 블루종', desc: '오트밀 베이지 / 경량', hex: '#dfd5c6', style: 'blouson', pattern: 'solid' },
  { id: 'outer_69', category: 'outer', code: '69 NAVY', name: 'JWA 감탄 블레이저', desc: '프레피 금장 / 네이비', hex: '#1c2438', style: 'blazer', pattern: 'solid' },
  { id: 'outer_blouson09', category: 'outer', code: '09 BLACK', name: 'PUFFTECH 쇼트 블루종', desc: '경량 패딩 블루종 / 블랙', hex: '#1f2022', style: 'blouson', pattern: 'solid' },
  { id: 'outer_blouson08', category: 'outer', code: '08 DARK GRAY', name: 'PUFFTECH 쇼트 블루종', desc: '경량 패딩 블루종 / 다크 그레이', hex: '#3f4245', style: 'blouson', pattern: 'solid' },
  // 56 OLIVE 라이트 다운 볼륨 재킷 (L). 실측: 총기장 66 · 어깨너비 51 · 가슴단면 65 · 화장 91 — 그림 실루엣에만 사용(채점 미사용)
  // 색: 스와치 #6e7062보다 실물 체감 #6c6e60 (회색기 도는 저채도 세이지 올리브)
  { id: 'outer_down56', category: 'outer', code: '56 OLIVE', name: '라이트 다운 볼륨 재킷', short: '올리브 다운', desc: '라이트 다운 볼륨 / 세이지 올리브 (L)', hex: '#6c6e60', style: 'down', pattern: 'solid', spec: { size: 'L', length: 66, shoulder: 51, chest: 65, sleeve: 91 } },

  // 앤드지 캐시미어 블렌디드 싱글코트. 실측: 어깨 46 · 팔기장 61 · 가슴단면 53.5 · 총기장 94.5
  //   spec.sleeve는 화장(어깨 가운데~소매끝)이라 어깨 절반 23 + 팔기장 61 = 84로 적음 — 그림 실루엣에만 사용(채점 미사용)
  { id: 'outer_coat_greige', category: 'outer', code: 'GREIGE', name: '앤드지 캐시미어 블렌디드 싱글코트', short: '그레이지 코트', desc: '캐시미어 블렌드 싱글 / 그레이지', hex: '#a89f98', style: 'coat', pattern: 'solid', spec: { length: 94.5, shoulder: 46, chest: 53.5, sleeve: 84 } },
  { id: 'outer_coat_charcoal', category: 'outer', code: 'CHARCOAL GRAY', name: '앤드지 캐시미어 블렌디드 싱글코트', short: '차콜 코트', desc: '캐시미어 블렌드 싱글 / 차콜 그레이', hex: '#4e5053', style: 'coat', pattern: 'solid', spec: { length: 94.5, shoulder: 46, chest: 53.5, sleeve: 84 } },
  // 패딩(다운) 3색. 실측은 56 OLIVE 라이트 다운과 같다고 가정. 블랙은 스웨트 09 BLACK과 같은 색
  { id: 'outer_down08', category: 'outer', code: '08 DARK GRAY', name: '다운 패딩', short: '다크 그레이 패딩', desc: '패딩 / 다크 그레이 (L)', hex: '#3e4045', style: 'down', pattern: 'solid', spec: { size: 'L', length: 66, shoulder: 51, chest: 65, sleeve: 91 } },
  { id: 'outer_down09', category: 'outer', code: '09 BLACK', name: '다운 패딩', short: '블랙 패딩', desc: '패딩 / 블랙 (L)', hex: '#1f2022', style: 'down', pattern: 'solid', spec: { size: 'L', length: 66, shoulder: 51, chest: 65, sleeve: 91 } },
  // 69 NAVY 패딩. 색: 컬러칩 #3c4357(명도 28.5)보다 실물 사진 체감 #31374a(명도 23.3)
  { id: 'outer_down69', category: 'outer', code: '69 NAVY', name: '다운 패딩', short: '네이비 패딩', desc: '패딩 / 네이비 (L)', hex: '#31374a', style: 'down', pattern: 'solid', spec: { size: 'L', length: 66, shoulder: 51, chest: 65, sleeve: 91 } },

  // ---------- 2-A. 오버사이즈 스웨트셔츠 ----------
  { id: 'sweat_03', category: 'sweat', code: '03 GRAY', name: '라이트 그레이', desc: '멜란지 기본 회색', hex: '#d1d5db', pattern: 'solid' },
  { id: 'sweat_08', category: 'sweat', code: '08 DARK GRAY', name: '차콜 그레이', desc: '먹색 짙은 쥐색', hex: '#3f4245', pattern: 'solid' },
  { id: 'sweat_09', category: 'sweat', code: '09 BLACK', name: '쌩 블랙', desc: '선명한 무채색 블랙', hex: '#1f2022', pattern: 'solid' },
  { id: 'sweat_31', category: 'sweat', code: '31 BEIGE', name: '크림 베이지', desc: '오트밀 밝은 어스톤', hex: '#e5dec9', pattern: 'solid' },
  { id: 'sweat_39', category: 'sweat', code: '39 DARK BROWN', name: '딥 다크 브라운', desc: '깊은 밤색', hex: '#3b2820', pattern: 'solid' },
  { id: 'sweat_66', category: 'sweat', code: '66 BLUE', name: '틸 블루', desc: '청록빛 뮤트 블루', hex: '#3b5968', pattern: 'solid' },

  // ---------- 2-B. 옥스포드 셔츠 ----------
  { id: 'shirt_01', category: 'shirt', code: '01 OFF WHITE', name: '오프 화이트', desc: '크림 화이트 도화지', hex: '#f8f6f0', pattern: 'solid' },
  { id: 'shirt_06', category: 'shirt', code: '06 GRAY', name: '솔리드 그레이', desc: '차분한 중간 회색', hex: '#9ca3af', pattern: 'solid' },
  { id: 'shirt_50', category: 'shirt', code: '50 LIGHT GREEN', name: '라이트 그린', desc: '파스텔 세이지 그린', hex: '#dce5d5', pattern: 'solid' },
  { id: 'shirt_64', category: 'shirt', code: '64 BLUE', name: '삭스 블루', desc: '옥스포드 삭스 블루', hex: '#a8c4df', pattern: 'solid' },
  { id: 'shirt_69', category: 'shirt', code: '69 NAVY', name: '딥 네이비', desc: '깊게 가라앉은 남색', hex: '#1e293b', pattern: 'solid' },
  { id: 'shirt_07', category: 'shirt', code: '07 GRAY ST', name: '그레이 스트라이프', desc: '연회색 핀 스트라이프', hex: '#cbd5e1', pattern: 'stripe-gray' },
  { id: 'shirt_65', category: 'shirt', code: '65 BLUE ST', name: '블루 스트라이프', desc: '클래식 블루 스트라이프', hex: '#BDCAED', pattern: 'stripe-blue' },

  // ---------- 3. 하의 ----------
  { id: 'bottom_56', category: 'bottom', code: '56 OLIVE', name: '올리브 치노', desc: '범용성 1위 어스톤', hex: '#555b42', pattern: 'solid' },
  { id: 'bottom_34', category: 'bottom', code: '34 BROWN', name: '브라운 치노', desc: '황토빛 카멜/탠 브라운', hex: '#b5946d', pattern: 'solid' },
  { id: 'bottom_38', category: 'bottom', code: '38 DARK BROWN', name: '다크 브라운 치노', desc: '에스프레소 밤색', hex: '#382821', pattern: 'solid' },
  { id: 'bottom_08', category: 'bottom', code: '08 DARK GRAY', name: '다크 그레이 치노', desc: '도시적인 차콜 쥐색', hex: '#3f4245', pattern: 'solid' },
  { id: 'bottom_65', category: 'bottom', code: '65 MID BLUE', name: '레귤러핏 진 (데님)', desc: '정통 중청 데님', hex: '#3b5980', pattern: 'solid' },

  // ---------- 4. 신발 (점수 미반영 · '신발 색 단서'에만 사용) ----------
  { id: 'shoes_white', category: 'shoes', code: 'WHITE', name: '화이트 스니커', short: '화이트', desc: '오프 화이트', hex: '#f4f1ea', pattern: 'solid' },
  { id: 'shoes_black', category: 'shoes', code: 'BLACK', name: '블랙 슈즈', short: '블랙', desc: '무채색 블랙', hex: '#1f2022', pattern: 'solid' },
  { id: 'shoes_darkbrown', category: 'shoes', code: 'DARK BROWN', name: '다크 브라운 슈즈', short: '다크 브라운', desc: '에스프레소 가죽', hex: '#3b2820', pattern: 'solid' },
  { id: 'shoes_gray', category: 'shoes', code: 'GRAY', name: '그레이 스니커', short: '그레이', desc: '미드 그레이', hex: '#9ca3af', pattern: 'solid' }
];
