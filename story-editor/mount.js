// 게임 게시본 안의 스토리 편집기 (주소 끝 #story · #story-<탭>).
// 게임 아티팩트와 같은 저장소(db)를 쓰므로, 편집기에서 고친 타임라인·프롤로그·튜토리얼을
// 주인 계정으로 연 게임이 바로 읽는다 (src/core/live-drafts.js). 다른 사람은 읽기 권한이 없어 파일 그대로.
// 게임 페이지(dist/web/index.html)의 시작 스크립트가 해시를 보고 게임 대신 이 모듈을 부른다 (tools/build-web.mjs).
// 하는 일: story-editor.html 을 받아 → 게임 페이지의 css·화면을 걷어내고 → 편집기 style·본문을 넣고 → 모듈 스크립트를 다시 만들어 실행.
globalThis.__storyEmbed = true;

const html = await fetch('story-editor.html').then(r => r.text());
const doc = new DOMParser().parseFromString(html, 'text/html');

for (const n of document.head.querySelectorAll('style, link[rel="stylesheet"], link[rel="preconnect"]')) n.remove();
document.title = doc.title || '세렌디피티 스토리 편집기';
for (const n of doc.head.querySelectorAll('style, link')) document.head.append(document.importNode(n, true));

const scripts = [...doc.body.querySelectorAll('script')];
for (const s of scripts) s.remove();
// 본문 맨 앞에 붙은 style·link (head 없이 쓴 페이지라 body 로 들어온 것) 도 head 로
for (const n of doc.body.querySelectorAll('style, link')) document.head.append(document.importNode(n, true));
document.body.replaceChildren(...[...doc.body.childNodes].map(n => document.importNode(n, true)));
document.body.removeAttribute('class');
document.documentElement.style.overflow = 'auto';
document.body.style.overflow = 'auto';

// importmap 은 게임 페이지에 이미 같은 것(three)이 있다 — 모듈 스크립트만 순서대로
for (const s of scripts) {
  if (s.type === 'importmap') continue;
  const n = document.createElement('script');
  if (s.type) n.type = s.type;
  n.textContent = s.textContent;
  document.body.append(n);
}
