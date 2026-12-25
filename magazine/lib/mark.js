// 로고. 밤 색 바탕에 크림색 7과 노란 반원
const SEVEN = 'M290 278H910V398L533 992H288L627 459H290Z';
const HALF = 'M571 992L850 549.5A238 238 0 0 1 966 754A238 238 0 0 1 728 992Z';
const MARK = `<svg width="1080" height="1080" viewBox="0 0 1254 1254" style="display:block"><rect width="1254" height="1254" fill="#1b2440"/><path fill="#fff4da" d="${SEVEN}"/><path fill="#ffd91a" d="${HALF}"/></svg>`;

module.exports = { MARK, SEVEN, HALF };
