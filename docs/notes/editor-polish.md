# editor-polish — 편집기 작은 일 셋 (B-41 · B-42 · B-48)

2026-12-10, 브랜치 `editor-polish` (main dd7f1e9 위). 사용자 절대 규칙대로 묻지 않고 추천안으로 진행, 브라우저·스크린샷 확인은 하지 않음.

## B-41 스토리 편집기: 주소로 장면 고르기
- `story-editor.html` `parseHash` — `#scenes/<id>` · `#scenes-<id>` (claude.ai 가 `/` 를 안 넘길 수 있어서 `-` 꼴) · 게임 안 `#story-scenes-<id>` 모두 받는다. 다른 탭도 같은 꼴(`#villager-coco`, `#bond-coco`)로 받는다.
- `story-` 머리는 따로 연 편집기(예전 링크)에서도 떼어 낸다 → 게임 안 주소를 그대로 붙여도 열린다.
- 장면 파일을 읽기 전에 온 해시는 `wantScene` 에 두었다가 첫 고르기에 쓴다 (localStorage 마지막 장면보다 앞).
- 홈 「전체 관리」 장면 줄 `hash` = `scenes-<id>` (`tools/hub-catalog.mjs`). 링크 앞은 지금처럼 홈 목록의 스토리 편집기 url(예전 링크 NrmMm…). 게임 안 편집기로 바꾸려면 홈 목록 url 을 바꾸고 hash 앞에 `story-` 를 붙이면 된다 — 편집기는 두 꼴 다 받는다.
- 테스트 `tests/hub.test.mjs` 스토리 칸: 장면 줄은 `scenes-<id>` + 장면 파일이 있는지.

## B-42 스타일 편집기: 주소로 프리셋 열기
- `style-editor.html` `hashPick` — `#cozy` · `#toon` 은 그 프리셋, `#indoor-<프리셋>` 은 그 프리셋 + 집 안 덧씌우기 켜기 (작은 섬 무대만, 진짜 섬 `?island` 는 집 안 단추가 없어 프리셋만). 해시가 바뀌면 바로 따라간다. 해시가 저장된 마지막 프리셋(uiMem)보다 앞.
- 홈 스타일 줄 hash: 프리셋 = `<프리셋>`, 집 안 줄 = `indoor-<프리셋>`. 테스트 `tests/hub.test.mjs` 스타일 칸.

## B-48 요소 편집기 방 배치: 진열·케이스·말 거는 자리 고치기
- 결정(추천안): 가구처럼 그림에서 바로 끌고, 「고른 것」 칸에 값 입력. 고친 칸은 지금처럼 `drafts/elem` changes — 경로 `places/<slug>/stock` · `places/<slug>/phases/<day|night>/stock` · `places/museum/cases` · `places/<slug>/talk` (매장에 따로 talk 가 있으면 `phases/<p>/talk`). `tools/edits.mjs`·`apply-edits.mjs` 는 경로를 그대로 따라가서 고칠 것 없음 (테스트로 확인).
- 진열 줄 (`st:N`, 가게만 — 박물관 빼고): 끌기 0.05칸 맞춤 · 화살표 0.25칸 · 묶음(`STOCK_GROUPS`) · 개수 1–12 · 몇 번째부터 · lx/lz/dx/dz · 높이 y · fit · hang · 빼기 · 「낮 매장으로만 / 두 매장 모두로」 · 「+ 진열 줄」 (고른 매장이 있으면 그 매장에).
- 박물관 케이스 (`case:N`): 통째로 끌기·화살표 0.25칸 (문 매트 줄 안 넘게) · 종류 tank/terrarium · 전시 fish/bug/sea · 네 모서리 · h · 층 높이(쉼표) · 이름표 · 빼기 · 「+ 수조·유리 상자」. 그림에 전시 자리 점(`caseSlots`, 그 분류 아이템 수). 지금 museum.json `cases` 는 비어 있다 (전시는 관 여섯으로 옮겨 감) — 로비에 다시 둘 때 쓴다.
- 말 거는 자리 (`talk`, 💬): 끌기·화살표·lx/lz 칸.
- 고칠 수 있는 이 셋은 가구 위에 그려 진열대 위 진열 줄도 누를 수 있다. 화석 받침 `fossils`·관 전시 자리는 그대로 보기만.
- 값 검사 `tools/elem-checks.mjs checkPlaceRows` (묶음 이름·개수·숫자 칸·fit/y 범위·케이스 종류/분류/크기/levels) — 방 탭 배치 검사에 더해 같이 보인다. 자리·겹침·걸어가기는 그대로 `placedata.js checkPlace`. 테스트 `tests/elem.test.mjs` 「B-48 …」.

## 확인 안 함
- 브라우저에서 편집기 세 개 직접 열어 보기 (끌기·해시 이동·claude.ai 에서 `-` 꼴 해시). 단위 테스트만.

## 다시 게시할 편집기
- 스토리 편집기: `story-editor.html` (예전 링크 NrmMmozFXQCdiw1oQMxCyF) + **게임** 아티팩트(73gDyHVhfveR7ESQ23JrbJ — 게임 안 `#story` 가 같은 파일을 읽음).
- 스타일 편집기 `style-editor.html` (EWuGKbMpo9uTjLEUzhT2Pd).
- 요소 편집기 `elem-editor.html` · `elem-editor/room-tab.js` · `tools/elem-checks.mjs` (DcidJEY1VRNNJdCxwge3Sj).
- 홈: 파일은 안 바뀜 — `node tools/hub-catalog.mjs` 로 `catalog/scene`·`catalog/style` 다시 써야 새 링크가 보인다.

## 문서 세션이 반영할 문장
- CLAUDE.md 「스토리 편집기」 줄 끝: 「주소 끝 `#scenes/<id>`·`#scenes-<id>` (게임 안 `#story-scenes-<id>`) = 그 장면, 다른 탭도 `#<탭>-<slug>` 꼴을 받는다.」
- CLAUDE.md 「스타일 편집기」 줄 끝: 「주소 끝 `#cozy`·`#toon` = 그 프리셋, `#indoor-<프리셋>` = 집 안 덧씌우기까지.」
- CLAUDE.md 「요소 편집기」 줄의 「방 배치」 탭 설명에: 「… 진열 줄(`stock`)·박물관 케이스(`cases`)·말 거는 자리(`talk`)까지 그리고 고친다 (B-48, 값 검사 `elem-checks.mjs checkPlaceRows`).」
- concept/README.md 「전체 관리」 hash 표: 장면 `scenes-<id>` · 스타일 `<프리셋>`·`indoor-<프리셋>`.

## B-47 (2026-12-10, 두 번째 editor-polish — main 9c2b05d 위)
B-41·B-42·B-48 은 첫 editor-polish 가 이미 main 에 합쳤다 (fad91aa). 이번엔 B-47 만.
- 방 배치 탭 「새 방 더하기」: 이름 · 어디/누구 · 크기(4–14칸) · 바라는 것 → `drafts/elem.roomAdds[]` (`{ kind:'add', what:'room', name, who, w, d, note, at }`) — 요소 편집기는 리소스 편집기 저장소에 못 쓰므로 초안에 남기고 채팅 글(「리소스 요청 확인 — 새 방 …」)을 복사, 리소스 편집기 링크를 같이 둔다. `apply-edits` 는 `changes` 만 보므로 roomAdds 는 무시된다.
- 「🧊 비스듬히 보기」: 방 판 SVG 를 CSS 로 눕혀 보여 줌 (그동안 끌기 막음). 진짜 3D(three.js 가구 모델) 보기는 하지 않음 — 편집기 게시 묶음에 모델을 넣어야 해서 크다.
- 테스트 `tests/elem.test.mjs` 「B-47 …」. 확인 안 함: 브라우저.

### 문서 세션이 반영할 문장 (B-47)
- `docs/notes/p36-elem-editor.md` 「요소 반영」에: 「`drafts/elem.roomAdds` 가 있으면 줄마다 리소스 편집기 저장소 `res-requests` 에 `{ kind:'add', target:'room', name, note: '<who> · <w>×<d>칸 · <note>', status:'new', from:'elem', createdAt }` 로 옮기고 초안에서 비운다 → 처리는 "리소스 요청 확인" (방 스펙 `assets/interior/rooms/rm-NN.json` + index).」
- CLAUDE.md 「요소와 "요소 반영" 흐름」 편집기 줄 끝에: 「새 방은 「방 배치」 탭 「새 방 더하기」 → roomAdds → 리소스 편집기 요청 (B-47).」

### 다시 게시할 편집기
- 요소 편집기 DcidJEY1VRNNJdCxwge3Sj: `index.html`(elem-editor.html 감싼 사본) · `elem-editor/main.js` · `elem-editor/room-tab.js`.
