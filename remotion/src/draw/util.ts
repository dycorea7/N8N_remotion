// 코드 그림 엔진 공통 도구 (캔버스 2D). AI 모델을 쓰지 않는다.
export const W = 1080, H = 1920, M = 140;            // M = 카메라 이동용 여백
export type C2 = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const out = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const spring = (t: number) => { t = clamp(t); return t === 0 ? 0 : t === 1 ? 1 : 1 + Math.pow(2, -9 * t) * Math.sin((t * 8 - 0.75) * (TAU / 3)); };
export function rng(seed: number) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const p2 = (h: string) => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
export const mix = (a: string, b: string, t: number) => { const x = p2(a), y = p2(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };
export const rgba = (h: string, a: number) => { const x = p2(h); return `rgba(${x[0]},${x[1]},${x[2]},${a})`; };
export const dk = (h: string, t: number) => mix(h, '#05060f', t);
export const lt = (h: string, t: number) => mix(h, '#ffffff', t);

export function canvas(w: number, h: number): [HTMLCanvasElement, C2] { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return [c, c.getContext('2d')!]; }
/** 카메라 여백까지 포함한 레이어 한 장 */
export function layer(draw: (c: C2) => void): HTMLCanvasElement { const [cv, c] = canvas(W + 2 * M, H + 2 * M); c.translate(M, M); c.lineCap = 'round'; c.lineJoin = 'round'; draw(c); return cv; }
export function vgrad(c: C2, y0: number, y1: number, stops: string[], pos?: number[]) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(pos ? pos[i] : i / (stops.length - 1), s)); return g; }
export function hgrad(c: C2, x0: number, x1: number, stops: string[]) { const g = c.createLinearGradient(x0, 0, x1, 0); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
export function glow(c: C2, x: number, y: number, r: number, col: string, a = 1, op: GlobalCompositeOperation = 'screen') {
  c.save(); c.globalCompositeOperation = op; const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(0.25, rgba(col, a * 0.5)); g.addColorStop(0.6, rgba(col, a * 0.13)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore();
}
export function rr(c: C2, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); (c as any).roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); }
export function box(c: C2, x: number, y: number, w: number, h: number, r: number, fill: any) { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); }
export function circ(c: C2, x: number, y: number, r: number, fill: any) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = fill; c.fill(); }
export function ell(c: C2, x: number, y: number, rx: number, ry: number, fill: any, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); c.fillStyle = fill; c.fill(); }
export function poly(c: C2, pts: number[][], fill?: any) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } }
export function line(c: C2, pts: number[][], col: any, w: number) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
/** 점들을 부드럽게 잇는 닫힌 면 */
export function blob(c: C2, pts: number[][], fill?: any) {
  const n = pts.length; c.beginPath();
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!i) { const z = pts[n - 1]; c.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); } c.quadraticCurveTo(a[0], a[1], mx, my); }
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}
/** 굵기가 변하는 팔다리 */
export function limb(c: C2, pts: number[][], ws: number[], fill: any) {
  c.fillStyle = fill;
  for (let i = 0; i < pts.length; i++) { c.beginPath(); c.arc(pts[i][0], pts[i][1], ws[i] / 2, 0, TAU); c.fill(); }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d, a = ws[i] / 2, b = ws[i + 1] / 2;
    c.beginPath(); c.moveTo(x0 + nx * a, y0 + ny * a); c.lineTo(x1 + nx * b, y1 + ny * b); c.lineTo(x1 - nx * b, y1 - ny * b); c.lineTo(x0 - nx * a, y0 - ny * a); c.closePath(); c.fill();
  }
}

/** 시간대·날씨별 색 */
export type Pal = { sky: string[]; far: string; mid: string; near: string; light: string; amb: string; ambA: number; wall: string[]; floor: string[]; night: boolean; win: string; lamp: boolean; wood: string };
export function palette(time: string, mood: string): Pal {
  const P: Record<string, Pal> = {
    night: { sky: ['#070b22', '#141f52', '#33407f', '#6a5a9c'], far: '#27336b', mid: '#18214d', near: '#0b1030', light: '#ffc878', amb: '#2b3a86', ambA: 0.2, wall: ['#1b2350', '#2b3263'], floor: ['#2a2b52', '#12142f'], night: true, win: '#ffd88f', lamp: true, wood: '#4a3a55' },
    evening: { sky: ['#251a55', '#74397f', '#e56a61', '#ffc074'], far: '#a5557c', mid: '#5b3268', near: '#28194a', light: '#ffb466', amb: '#7a2f6b', ambA: 0.17, wall: ['#54345f', '#8a4e68'], floor: ['#7c4a5c', '#33204a'], night: false, win: '#ffe0a0', lamp: true, wood: '#6e4152' },
    dawn: { sky: ['#4a5c9e', '#a58fc4', '#f5b8a8', '#ffe9c4'], far: '#b9a3cb', mid: '#7a79ad', near: '#3c4478', light: '#ffe2b0', amb: '#6a6ab0', ambA: 0.18, wall: ['#a697bd', '#dcbfc0'], floor: ['#c3a4ab', '#6d6392'], night: false, win: '#fff0cc', lamp: false, wood: '#a17f8c' },
    day: { sky: ['#2c7fd0', '#6db6ee', '#bfe4fb', '#eefaff'], far: '#a3c9e6', mid: '#5f97bd', near: '#2c5a78', light: '#fff3cf', amb: '#5b8fc8', ambA: 0.08, wall: ['#dfe9ee', '#f6f1e4'], floor: ['#e0c8a4', '#a98a68'], night: false, win: '#e6f6ff', lamp: false, wood: '#c69a6b' },
    gray: { sky: ['#2c394b', '#4d6075', '#8397a8', '#b9c5cc'], far: '#74879a', mid: '#4a5c70', near: '#26323f', light: '#dfe8f0', amb: '#33485f', ambA: 0.26, wall: ['#4b5a6b', '#77889a'], floor: ['#6b7887', '#2f3a47'], night: false, win: '#f3dca6', lamp: true, wood: '#5e5a63' },
  };
  const k = P[time] ? time : 'evening';
  const p = { ...P[k] };
  if (mood === 'sad' && k === 'day') return { ...P.gray };
  return p;
}
