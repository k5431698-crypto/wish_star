// 글자를 HTML에 넣기 전에 다듬는다
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 붙여 읽는 말은 줄 끝에서 갈라지지 않게 묶는다 (볼 수 있어요, 8시 30분, 한 번에)
const glue = (s) => String(s ?? '')
  .replace(/ 수 (?=있|없)/g, '\u00a0수\u00a0')
  .replace(/(\d시|\d월|\d번) (?=\d|출구)/g, '$1\u00a0')
  .replace(/(^|[\s\u00a0])(한|두|세|네|첫|몇|약|안|못|더|이|그) (?=\S)/g, '$1$2\u00a0')
  .replace(/([는은을]) (?=곳|날|것|길|때)/g, '$1\u00a0')
  .replace(/(\d[시분]) (?=전에|이후|안쪽)/g, '$1\u00a0')
  .replace(/(\d여) (?=\S)/g, '$1\u00a0')
  .replace(/(CC|BY|BY-SA) (?=BY|\d)/g, '$1\u00a0')
  .replace(/([가-힣]기) (?=전에)/g, '$1\u00a0')
  .replace(/([가-힣]) (?=(줘요|줍니다|주세요|줄게요|둬요|두세요|둔|봐요|보세요)([\s\u00a0.?!]|$))/g, '$1\u00a0')
  .replace(/([\])]) ?(?=[가-힣])/g, (m, b) => (m.length > 1 ? m : `${b}\u2060`)); // [저녁 7시]에

const lines = (s) => esc(glue(s)).replace(/\n/g, '<br>');
const flow = (s) => esc(glue(s)).replace(/\n/g, ' ');

module.exports = { esc, glue, lines, flow };
