// 화면 문구 찾기 (ui-parts): t('hud.bag', '가방') — assets/ui/strings.json 에 그 키가 있으면 그 글, 없으면 코드에 적힌 기본 글.
// ui 모듈 init 이 파일을 읽어 setStrings 로 넣는다 (HUD·섬폰을 만들기 전에). 키 목록은 tools/apply-ui.mjs --scan 이 코드에서 모은다.
import { makeT, flatStrings } from './parts.js';

let table = {};
let find = makeT(table);
export function setStrings(file) { table = flatStrings(file); find = makeT(table); }
/** (키, 기본 글, {자리 채우기}) → 글 */
export const t = (key, fallback, vars) => find(key, fallback, vars);
