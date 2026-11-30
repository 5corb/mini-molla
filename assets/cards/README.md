# `./assets/cards/` — 영화판 ↔ 셀 애니판 1:1 짝꿍 이미지 규격

`index.html`의 `SCENE_PAIRS`에서 각 장면의 **90s 영화판(`cinemaImg`)**과 **90s 셀 애니판(`animeImg`)**을 1:1로 짝지어 불러옵니다.

## 현재 보존 중인 기본 에셋
- `anime_platform.jpg` — 90s 셀 애니 비 오는 기차역 (보존 확정)
- `anime_balcony.jpg` — 90s 셀 애니 열린 발코니 창문 & 커튼 (보존 확정)
- `still_train.jpg` / `still_window.jpg` / `still_crosswalk.jpg` / `still_corridor.jpg` — 시범용 90s 영화 스틸

## GPT로 뽑은 1:1 짝꿍 이미지 교체·추가 가이드
- **권장 해상도**: 가로형 `1600×900` (16:9) 또는 `1200×900` (4:3) 이상 — Canvas가 `16:9 / 4:3 / 3:4 / 9:16` 4종 비율로 자동 크롭(`cover`)해 1080px+ PNG로 합성합니다.
- **권장 파일명 예시**:
  - `pair_01_cinema.jpg` ↔ `pair_01_anime.jpg`
  - `pair_02_cinema.jpg` ↔ `pair_02_anime.jpg`
  - …
- 파일을 이 폴더에 넣거나 채팅/구글 드라이브에 올려주시면 `index.html`의 `SCENE_PAIRS`에 바로 1:1 연결해 드립니다.
