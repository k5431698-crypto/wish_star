// 정거장 그림. 120×120 칸에 그린다.
// currentColor는 그림 색, var(--tile)은 바탕색(그림에서 파낸 자리).

const T = 'fill="var(--tile)"';
const line = (d, w, color = 'currentColor') =>
  `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

const ICONS = {
  // 전시
  frame: `${line('M36 32 60 11 84 32', 5)}<rect x="12" y="32" width="96" height="74" rx="4"/><rect x="22" y="42" width="76" height="54" ${T}/><circle cx="77" cy="57" r="8"/><path d="M22 96 47 61l16 20 11-11 24 26z"/>`,
  // 박물관(달항아리)
  jar: `<path d="M45 14h30v13c23 7 32 23 32 37 0 18-13 30-31 34v9H44v-9C26 94 13 82 13 64c0-14 9-30 32-37z"/>${line('M29 60c1-10 8-17 17-20', 6, 'var(--tile)')}`,
  // 궁
  palace: `<rect x="33" y="13" width="54" height="9" rx="2"/><path d="M36 25h48c5 13 15 22 29 24l-5 12H12L7 49c14-2 24-11 29-24z"/><path d="M18 66h84v8H18zM21 77h10v21H21zM43 77h10v21H43zM67 77h10v21H67zM89 77h10v21H89zM11 100h98v8H11z"/>`,
  // 미술관(아치 문)
  arches: `<path d="M44 12h32v12h26a6 6 0 0 1 6 6v78H12V30a6 6 0 0 1 6-6h26z"/><path ${T} d="M22 109V74a10 10 0 0 1 20 0v35zM50 109V70a10 10 0 0 1 20 0v39zM78 109V74a10 10 0 0 1 20 0v35z"/><g ${T}><circle cx="32" cy="45" r="5"/><circle cx="60" cy="43" r="6"/><circle cx="88" cy="45" r="5"/></g>`,
  // 공연
  curtain: `<rect x="9" y="12" width="102" height="13" rx="3"/><path d="M13 29h42c0 33-14 55-42 65zM107 29H65c0 33 14 55 42 65z"/><rect x="9" y="98" width="102" height="11" rx="3"/><circle cx="60" cy="84" r="9"/>`,
  // 연극
  mask: `<path d="M16 20c29 8 59 8 88 0 7 43-6 79-44 91C22 99 9 63 16 20z"/><path ${T} d="M31 51c6-9 17-8 22 2-7 5-16 4-22-2zM89 51c-6-9-17-8-22 2 7 5 16 4 22-2zM36 72c14 8 34 8 48 0-3 18-13 26-24 26S39 90 36 72z"/>`,
  // 음악
  note: `<path d="M43 24 99 12v22L52 44v44h-9z"/><path d="M90 20h9v60h-9z"/><ellipse cx="35" cy="89" rx="18" ry="13" transform="rotate(-18 35 89)"/><ellipse cx="82" cy="81" rx="18" ry="13" transform="rotate(-18 82 81)"/>`,
  // 스케이트
  skate: `<path d="M24 11h43v37c0 8 5 12 15 14 15 2 23 8 23 19v5H24z"/>${line('M51 25h16M51 37h16M53 49h16', 5, 'var(--tile)')}<path d="M36 86h9v12h-9zM83 86h9v12h-9z"/>${line('M16 101h88c6 0 10-4 10-10', 8)}`,
  // 책
  book: `<path d="M56 33C44 23 28 20 11 22v70c17-2 33 1 45 11zM64 33c12-10 28-13 45-11v70c-17-2-33 1-45 11z"/>${line('M23 42c8 0 15 2 21 5M23 57c8 0 15 2 21 5M23 72c8 0 15 2 21 5M97 42c-8 0-15 2-21 5M97 57c-8 0-15 2-21 5', 5, 'var(--tile)')}`,
  // 서가
  shelf: `<rect x="13" y="22" width="18" height="73" rx="2"/><rect x="35" y="36" width="13" height="59" rx="2"/><rect x="52" y="13" width="19" height="82" rx="2"/><rect x="80" y="25" width="16" height="70" rx="2" transform="rotate(-13 88 95)"/><rect x="7" y="99" width="106" height="10" rx="3"/><path ${T} d="M13 34h18v6H13zM52 27h19v6H52zM52 74h19v6H52zM35 78h13v6H35z"/>`,
  // 독서등
  lamp: `<path d="M41 11h38l18 42H23z"/><rect x="55" y="53" width="10" height="46"/><rect x="33" y="97" width="54" height="12" rx="6"/>${line('M35 65l-7 13M85 65l7 13', 6)}`,
  // 만화·그림책
  comic: `<path d="M11 15h98v66H69l-27 28V81H11z"/><path ${T} d="M54 27h13l-2 28h-9z"/><circle cx="60" cy="66" r="6" ${T}/>`,
  // AI 대화
  chat: `<path d="M26 16h68a14 14 0 0 1 14 14v44a14 14 0 0 1-14 14H61l-25 22V88H26a14 14 0 0 1-14-14V30a14 14 0 0 1 14-14z"/><path ${T} d="M30 34h54v8H30zM30 51h27v8H30zM64 47h8v18h-8z"/>`,
  // 일정표
  plan: `<rect x="16" y="20" width="88" height="90" rx="8"/><rect x="26" y="42" width="68" height="58" rx="3" ${T}/><path d="M34 10h10v20H34zM76 10h10v20H76z"/><path d="M39 50h6v43h-6z"/><circle cx="42" cy="54" r="7"/><circle cx="42" cy="71" r="7"/><circle cx="42" cy="88" r="7"/><path d="M55 51h30v6H55zM55 68h20v6H55zM55 85h27v6H55z"/>`,
  // 도자기 만들기
  pot: `<path d="M38 13h44v11c13 8 17 22 11 36-4 10-12 14-14 20H41c-2-6-10-10-14-20-6-14-2-28 11-36z"/>${line('M31 42h58', 5, 'var(--tile)')}<rect x="14" y="84" width="92" height="11" rx="4"/><rect x="50" y="95" width="20" height="14"/>`,
  // 그리기
  pencil: `<g transform="rotate(45 60 60)"><rect x="46" y="2" width="28" height="15" rx="3"/><rect x="46" y="22" width="28" height="60"/><path d="M46 87h28l-14 29z"/><path ${T} d="M57 22h6v60h-6z"/></g>`,
  // 달리기
  run: `<path d="M11 46c10 7 21 4 27-9l6-6 28 27c9 8 25 8 33 14 6 5 6 13 4 18H11z"/><rect x="11" y="95" width="98" height="11" rx="5"/>${line('M52 51l9-9M63 61l9-9', 5, 'var(--tile)')}`,
  // 카페
  cup: `<path d="M16 42h70v31c0 16-10 25-25 25H41c-15 0-25-9-25-25z"/>${line('M86 51h7a13 13 0 0 1 0 26h-8', 8)}${line('M38 32c-7-8 5-12-1-21M63 32c-7-8 5-12-1-21', 6)}<rect x="10" y="102" width="82" height="8" rx="4"/>`,
  // 표·팝업
  ticket: `<path d="M8 30h104v19a11 11 0 0 0 0 22v19H8V71a11 11 0 0 0 0-22z"/><path d="M80 38v44" stroke="var(--tile)" stroke-width="5" stroke-dasharray="8 6" fill="none"/><path ${T} d="M26 48h40v7H26zM26 64h26v7H26z"/>`,
  // 영화
  film: `<path d="M11 36 97 12l5 17-86 24z"/><path ${T} d="m31 30 12 12 9-3-12-11zM54 24l12 11 9-2-12-12zM77 17l12 12 9-3-11-11z"/><rect x="14" y="55" width="92" height="53" rx="4"/><path ${T} d="m51 68 24 13-24 14z"/>`,
  // 밤 산책·야경
  moon: `<path d="M75 13a48 48 0 1 0 33 65A40 40 0 0 1 75 13z"/><path d="m93 21 5 12 12 5-12 5-5 12-5-12-12-5 12-5z"/>`,
};

// 매거진 표시: 7시 30분을 가리키는 시계이자 노선도의 정거장.
// 7시 30분의 두 바늘은 정확히 45도로 벌어져서 노선도의 갈림길과 모양이 같다.
function clock({ ring, face, hand, w = 11 }) {
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${54 - w / 2}" fill="${face}" stroke="${ring}" stroke-width="${w}"/>${line('M60 60V93', w, hand)}${line('M60 60 42 78', w, hand)}</svg>`;
}

function icon(name) {
  if (!ICONS[name]) throw new Error(`없는 그림: ${name}`);
  return `<svg viewBox="0 0 120 120" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;
}

module.exports = { ICONS, icon, clock };
