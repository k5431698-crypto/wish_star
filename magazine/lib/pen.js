// 사람 손이 닿는 자리: 요일에 두른 동그라미와 빈칸에 적은 글씨.
// 같은 자리는 다시 그려도 같은 모양이고, 자리가 다르면 모양도 다르다.
const { esc, glue } = require('./text');

function dice(seed) {
  let n = 2166136261;
  for (const c of seed) n = Math.imul(n ^ c.codePointAt(0), 16777619);
  return () => { n = Math.imul(n ^ (n >>> 15), 2246822507) + 1 | 0; return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
}

// 한 바퀴를 조금 넘겨 돌면서 안으로 말리는 선. 점과 점 사이는 부드럽게 잇는다
function ring(seed, w, h) {
  const roll = dice(seed);
  const steps = w > h * 2 ? 13 : 9;
  const turn = Math.PI * 2 * (1.09 + roll() * 0.13);
  const from = -2.3 + roll() * 1.1;
  const blunt = w > h * 2 ? 0.42 : 1; // 길게 두를 때는 끝을 뭉툭하게 해서 양 끝 글자를 긋지 않는다
  const soft = (v) => Math.sign(v) * Math.abs(v) ** blunt;
  const at = Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + (turn * i) / steps;
    const r = 0.95 + (roll() - 0.5) * 0.09 - (i / steps) * 0.07;
    const reach = blunt < 1 ? 1 - (1 - r) * (h / w) * 2 : r; // 길어도 손이 떨리는 폭은 그대로다
    return [w / 2 + soft(Math.cos(a)) * (w / 2) * reach, h / 2 + soft(Math.sin(a)) * (h / 2) * r];
  });
  const p = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
  let d = `M${p(...at[0])}`;
  for (let i = 0; i < steps; i++) {
    const [a, b, c, e] = [at[i - 1] || at[i], at[i], at[i + 1], at[i + 2] || at[i + 1]];
    d += `C${p(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${p(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${p(...c)}`;
  }
  return `<svg class="ring" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${d}"/></svg>`;
}

// 다음 장 쪽을 가리키는 화살표. 몸통은 살짝 휘고 촉은 한 번에 꺾어 긋는다
function arrow(seed, w = 84, h = 36) {
  const roll = dice(seed);
  const jit = (v) => (roll() - 0.5) * v;
  const p = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const [x, y] = [w - 4 + jit(4), h / 2 + jit(6)];
  const d = `M${p(4 + jit(4), h / 2 + 5 + jit(6))}C${p(w * 0.32, h / 2 - 7 + jit(8))} ${p(w * 0.62, h / 2 + 8 + jit(8))} ${p(x, y)}`
    + `M${p(x - 19 + jit(4), y - 11 + jit(4))}L${p(x, y)}L${p(x - 16 + jit(4), y + 12 + jit(4))}`;
  return `<svg class="arrow" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${d}"/></svg>`;
}

// [바꿔 쓸 말]은 손글씨로 채운 빈칸이 된다
const fill = (s) => esc(glue(s)).replace(/\[([^\]\n]+)\]/g, '<i class="pen">$1</i>');
const blanks = (s) => String(s).split('\n').map((l) => `<span>${fill(l)}</span>`).join('');

module.exports = { ring, arrow, fill, blanks };
