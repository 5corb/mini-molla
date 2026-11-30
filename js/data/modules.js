/**
 * Mini MOLLA — Multi-Module Registry
 * 향후 스티커 뽑기, 디저트 처방전 및 미니몰라 페이지 빌더까지 확장 가능한 모듈 정의
 */

export const PLATFORM_MODULES = [
  {
    id: 'oracle',
    code: 'MODULE 01',
    name: '한줄점괘',
    status: 'active',
    eyebrow: 'MODULE 01 · ONE-LINE ORACLE',
    title: '질문 하나를 떠올리고\n한 줄을 꺼내보세요',
    description: '90년대 인디 필름·셀 프레임·딥 블랙 명조 이미지 카드',
    priceKRW: 300,
    freeTasteLimit: 1,
  },
  {
    id: 'stickers',
    code: 'MODULE 02',
    name: '스티커 뽑기',
    status: 'upcoming',
    eyebrow: 'MODULE 02 · DIE-CUT STICKER',
    title: '디지털 스티커 낱개 뽑기',
    description:
      '오리지널 스티커 시트를 투명 배경 다이컷 단위로 쪼개어 뽑고 소장하는 모듈입니다. 뽑은 스티커는 추후 미니몰라 내 페이지 꾸미기에 바로 붙일 수 있도록 연동됩니다.',
    highlights: [
      '투명 배경 고해상도 PNG 다이컷 낱개 소장',
      '미니몰라 보관함 자동 연동 및 페이지 자유 배치',
      '1회 ₩200~300 시범 라인업 준비 중',
    ],
  },
  {
    id: 'dessert',
    code: 'MODULE 03',
    name: '디저트 처방전',
    status: 'upcoming',
    eyebrow: 'MODULE 03 · DESSERT PRESCRIPTION',
    title: '오늘의 디저트 처방전',
    description:
      '지금의 기분에 어울리는 한 접시의 디저트 비주얼 카드와 짧은 처방 문장을 받아 소장하는 굿즈형 테마 뽑기 모듈입니다.',
    highlights: [
      '감도 높은 아트워크 카드 + 맞춤 처방 문구',
      '보관함 아카이브 및 미니몰라 미니샵 연동 예정',
      '시즌별 한정 메뉴 카드 업데이트',
    ],
  },
];
