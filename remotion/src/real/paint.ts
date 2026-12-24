import { finish, weather } from '../draw/scene';
import type { DrawSpec } from '../draw/spec';
import { H, palette, rng, W } from '../draw/util';
import { GRADE, INDOOR } from './stage';
const bitsOf = new Map<number, number[][]>();
/** 3D 화면 위에 색 보정·날씨·가장자리 어둡게를 얹는다 (필름 입자는 ffmpeg가 넣는다) */
export function paint(c: CanvasRenderingContext2D, img: HTMLCanvasElement, q: DrawSpec, t: number, seed: number) {
  if (!bitsOf.has(seed)) { const r = rng(seed * 131 + 7); bitsOf.set(seed, Array.from({ length: 90 }, () => [r(), r(), r(), r()])); }
  const p = palette(q.time, q.who[0]?.mood || ''), bits = bitsOf.get(seed)!;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.filter = GRADE[q.time] || 'none'; c.drawImage(img, 0, 0, W, H); c.filter = 'none';
  weather(c, INDOOR.includes(q.place) && ['rain', 'snow', 'leaves', 'petals', 'fog'].includes(q.weather) ? '' : q.weather, t, { bits, p, dust: 0.3 }); finish(c, t, p.night, 0.8, false);
}
