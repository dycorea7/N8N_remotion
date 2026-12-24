// 장면 한 컷 연출: 장소 레이어 + 인물 + 사물 + 날씨 + 카메라. render(ctx, spec, t, dur, seed)
import { C2, H, M, TAU, W, box, canvas, circ, clamp, dk, ease, ell, glow, line, lt, mix, out, palette, Pal, rgba, rng, spring, vgrad } from './util';
import { makeWho, person, Who } from './people';
import { OBJECTS } from './objects';
import { Layer, Place, PLACES } from './places';
import { DrawSpec } from './spec';
const S = Math.sin, C = Math.cos;
type Built = { objs: string[]; p: Pal; pl: Place; who: { w: Who; x: number; h: number; flip: boolean }[]; seed: number; pan: number; push: number; bits: number[][] };
const cache = new Map<string, Built>();
let grain: HTMLCanvasElement | null = null;

function build(s: DrawSpec, seed: number, cast: number, low: boolean): Built {
  if (['hill', 'road'].includes(s.place)) s = { ...s, obj: s.obj.filter(o => o !== 'mountain') }; if (['forest', 'park'].includes(s.place)) s = { ...s, obj: s.obj.filter(o => o !== 'tree') };
  const key = JSON.stringify(s) + seed + '/' + cast + low; const hit = cache.get(key); if (hit) return hit;
  const r = rng(seed * 7919 + 13), mood = s.who[0]?.mood || '', p = palette(s.time, mood), pl = (PLACES[s.place] || PLACES.abstract)(p, r, { weather: s.weather, time: s.time });
  // low: 위쪽 절반에 글씨·카드가 올라가는 장면 → 인물·사물을 아래쪽에 작게 둔다
  const base = low ? (s.shot === 'wide' ? 640 : 690) : s.shot === 'close' ? 1480 : s.shot === 'mid' ? 930 : 800, seat = (q: string) => ['sit', 'work', 'tired'].includes(q);
  const two = s.who.length === 2, has = s.obj.length > 0;
  const who = s.who.map((q, i) => { // 같은 영상 안에서는 같은 성별·나이대면 같은 사람(얼굴·머리·옷)이 나온다
    const twin = i > 0 && s.who[0].kind === q.kind && (s.who[0].age >= 58) === (q.age >= 58) ? 50 : 0, id = cast * 31 + (q.kind === 'woman' ? 7 : 3) + (q.age >= 58 ? 11 : 0) + (q.suit ? 100 : 0) + twin;
    const w = makeWho(q.kind, q.age, q.pose, q.mood, rng(id), id % 97 + i, q.suit); let h = Math.min(base, two ? 840 : 1480) * (q.kind === 'woman' ? 0.955 : 1) * (q.kind === 'robot' ? 0.86 : 1); if (seat(q.pose)) h *= low ? 1.36 : 1.1; /* 글씨 장면: 앉은 얼굴이 자막 위로 올라오게 */ if (q.pose === 'meditate') h *= 1.3; const x = two ? (i ? 768 : 312) : q.pose === 'work' ? 400 : has ? (seed % 2 ? 392 : 690) : seat(q.pose) ? 590 : 540; return { w, h, x, flip: two ? i === 1 && !(s.who.every(z => ['walk', 'run'].includes(z.pose))) : x > 560 && has }; });
  const b: Built = { objs: s.obj, p, pl, who, seed, pan: (seed % 2 ? 1 : -1) * (s.shot === 'close' ? 0.5 : 1), push: seed % 3 === 2 ? -1 : 1, bits: Array.from({ length: 90 }, () => [r(), r(), r(), r()]) };
  if (cache.size > 3) cache.delete(cache.keys().next().value as string);   // 메모리: 앞 장면 레이어는 버린다
  cache.set(key, b); return b;
}

function obj(c: C2, name: string, x: number, y: number, k: number, t: number, at: number, p: Pal, hero: boolean, i: number) {
  const a = spring((t - at) / 0.75); if (t < at) return;
  const fy = S(t * 1.5 + i * 2) * 11;
  c.save(); c.translate(x, y + fy); glow(c, 0, 0, 200 * k, hero ? p.light : lt(p.sky[2], 0.3), (hero ? 0.5 : 0.34) * clamp(a)); c.scale(k * a, k * a); c.rotate(S(t * 0.9 + i) * 0.03);
  c.shadowColor = rgba(dk(p.near, 0.5), 0.45); c.shadowBlur = 26; c.shadowOffsetY = 16; c.save(); const [cv, o] = objLayer(); o.save(); o.translate(200, 200); OBJECTS[name](o, Math.max(0, t - at), i); o.restore(); c.drawImage(cv, -200, -200, 400, 400); c.restore(); c.restore();
}
let ol: [HTMLCanvasElement, C2] | null = null;
function objLayer(): [HTMLCanvasElement, C2] { if (!ol) ol = canvas(1000, 1000); const c = ol[1]; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 1000, 1000); c.lineCap = 'round'; c.lineJoin = 'round'; c.setTransform(2.5, 0, 0, 2.5, 0, 0); return ol; }

export function weather(c: C2, kind: string, t: number, b: { bits: number[][]; p: Pal; dust?: number }) {
  const P = b.bits, p = b.p;
  if (kind === 'rain') { c.save(); c.globalAlpha = 0.55; for (let i = 0; i < 90; i++) { const q = P[i], sp = 1500 + q[2] * 900, y = (q[1] * 2300 + t * sp) % 2300 - 200, x = q[0] * 1400 - 100 - y * 0.13; line(c, [[x, y], [x - 6 - q[2] * 6, y + 46 + q[2] * 44]], '#dbe8ff', 2.2 + q[2] * 2.4); } c.restore(); c.fillStyle = rgba('#24344f', 0.16); c.fillRect(0, 0, W, H); }
  else if (kind === 'snow') P.forEach((q, i) => { const y = (q[1] * 2100 + t * (90 + q[2] * 130)) % 2100 - 80, x = (q[0] * 1200 + S(t * 0.9 + i) * 34) - 60; c.globalAlpha = 0.5 + q[3] * 0.5; circ(c, x, y, 2.5 + q[2] * q[2] * 11, '#fff'); });
  else if (kind === 'leaves' || kind === 'petals') P.slice(0, 34).forEach((q, i) => { const y = (q[1] * 2100 + t * (130 + q[2] * 150)) % 2100 - 80, x = ((q[0] * 1300 - t * 80 + S(t * 1.4 + i) * 70) % 1300 + 1300) % 1300 - 90; c.save(); c.translate(x, y); c.rotate(t * (1 + q[3] * 2) + i); c.scale(1, 0.4 + 0.6 * Math.abs(S(t * 2 + i))); ell(c, 0, 0, 9 + q[2] * 12, 5 + q[2] * 6, kind === 'petals' ? ['#ffd0dc', '#ffe6ec'][i % 2] : ['#e07a3f', '#e9b44c', '#c8553d'][i % 3]); c.restore(); });
  else if (kind === 'confetti') P.forEach((q, i) => { const y = (q[1] * 2300 + t * (380 + q[2] * 320)) % 2300 - 200, x = q[0] * W + S(t * 2 + i) * 36; c.save(); c.translate(x, y); c.rotate(t * 5 * (q[3] - 0.5) + i); c.scale(1, S(t * 7 + i)); box(c, -9, -6, 18, 12, 2, ['#ef6f5c', '#ffd166', '#6fc3ff', '#7ddba3', '#c89af0'][i % 5]); c.restore(); });
  else if (kind === 'embers' || kind === 'sparkle') P.slice(0, 46).forEach((q, i) => { const y = H - ((q[1] * 2000 + t * (70 + q[2] * 120)) % 2000), x = q[0] * W + S(t + i) * 30; glow(c, x, y, 14 + q[2] * 22, kind === 'embers' ? '#ff9a4a' : '#ffe9a8', 0.5 + 0.5 * S(t * 4 + i * 3)); });
  else if (kind === 'fog') for (let i = 0; i < 4; i++) { const x = ((i * 460 + t * (26 + i * 9)) % 1900) - 400; const g = c.createRadialGradient(x, 1480 + i * 70, 0, x, 1480 + i * 70, 560); g.addColorStop(0, 'rgba(232,240,248,.32)'); g.addColorStop(1, 'rgba(232,240,248,0)'); c.fillStyle = g; c.fillRect(0, 800, W, 1200); }
  c.globalAlpha = 1;
  // 공기 중 먼지
  c.save(); c.globalCompositeOperation = 'screen'; P.slice(0, Math.round(26 * (b.dust ?? 1))).forEach((q, i) => { const x = (q[0] * W + t * (8 + q[2] * 14) * (i % 2 ? 1 : -1) + W) % W, y = (q[1] * H - t * (10 + q[3] * 16) + H) % H; circ(c, x, y, 1.4 + q[2] * q[2] * 6, rgba(p.light, 0.12 + 0.2 * Math.abs(S(t * 1.3 + i)))); }); c.restore();
}

export function render(c: C2, s: DrawSpec, t: number, dur: number, seed: number, cast = 1, low = false) {
  const b = build(s, seed, cast, low); if (b.objs !== s.obj) s = { ...s, obj: b.objs }; const { p, pl } = b, u = clamp(t / Math.max(0.5, dur)), e = b.push > 0 ? u : 1 - u;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.lineJoin = 'round';
  const cam = (d: number, f: () => void) => { const k = 1 + e * (0.03 + 0.1 * d), x = b.pan * (2 * u - 1) * 44 * d + S(t * 0.8) * 3 * d, y = S(t * 0.65 + 1) * 3 * d; c.save(); c.translate(W / 2 + x, 1150 + y); c.scale(k, k); c.translate(-W / 2, -1150); f(); c.restore(); };
  const lay = (l: Layer) => cam(l.d, () => { const q = l.drift ? (t * l.drift) % 60 - 30 : 0; c.drawImage(l.cv, -M + q, -M); });
  pl.layers.forEach(l => { lay(l); if (pl.live && pl.liveD != null && Math.abs(pl.liveD - l.d) < 0.001) cam(l.d, () => pl.live!(c, t, l.d)); });
  if (pl.live && pl.liveD != null && !pl.layers.some(l => Math.abs(pl.liveD! - l.d) < 0.001)) cam(pl.liveD, () => pl.live!(c, t, pl.liveD!));
  if (s.weather === 'rain' && pl.indoor && pl.window) pl.window.forEach(([x, y, w, h]) => cam(0.3, () => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha = 0.5; for (let i = 0; i < 46; i++) { const q = b.bits[i], yy = y + ((q[1] * h * 1.3 + t * (700 + q[2] * 500)) % (h * 1.3)) - 40; line(c, [[x + q[0] * w, yy], [x + q[0] * w - 7, yy + 34]], '#e3edff', 2); } c.restore(); }));
  const G = low ? 1765 : pl.ground, close = !low && s.shot === 'close' && s.who.length === 1;
  // 인물이 배경에 묻히지 않게 뒤에 은은한 빛
  if (s.who.length) { c.save(); b.who.forEach(q => glow(c, q.x, G - q.h * 0.55, q.h * 0.62, mix(p.light, p.sky[2], 0.4), p.night ? 0.2 : 0.16)); c.restore(); }
  cam(1, () => {
    b.who.forEach((q, i) => {
      const walk = q.w.pose === 'walk' ? (t - dur / 2) * 46 : q.w.pose === 'run' ? (t - dur / 2) * 80 : 0;
      const y = close ? G + q.h * 0.47 : G + i * 6, k = q.h / 660;
      if (q.w.pose === 'work') { c.save(); c.translate(q.x, y); deskBack(c, k, p); c.restore(); }
      person(c, q.w, q.x + walk * (q.flip ? -1 : 1), y, q.h, q.flip, t + i * 1.7, p, pl.light, p.night && pl.indoor ? undefined : p.light);
      if (q.w.pose === 'work') { c.save(); c.translate(q.x, y); deskFront(c, k, p, t); c.restore(); }
    });
    const n = s.obj.length, W0 = b.who[0];
    if (!s.who.length) { if (n && low) { obj(c, s.obj[0], n > 1 ? 380 : 540, 1470, n > 1 ? 1.75 : 2.1, t, 0, p, true, 0); if (n > 1) obj(c, s.obj[1], 790, 1430, 1.45, t, 0.3, p, false, 1); if (n > 2) obj(c, s.obj[2], 600, 1200, 0.8, t, 0.6, p, false, 2); } else if (n) { obj(c, s.obj[0], 540, n > 1 ? 1120 : 1140, n > 1 ? 2.25 : 2.7, t, 0, p, true, 0); if (n > 1) obj(c, s.obj[1], 850, 800, 1.2, t, 0.4, p, false, 1); if (n > 2) obj(c, s.obj[2], 236, 860, 1.12, t, 0.7, p, false, 2); } }
    else if (s.who.length === 2) { if (n) obj(c, s.obj[0], 540, low ? G - 600 : G - 820, low ? 0.95 : 1.35, t, 0.25, p, true, 0); if (n > 1) obj(c, s.obj[1], 540, low ? G - 330 : G - 470, low ? 0.75 : 0.85, t, 0.6, p, false, 1); }
    else { const side = W0.w.pose === 'work' ? 1 : W0.flip ? -1 : 1, X = side > 0 ? 806 : 274; if (low) { const seatd = ['sit', 'tired'].includes(W0.w.pose), up = W0.w.pose === 'work' ? 640 : seatd ? 300 : 430; if (n) obj(c, s.obj[0], X, G - up, n > 1 ? 1.25 : 1.5, t, 0.18, p, true, 0); if (n > 1) obj(c, s.obj[1], side > 0 ? 150 : 930, G - 470, 0.9, t, 0.5, p, false, 1); return; } if (n) obj(c, s.obj[0], X, G - (W0.w.pose === 'work' ? 760 : 560), n > 1 ? 1.5 : 1.75, t, 0.18, p, true, 0); if (n > 1) obj(c, s.obj[1], X + side * 20, G - (W0.w.pose === 'work' ? 1010 : 930), 1.1, t, 0.5, p, false, 1); if (n > 2) obj(c, s.obj[2], 540 - side * 330, G - 1010, 0.95, t, 0.8, p, false, 2); }
  });
  weather(c, pl.indoor && ['rain', 'snow', 'leaves', 'petals', 'fog'].includes(s.weather) ? '' : s.weather, t, b);
  // 색 보정·가장자리 어둡게·필름 입자
  c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = vgrad(c, 0, H, [rgba(p.sky[2], 0.22), rgba(p.light, 0.14), rgba(p.near, 0.3)]); c.fillRect(0, 0, W, H); c.restore();
  finish(c, t, p.night);
}
/** 가장자리 어둡게 + 필름 입자 */
export function finish(c: C2, t: number, night: boolean, k = 1, film = true) {
  const v = c.createRadialGradient(540, 980, 620, 540, 980, 1330); v.addColorStop(0, 'rgba(6,6,20,0)'); v.addColorStop(1, `rgba(6,6,20,${(night ? 0.5 : 0.34) * k})`); c.fillStyle = v; c.fillRect(0, 0, W, H); if (!film) return;
  if (!grain) { const [g, x] = canvas(256, 256), im = x.createImageData(256, 256), r = rng(5); for (let i = 0; i < im.data.length; i += 4) { const q = r() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = q; im.data[i + 3] = 9; } x.putImageData(im, 0, 0); grain = g; }
  const fr = Math.floor(t * 12); c.save(); c.globalCompositeOperation = 'overlay'; for (let y = -(fr * 97 % 256); y < H; y += 256) for (let x = -(fr * 61 % 256); x < W; x += 256) c.drawImage(grain, x, y); c.restore();
}
function deskBack(c: C2, k: number, p: Pal) { c.save(); c.scale(k, k); box(c, 372, -284, 16, 284, 3, dk(p.wood, 0.45)); c.restore(); }
function deskFront(c: C2, k: number, p: Pal, t: number) {
  c.save(); c.scale(k, k); const w = lt(p.wood, 0.08); box(c, 130, -290, 292, 18, 5, w); box(c, 130, -290, 292, 5, 3, rgba(p.light, 0.5)); box(c, 150, -272, 14, 272, 3, dk(p.wood, 0.3)); box(c, 394, -272, 14, 272, 3, dk(p.wood, 0.3));
  // 옆에서 본 노트북 + 화면 빛
  box(c, 196, -300, 118, 10, 4, '#aab3c9'); c.save(); c.translate(312, -298); c.rotate(0.24); box(c, -5, -96, 9, 98, 4, '#8a94ad'); c.restore(); glow(c, 300, -350, 190, '#9fd0ff', 0.4 + 0.05 * S(t * 7));
  box(c, 352, -322, 30, 32, 6, '#e07a5f'); c.restore();
}
