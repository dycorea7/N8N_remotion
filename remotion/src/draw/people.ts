// 관절이 있는 사람 그리기: 발끝이 (0,0), 키 660. 표정·머리·옷·자세를 바꿔 쓴다.
import { C2, TAU, blob, canvas, circ, clamp, dk, ell, lerp, limb, line, lt, mix, rgba, rr, Pal, box } from './util';

export type Who = { kind: 'man' | 'woman' | 'robot'; age: number; pose: string; mood: string; hair: string; hairCol: string; skin: string; top: string; topCol: string; botCol: string; shoe: string; glasses: boolean; skirt: boolean; inner: string; seed: number };

const TOPS = ['#e07a5f', '#3d6fb4', '#4f8f7b', '#e9b44c', '#8d6cab', '#c8553d', '#5a7fa8', '#d98ca0', '#efe3cf', '#6b7a4b'];
export function makeWho(kind: any, age: number, pose: string, mood: string, r: () => number, seed: number, suit = false): Who {
  const w = kind === 'woman', old = age >= 58;
  const pick = (a: any[]) => a[Math.floor(r() * a.length)];
  return {
    kind, age, pose, mood, seed,
    hair: w ? (old ? 'perm' : pick(['bob', 'long', 'bun', 'pony'])) : old ? 'short' : pick(['side', 'crop', 'side']),
    hairCol: old ? pick(['#c9ccd3', '#aeb2bd']) : age >= 45 ? '#3b3338' : pick(['#1e1a22', '#2b211f', '#3a2a24']),
    skin: pick(['#f3c9a5', '#efbf98', '#f6d2b3']),
    top: suit ? 'suit' : pick(w ? ['knit', 'shirt', 'coat', 'knit'] : ['knit', 'shirt', 'hoodie', 'coat']),
    topCol: suit ? pick(['#2f3f63', '#3a3f4d', '#54505f']) : pick(TOPS), botCol: pick(['#33415f', '#3b3a48', '#5b4d49', '#2b3247', '#77705f']),
    shoe: pick(['#f2f0ea', '#2a2530', '#7a4a35']), glasses: r() < (old ? 0.6 : 0.22), skirt: w && r() < 0.35, inner: pick(['#f7f4ec', '#dfe7ef', '#f3e6d0']),
  };
}

type Pose = { x: number; y: number; lean: number; tilt: number; turn: number; aL: number[]; aR: number[]; lL: number[]; lR: number[]; hold?: string; front?: 'R' | 'L' | 'both'; nod: number; talk: number; seat?: boolean; lie?: boolean };
const S = Math.sin;
/** 자세 (초 단위 시간 t). 각도: 0 = 아래로, + = 화면 오른쪽 */
export function poseAt(name: string, t: number, k: number): Pose {
  const br = S(t * 2.1 + k), sw = S(t * 1.1 + k * 2);
  const b: Pose = { x: 0, y: 0, lean: sw * 0.012, tilt: sw * 0.03, turn: 0.35, aL: [-0.16 + br * 0.015, 0.14], aR: [0.16 - br * 0.015, -0.14], lL: [-0.07, 0.02], lR: [0.08, -0.02], nod: br * 1.6, talk: 0 };
  switch (name) {
    case 'walk': case 'run': {
      const f = name === 'run' ? 9.5 : 5.6, A = name === 'run' ? 0.8 : 0.46, p = t * f + k, s = S(p), c = Math.cos(p);
      const kn = (q: number) => -(name === 'run' ? 1.25 : 0.62) * Math.max(0, S(q + 0.9)) - 0.06;
      return { ...b, turn: 0.8, lean: name === 'run' ? 0.2 : 0.05, lL: [s * A, kn(p + Math.PI / 2 + 1.1)], lR: [-s * A, kn(p + Math.PI * 1.5 + 1.1)], aL: [-s * A * 0.9, name === 'run' ? 1.5 : 0.35], aR: [s * A * 0.9, name === 'run' ? 1.5 : 0.35], nod: Math.abs(c) * (name === 'run' ? 12 : 5), y: -Math.abs(c) * (name === 'run' ? 14 : 4) };
    }
    case 'think': return { ...b, turn: 0.45, tilt: 0.08 + sw * 0.03, aR: [-0.12, 3.02 + br * 0.03], aL: [0.3, 1.32], front: 'both' };
    case 'worry': return { ...b, turn: 0.1, lean: 0.03, tilt: sw * 0.08, aL: [-1.28 + br * 0.03, 1.28 + 2.68], aR: [1.28 - br * 0.03, -1.28 - 2.68], front: 'both', nod: 4 + br * 2 };
    case 'sad': return { ...b, turn: 0.5, lean: 0.09, tilt: 0.24 + br * 0.02, aL: [-0.02, 0.05], aR: [0.1, 0.02], nod: 14 + br * 2.4, lL: [-0.05, 0.02], lR: [0.05, -0.02] };
    case 'phone': return { ...b, turn: 0.4, tilt: 0.16 + sw * 0.03, aR: [0.3, -2.0 + S(t * 3) * 0.02], aL: [-0.14, 0.12], hold: 'phone', front: 'R', nod: 8 + br };
    case 'point': return { ...b, turn: 0.6, aR: [1.62 + S(t * 2.6) * 0.05, 0.12], aL: [-0.34, 0.95], front: 'R', talk: 1 };
    case 'cheer': { const j = Math.abs(S(t * 5)); return { ...b, turn: 0.05, y: -j * 26, aL: [-2.45 - j * 0.2, -0.32], aR: [2.45 + j * 0.2, 0.32], lL: [-0.14, 0.06], lR: [0.14, -0.06], tilt: S(t * 2.5) * 0.06 }; }
    case 'explain': return { ...b, turn: 0.3, aR: [0.45 + S(t * 2.3) * 0.12, 1.25 + S(t * 3.1) * 0.22], aL: [-0.45 + S(t * 1.9) * 0.08, -1.05 + S(t * 2.7 + 1) * 0.2], talk: 1, tilt: S(t * 1.7) * 0.05 };
    case 'arms': return { ...b, turn: 0.25, aL: [0.12, 1.42], aR: [-0.12, -1.42], front: 'both', tilt: sw * 0.04 };
    case 'reach': return { ...b, turn: 0.55, lean: 0.05, aR: [2.3 + S(t * 1.6) * 0.06, 0.25], aL: [-0.2, 0.2], tilt: -0.12 };
    case 'stretch': { const u = 0.5 + 0.5 * S(t * 1.5); return { ...b, turn: 0, aL: [-2.75 - 0.1 * u, 0.5], aR: [2.75 + 0.1 * u, -0.5], lean: S(t * 0.9) * 0.09, tilt: S(t * 0.9) * 0.08, lL: [-0.13, 0.04], lR: [0.13, -0.04] }; }
    case 'carry': return { ...b, turn: 0.45, aL: [-0.12, 1.45], aR: [0.12, -1.45], hold: 'box', front: 'both', lean: -0.03 };
    case 'read': return { ...b, turn: 0.3, tilt: 0.14, aL: [-0.24, 1.5], aR: [0.24, -1.5], hold: 'book', front: 'both', nod: 8 + br };
    case 'sit': return { ...b, seat: true, turn: 0.5, lL: [1.42, -1.38], lR: [1.5, -1.45], aL: [0.4, 0.75], aR: [0.5, 0.7], front: 'R', nod: 4 + br * 2, tilt: 0.06 + sw * 0.03 };
    case 'work': return { ...b, seat: true, turn: 0.85, lean: 0.06, lL: [1.42, -1.38], lR: [1.5, -1.45], aL: [0.62, 0.95 + S(t * 9) * 0.03], aR: [0.68, 0.92 + S(t * 9 + 2) * 0.03], front: 'R', nod: 6 + br * 1.5, tilt: 0.08 };
    case 'tired': return { ...b, seat: true, turn: 0.4, lean: 0.24, tilt: 0.36 + br * 0.015, lL: [1.3, -1.25], lR: [1.45, -1.4], aL: [0.62, 0.5], aR: [0.72, 0.45], front: 'R', nod: 20 + br * 3 };
    case 'meditate': return { ...b, turn: 0, lie: false, aL: [-0.62, 0.95], aR: [0.62, -0.95], front: 'both', nod: br * 2.4, tilt: 0 };
    case 'talk': return { ...b, turn: 0.6, aR: [0.5 + S(t * 2.2 + k) * 0.12, 1.35 + S(t * 3 + k) * 0.2], front: 'R', talk: 1, tilt: S(t * 2 + k) * 0.05 };
  }
  return b;
}

const UA = 108, FA = 101, TH = 152, SH = 150;
const at = (p: number[], len: number, a: number) => [p[0] + S(a) * len, p[1] + Math.cos(a) * len];

function hand(c: C2, p: number[], a: number, col: string, near: boolean) {
  c.save(); c.translate(p[0], p[1]); c.rotate(-a); box(c, -11, -6, 22, 30, 11, col); limb(c, [[near ? 9 : -9, 4], [near ? 14 : -14, 16]], [9, 7], col); c.restore();
}
function shoe(c: C2, p: number[], a: number, dir: number, col: string) {
  c.save(); c.translate(p[0], p[1]); c.rotate(-a * 0.6); c.scale(dir, 1); blob(c, [[-16, -14], [12, -14], [30, -2], [46, 4], [48, 17], [16, 18], [-18, 18]], col); box(c, -17, 12, 64, 7, 3, dk(col, 0.45)); c.restore();
}

function face(c: C2, w: Who, P: Pose, t: number) {
  // 얼굴 중심 (0,0). 폭 78, 높이 96
  const f = P.turn * 15, sk = w.skin, wom = w.kind === 'woman', ink = '#2a1f2b';
  const smile = ({ happy: 1, calm: 0.45, sad: -0.8, worry: -0.55, angry: -0.5, surprise: 0, tired: -0.35 } as any)[w.mood] ?? 0.25;
  ell(c, -40 + f * 0.7, 6, 9, 13, dk(sk, 0.12)); if (P.turn < 0.5) ell(c, 40 + f * 0.7, 6, 9, 13, dk(sk, 0.08));
  blob(c, [[-40, -40], [0, -54], [40, -40], [42, 2], [33 + f * 0.2, 32], [12 + f * 0.5, 49], [-6 + f * 0.5, 49], [-31, 32], [-42, 2]], sk);
  // 볼
  c.globalAlpha = 0.32; ell(c, -21 + f, 19, 10, 6, '#ee7f70'); ell(c, 25 + f * 0.8, 19, 9, 6, '#ee7f70'); c.globalAlpha = 1;
  const bl = ((t + w.seed * 0.7) % 3.4) < 0.13 || w.mood === 'sleep' ? 1 : 0, half = w.mood === 'tired' ? 0.45 : w.mood === 'sad' ? 0.25 : 0;
  [-1, 1].forEach(s => {
    const x = s * 17 + f, y = 2;
    if (bl || w.mood === 'happy' && w.seed % 2) { c.beginPath(); c.arc(x, w.mood === 'happy' && !bl ? y + 4 : y - 2, 7, w.mood === 'happy' && !bl ? Math.PI * 1.1 : 0.15, w.mood === 'happy' && !bl ? Math.PI * 1.9 : Math.PI - 0.15); c.strokeStyle = ink; c.lineWidth = 3.4; c.stroke(); }
    else {
      const big = w.mood === 'surprise' ? 1.35 : 1;
      ell(c, x, y, 5.6 * big, 7.8 * big, ink); circ(c, x + 1.8, y - 2.6, 2.1, '#fff');
      if (half) { c.fillStyle = sk; c.fillRect(x - 9, y - 11, 18, 11 * half + 3); line(c, [[x - 7, y - 8 + 11 * half], [x + 7, y - 8 + 11 * half]], ink, 3); }
      else if (wom) line(c, [[x - 7, y - 6 * big], [x, y - 9 * big], [x + 8, y - 6 * big]], ink, 3);
    }
    // 눈썹
    const up = w.mood === 'surprise' ? -7 : 0, sl = ({ sad: -5, worry: -6, angry: 6, tired: -3 } as any)[w.mood] || 0;
    line(c, [[x - 9, y - 18 + up + (s < 0 ? sl * -0.5 : sl)], [x + 9, y - 18 + up + (s < 0 ? sl : sl * -0.5)]], w.age >= 58 ? '#8d8f98' : dk(w.hairCol, 0.2), wom ? 3.4 : 4.8);
  });
  line(c, [[f * 1.35 + 1, 6], [f * 1.35 + 5, 16], [f * 1.35 - 1, 18]], dk(sk, 0.28), 2.6);
  const mx = f * 1.15, my = 31, op = P.talk ? Math.max(0, S(t * 13 + w.seed) * 0.6 + S(t * 7.7) * 0.5) : 0;
  if (w.mood === 'surprise') ell(c, mx, my + 1, 6, 8, '#7c2f37');
  else if (op > 0.12) { ell(c, mx, my, 9, 2.5 + 6 * op, '#7c2f37'); ell(c, mx, my + 3 * op, 5, 2 * op, '#e07a7a'); }
  else { c.beginPath(); c.moveTo(mx - 10, my - smile * 2.5); c.quadraticCurveTo(mx, my + smile * 8, mx + 10, my - smile * 2.5); c.strokeStyle = '#93413f'; c.lineWidth = 3.4; c.stroke(); }
  if (w.age >= 58) { c.globalAlpha = 0.4; line(c, [[-28 + f, 12], [-25 + f, 17]], dk(sk, 0.4), 2); line(c, [[29 + f, 12], [27 + f, 17]], dk(sk, 0.4), 2); line(c, [[-15 + f, 22], [-17 + f, 33]], dk(sk, 0.4), 2); line(c, [[16 + f, 22], [18 + f, 33]], dk(sk, 0.4), 2); c.globalAlpha = 1; }
  if (w.glasses) { c.strokeStyle = '#3a2f36'; c.lineWidth = 3; [-17, 17].forEach(x => { rr(c, x + f - 13, -10, 26, 24, 10); c.stroke(); }); line(c, [[-4 + f, 0], [4 + f, 0]], '#3a2f36', 3); line(c, [[-30 + f, -1], [-41 + f * 0.7, 0]], '#3a2f36', 3); }
}
function hairBack(c: C2, w: Who, sway: number) {
  const h = dk(w.hairCol, 0.18);
  if (w.hair === 'long') blob(c, [[-50, -40], [0, -66], [50, -40], [54, 20], [52 + sway, 96], [20 + sway, 104], [-24 + sway, 104], [-54 + sway, 96], [-55, 20]], h);
  if (w.hair === 'bob') blob(c, [[-50, -40], [0, -66], [50, -40], [55, 10], [47, 48], [0, 40], [-48, 48], [-56, 10]], h);
  if (w.hair === 'pony') blob(c, [[-34, -46], [-58, -34], [-74 + sway * 0.4, 6], [-70 + sway, 62], [-56 + sway, 66], [-50, 10]], h);
  if (w.hair === 'bun') circ(c, -22, -66, 21, h);
  if (w.hair === 'perm') for (let i = 0; i < 9; i++) circ(c, S(i * 0.72 - 2.9) * 47, -16 - Math.cos(i * 0.72 - 2.9) * 40, 19, h);
}
function hairFront(c: C2, w: Who, P: Pose) {
  const h = w.hairCol, f = P.turn * 6;
  if (w.hair === 'crop' || w.hair === 'short') blob(c, [[-45, 2], [-47, -34], [-26, -60], [8, -64], [38, -52], [47, -28], [45, 0], [38 + f, -22], [18 + f, -33], [-14 + f, -32], [-34 + f, -20]], h);
  else if (w.hair === 'side') { blob(c, [[-45, 4], [-49, -34], [-28, -64], [10, -70], [42, -54], [49, -26], [45, 2], [38 + f, -18], [26 + f, -30], [-4 + f, -22], [-26 + f, -34], [-36 + f, -16]], h); blob(c, [[-20 + f, -56], [14 + f, -64], [40 + f, -40], [24 + f, -28], [-2 + f, -26]], lt(h, 0.08)); }
  else if (w.hair === 'perm') for (let i = 0; i < 8; i++) circ(c, S(i * 0.5 - 1.75) * 43, -14 - Math.cos(i * 0.5 - 1.75) * 41, 16, i % 2 ? h : lt(h, 0.1));
  else { blob(c, [[-46, 24], [-51, -28], [-28, -64], [6, -70], [40, -58], [51, -26], [46, 24], [40 + f * 0.6, -4], [30 + f, -26], [4 + f, -36], [-24 + f, -22], [-37 + f * 0.6, -2]], h); c.globalAlpha = 0.35; blob(c, [[-10, -62], [16, -64], [34, -46], [14, -50]], lt(h, 0.35)); c.globalAlpha = 1; }
}

/** 몸 전체를 자기 레이어에 그린 뒤 빛(가장자리 빛·그늘)을 입혀 돌려준다 */
const BW = 760, BH = 960, OX = 380, OY = 880;
let tmp: [HTMLCanvasElement, C2][] = [];
const scratch = (i: number) => { if (!tmp[i]) { tmp[i] = canvas(BW, BH); } const [cv, c] = tmp[i]; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, BW, BH); c.lineCap = 'round'; c.lineJoin = 'round'; return tmp[i]; };

export function person(g: C2, w: Who, x: number, y: number, h: number, flip: boolean, t: number, pal: Pal, lightFrom = 1, glowCol?: string) {
  if (w.kind === 'robot') return robot(g, w, x, y, h, flip, t, pal);
  const [cv, c] = scratch(0); c.translate(OX, OY);
  const P = poseAt(w.pose, t, w.seed % 7), wom = w.kind === 'woman', top = w.topCol, topD = dk(top, 0.2), bot = w.botCol, botD = dk(bot, 0.25);
  const shw = wom ? 50 : 62, hw = wom ? 36 : 38, med = w.pose === 'meditate';
  const hipY = P.seat ? -196 : med ? -64 : -318;
  const hip = [P.x, hipY + P.y], lean = P.lean;
  const up = (d: number, off = 0) => [hip[0] + S(lean) * d + Math.cos(lean) * off, hip[1] - Math.cos(lean) * d + S(lean) * off];
  const shY = 212, neck = up(shY + 16), head = [up(shY + 77)[0] + S(P.tilt) * 22 + P.turn * 5, up(shY + 77)[1] + P.nod];
  const sL = up(shY - 25, -shw + 8), sR = up(shY - 25, shw - 8);
  const eL = at(sL, UA, P.aL[0]), hL = at(eL, FA, P.aL[0] + P.aL[1]), eR = at(sR, UA, P.aR[0]), hR = at(eR, FA, P.aR[0] + P.aR[1]);
  const sleeve = w.top === 'coat' || w.top === 'suit' ? [36, 32, 27] : w.top === 'hoodie' || w.top === 'knit' ? [37, 34, 28] : [33, 29, 24];
  const arm = (s: number[], e: number[], hd: number[], a: number, near: boolean) => { hand(c, hd, a, near ? w.skin : dk(w.skin, 0.1), near); limb(c, [s, e, [lerp(e[0], hd[0], 0.92), lerp(e[1], hd[1], 0.92)]], sleeve, near ? top : topD); c.globalAlpha = 0.5; line(c, [[lerp(e[0], hd[0], 0.86) - 8, lerp(e[1], hd[1], 0.86)], [lerp(e[0], hd[0], 0.86) + 8, lerp(e[1], hd[1], 0.86)]], dk(top, 0.35), 2.5); c.globalAlpha = 1; };
  const leg = (off: number, a: number[], near: boolean) => {
    const p0 = [hip[0] + off, hip[1] + 6], k = at(p0, TH, a[0]), f = at(k, SH, a[0] + a[1]), col = near ? bot : botD;
    shoe(c, [f[0], f[1] + 2], a[0] + a[1], P.turn >= 0 ? 1 : -1, near ? w.shoe : dk(w.shoe, 0.2));
    if (w.skirt && !P.seat) limb(c, [p0, k, f], [34, 26, 20], near ? w.skin : dk(w.skin, 0.12)); else { limb(c, [p0, k, f], [wom ? 50 : 54, wom ? 38 : 43, 33], col); }
  };
  if (P.seat) seatOf(c, w, hip);
  hairBack2(c);
  const fr = P.front;
  if (fr !== 'both' && fr !== 'L') arm(sL, eL, hL, P.aL[0] + P.aL[1], false);
  if (med) { // 가부좌
    [[-1], [1]].forEach(([s]) => { limb(c, [[hip[0] + s * 26, hip[1] + 14], [hip[0] + s * 136, hip[1] + 44]], [56, 44], s < 0 ? botD : bot); });
    limb(c, [[hip[0] - 132, hip[1] + 46], [hip[0] + 52, hip[1] + 56]], [42, 32], botD); limb(c, [[hip[0] + 132, hip[1] + 46], [hip[0] - 52, hip[1] + 58]], [42, 32], bot);
  } else { leg(-hw * 0.5, P.lL, false); leg(hw * 0.5, P.lR, true); }
  if (w.skirt && !P.seat && !med) { const sw = S(t * 2) * 4; blob(c, [[hip[0] - hw - 2, hip[1] - 24], [hip[0] + hw + 2, hip[1] - 24], [hip[0] + hw + 34 + sw, hip[1] + 170], [hip[0] + sw, hip[1] + 182], [hip[0] - hw - 34 + sw, hip[1] + 170]], bot); }
  // 몸통
  const long = w.top === 'coat' && !P.seat && !med ? 120 : 0, hem = up(-26 - long * 0.0);
  const T = [up(shY + 6, -20), up(shY + 6, 20), up(shY - 6, shw * 0.86), up(shY - 26, shw + 6), up(110, hw + 13), up(20, hw + 9), [hem[0] + hw + 12 + long * 0.12, hem[1] + long], [hem[0] - hw - 12 - long * 0.12, hem[1] + long], up(20, -hw - 9), up(110, -hw - 13), up(shY - 26, -shw - 6), up(shY - 6, -shw * 0.86)];
  blob(c, T, top);
  c.save(); blob(c, T); c.clip();
  if (w.top === 'suit' || w.top === 'coat' || w.top === 'shirt') {
    const n = up(shY + 10), d = up(w.top === 'shirt' ? 178 : 96);
    if (w.top !== 'shirt') { blobTri(c, [n[0] - 24, n[1]], [n[0] + 24, n[1]], [d[0] + P.turn * 8, d[1]], w.inner); if (w.top === 'suit' && !wom) { const a = up(shY - 8), b2 = up(110); limb(c, [[a[0] + P.turn * 5, a[1]], [b2[0] + P.turn * 8, b2[1]]], [9, 16], '#b5483f'); } line(c, [[n[0] - 26, n[1]], [d[0] + P.turn * 8, d[1]], up(-40 - long, P.turn * 8)], dk(top, 0.32), 4); line(c, [[n[0] + 26, n[1]], [d[0] + P.turn * 8, d[1]]], dk(top, 0.32), 4); }
    else { line(c, [up(shY, P.turn * 8), up(-40, P.turn * 8)], dk(top, 0.25), 3); [160, 115, 70, 25].forEach(q => circ(c, up(q, P.turn * 8 + 5)[0], up(q)[1], 3, lt(top, 0.6))); }
  }
  if (w.top === 'knit') { c.globalAlpha = 0.16; for (let q = -20; q < 230; q += 13) line(c, [up(q, -80), up(q - 4, 80)], '#000000', 2.4); c.globalAlpha = 1; line(c, [up(-14, -70), up(-14, 70)], dk(top, 0.25), 5); }
  if (w.top === 'hoodie') { line(c, [up(70, -34), up(20, -46)], dk(top, 0.3), 4); line(c, [up(70, 34), up(20, 46)], dk(top, 0.3), 4); line(c, [up(70, -34), up(70, 34)], dk(top, 0.3), 4); line(c, [up(shY, -9), up(150, -11)], w.inner, 4); line(c, [up(shY, 11), up(156, 13)], w.inner, 4); }
  c.restore();
  // 목·머리
  limb(c, [up(shY + 9), [lerp(neck[0], head[0], 0.7), lerp(neck[1], head[1], 0.55)]], [34, 30], dk(w.skin, 0.14));
  if (w.top === 'knit' || w.top === 'hoodie') { const n = up(shY + 10); ell(c, n[0], n[1], 27, 10, dk(top, 0.16), lean); } else { const n = up(shY + 10); blobTri(c, [n[0] - 27, n[1] - 6], [n[0] - 2, n[1] + 22], [n[0] - 25, n[1] + 20], w.inner); blobTri(c, [n[0] + 27, n[1] - 6], [n[0] + 2, n[1] + 22], [n[0] + 25, n[1] + 20], w.inner); }
  if (fr === 'both' && w.pose === 'worry') { headAt(); arm(sL, eL, hL, P.aL[0] + P.aL[1], true); arm(sR, eR, hR, P.aR[0] + P.aR[1], true); }
  else { headAt(); item(true); if (fr === 'both' || fr === 'L') arm(sL, eL, hL, P.aL[0] + P.aL[1], true); arm(sR, eR, hR, P.aR[0] + P.aR[1], true); item(false); }

  function hairBack2(cc: C2) { cc.save(); cc.translate(head[0], head[1]); cc.rotate(P.tilt); hairBack(cc, w, S(t * 1.8) * 5 - P.lean * 30); cc.restore(); }
  function headAt() { c.save(); c.translate(head[0], head[1]); c.rotate(P.tilt); face(c, w, P, t); hairFront(c, w, P); c.restore(); }
  function item(behind: boolean) {
    if (P.hold === 'phone' && !behind) { const a = P.aR[0] + P.aR[1]; c.save(); c.translate(hR[0] + S(a) * 14 - 4, hR[1] + Math.cos(a) * 14 - 8); c.rotate(-0.25); box(c, -20, -38, 40, 74, 8, '#171a26'); box(c, -16, -33, 32, 64, 5, '#bfe3ff'); c.restore(); }
    if (P.hold === 'box' && behind) { const m = [(hL[0] + hR[0]) / 2, (hL[1] + hR[1]) / 2 - 34]; box(c, m[0] - 72, m[1] - 62, 144, 112, 6, '#c08a56'); box(c, m[0] - 72, m[1] - 62, 144, 26, 6, '#d6a26c'); c.fillStyle = '#e8d3ae'; c.fillRect(m[0] - 13, m[1] - 62, 26, 112); }
    if (P.hold === 'book' && behind) { const m = [(hL[0] + hR[0]) / 2, (hL[1] + hR[1]) / 2 - 24]; blobTri2(c, m, '#c8553d'); }
  }
  // 빛
  const [cv2, r] = scratch(1); r.drawImage(cv, 0, 0); r.globalCompositeOperation = 'source-out'; const lf = lightFrom * (flip ? -1 : 1); r.drawImage(cv, -lf * 7, 6); r.globalCompositeOperation = 'source-in'; r.fillStyle = rgba(glowCol || pal.light, 1); r.fillRect(0, 0, BW, BH);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
  c.fillStyle = rgba(pal.amb, pal.ambA); c.fillRect(0, 0, BW, BH);
  const sg = c.createLinearGradient(OX - lf * 130, 0, OX + lf * 130, 0); sg.addColorStop(0, rgba(dk(pal.amb, 0.4), 0.3)); sg.addColorStop(0.55, rgba(pal.amb, 0.06)); sg.addColorStop(1, rgba(pal.light, 0.26)); c.fillStyle = sg; c.fillRect(0, 0, BW, BH);
  const vg = c.createLinearGradient(0, OY - 420, 0, OY); vg.addColorStop(0, rgba(pal.near, 0)); vg.addColorStop(1, rgba(pal.near, 0.24)); c.fillStyle = vg; c.fillRect(0, 0, BW, BH);
  c.globalAlpha = 0.6; c.drawImage(cv2, 0, 0); c.globalAlpha = 1;
  const k = h / 660;
  g.save(); g.translate(x, y); shadow(g, h, P.seat ? 1.4 : med ? 1.7 : 1, pal, lightFrom); g.scale(flip ? -k : k, k); g.drawImage(cv, -OX, -OY); g.restore();
}
function blobTri(c: C2, a: number[], b: number[], d: number[], f: string) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.closePath(); c.fillStyle = f; c.fill(); }
function blobTri2(c: C2, m: number[], col: string) { c.beginPath(); c.moveTo(m[0], m[1] + 34); c.lineTo(m[0] - 74, m[1] + 14); c.lineTo(m[0] - 74, m[1] - 62); c.lineTo(m[0], m[1] - 42); c.lineTo(m[0] + 74, m[1] - 62); c.lineTo(m[0] + 74, m[1] + 14); c.closePath(); c.fillStyle = col; c.fill(); line(c, [[m[0], m[1] - 42], [m[0], m[1] + 34]], dk(col, 0.35), 4); line(c, [[m[0] - 72, m[1] - 64], [m[0], m[1] - 45], [m[0] + 72, m[1] - 64]], '#fbf3e2', 7); }
function seatOf(c: C2, w: Who, hip: number[]) {
  const col = '#5d4a63'; c.save();
  if (w.pose === 'work') { // 옆에서 본 의자 (책상은 scene.ts가 그린다)
    limb(c, [[hip[0] - 58, hip[1] + 30], [hip[0] - 78, hip[1] - 190]], [22, 26], dk(col, 0.2)); box(c, hip[0] - 74, hip[1] + 24, 150, 26, 13, col); limb(c, [[hip[0], hip[1] + 44], [hip[0], hip[1] + 158]], [14, 14], '#3a3444'); limb(c, [[hip[0] - 62, hip[1] + 178], [hip[0], hip[1] + 156], [hip[0] + 62, hip[1] + 178]], [12, 14, 12], '#3a3444'); [-62, 0, 62].forEach(q => circ(c, hip[0] + q, hip[1] + 184, 9, '#2a2633'));
  } else { box(c, hip[0] - 170, hip[1] - 150, 70, 330, 30, dk(col, 0.12)); box(c, hip[0] - 150, hip[1] + 22, 250, 92, 28, col); box(c, hip[0] - 164, hip[1] + 88, 262, 80, 20, dk(col, 0.2)); box(c, hip[0] - 146, hip[1] + 160, 22, 34, 6, '#2e2631'); box(c, hip[0] + 66, hip[1] + 160, 22, 34, 6, '#2e2631'); }
  c.restore();
}
export function shadow(g: C2, h: number, wide: number, pal: Pal, lf: number) { g.save(); g.globalAlpha = 0.42; g.translate(-lf * h * 0.04, 6); g.scale(1, 0.16); const r = h * 0.24 * wide, q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, rgba(dk(pal.near, 0.4), 0.95)); q.addColorStop(0.6, rgba(pal.near, 0.5)); q.addColorStop(1, rgba(pal.near, 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore(); }

export function robot(g: C2, w: { mood: string; pose: string; seed: number }, x: number, y: number, h: number, flip: boolean, t: number, pal: Pal) {
  const k = h / 660, b = S(t * 1.9 + w.seed) * 9, wave = w.pose === 'cheer' || w.pose === 'talk' || w.pose === 'explain' || w.pose === 'point';
  g.save(); g.translate(x, y); shadow(g, h, 0.9, pal, 1); g.scale(flip ? -k : k, k); g.lineCap = 'round'; g.lineJoin = 'round'; g.translate(0, b - 10);
  const base = '#e9eef6', sh = mix(base, pal.amb, 0.42), eye = w.mood === 'angry' ? '#ff6b5e' : '#6fe3ff';
  const gr = g.createLinearGradient(-130, 0, 130, 0); gr.addColorStop(0, sh); gr.addColorStop(0.65, mix(base, pal.amb, 0.12)); gr.addColorStop(1, mix(base, pal.light, 0.5));
  limb(g, [[-44, -190], [-50, -100], [-50, -30]], [36, 30, 30], sh); limb(g, [[44, -190], [50, -100], [50, -30]], [36, 30, 30], gr); box(g, -84, -36, 66, 40, 18, sh); box(g, 20, -36, 66, 40, 18, gr);
  limb(g, [[-112, -380], [-142, -290], [-128, -206]], [38, 32, 32], sh); circ(g, -128, -196, 22, sh);
  box(g, -112, -430, 224, 256, 74, gr); box(g, -56, -364, 112, 78, 22, '#1d2740'); for (let i = 0; i < 5; i++) { const v = 14 + 22 * Math.abs(S(t * 4 + i * 1.3)); box(g, -40 + i * 18, -325 - v / 2, 9, v, 4, eye); }
  if (wave) limb(g, [[112, -380], [168, -440], [176 + S(t * 6) * 20, -530]], [38, 32, 32], gr); else limb(g, [[112, -380], [142, -290], [128, -206]], [38, 32, 32], gr);
  if (wave) circ(g, 178 + S(t * 6) * 22, -542, 23, gr); else circ(g, 128, -196, 22, gr);
  box(g, -22, -456, 44, 34, 8, '#3b465f'); box(g, -124, -640, 248, 190, 78, gr); box(g, -98, -606, 196, 118, 52, '#141c31'); limb(g, [[0, -640], [0, -676]], [9, 9], sh); circ(g, 0, -686, 14, eye);
  const bl = (t + w.seed) % 3 < 0.12; [-1, 1].forEach(s => { if (bl) box(g, s * 42 - 16, -550, 32, 6, 3, eye); else if (w.mood === 'happy') { g.beginPath(); g.arc(s * 42, -538, 16, Math.PI * 1.1, Math.PI * 1.9); g.strokeStyle = eye; g.lineWidth = 9; g.stroke(); } else ell(g, s * 42, -548, 14, 20, eye); });
  glowEye(g, eye); g.restore();
}
function glowEye(g: C2, col: string) { g.save(); g.globalCompositeOperation = 'screen'; const q = g.createRadialGradient(0, -548, 0, 0, -548, 170); q.addColorStop(0, rgba(col, 0.3)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(-170, -718, 340, 340); g.restore(); }
