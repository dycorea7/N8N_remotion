import { weather } from '../draw/scene';
import type { DrawSpec } from '../draw/spec';
import { H, palette, rng, W } from '../draw/util';
import { GRADE, INDOOR } from './stage';
const bitsOf = new Map<number, number[][]>();
/** 덧칠이 필요한 장면인가 (새벽·흐림 색, 날씨) */
export const needsPaint = (q: DrawSpec) => !!GRADE[q.time] || (!!q.weather && !(INDOOR.includes(q.place) && ['rain', 'snow', 'leaves', 'petals', 'fog'].includes(q.weather)));
/** 3D 화면 위에 색 보정·날씨를 얹는다 (가장자리 어둡게는 셰이더, 필름 입자는 ffmpeg) */
export function paint(c: CanvasRenderingContext2D, img: HTMLCanvasElement, q: DrawSpec, t: number, seed: number) {
  if (!bitsOf.has(seed)) { const r = rng(seed * 131 + 7); bitsOf.set(seed, Array.from({ length: 90 }, () => [r(), r(), r(), r()])); }
  const p = palette(q.time, q.who[0]?.mood || ''), bits = bitsOf.get(seed)!;
  const k = c.canvas.width / W; c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.filter = GRADE[q.time] || 'none'; c.drawImage(img, 0, 0, W, H); c.filter = 'none';
  weather(c, INDOOR.includes(q.place) && ['rain', 'snow', 'leaves', 'petals', 'fog'].includes(q.weather) ? '' : q.weather, t, { bits, p, dust: 0 });
}
