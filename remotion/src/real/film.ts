// 실사풍 장면을 한 장씩 그려 lib/film3d.mjs 서버로 보내는 페이지. 일감(장면 조각)을 받아 끝날 때까지 반복한다.
import { parseSpec } from '../draw/spec';
import { H, W } from '../draw/util';
import { paint } from './paint';
import { Stage } from './stage';
(async () => {
  const gl = document.createElement('canvas'), st = new Stage(gl, p => '/' + p), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true })!;
  for (;;) {
    const job = await (await fetch('/next')).json(); if (!job) break; const { slot: s, fps, cast, a, b } = job, q = parseSpec(s.draw, s.idx ?? 0), shot = await st.shot(q, s.seed, cast, !!s.low);
    for (let f = a; f < b; f++) {
      const t = f / fps; st.render(shot, q, t, s.dur / fps); paint(c, gl, q, t, s.seed);
      const blob = await new Promise<Blob | null>(r => cv.toBlob(r, 'image/jpeg', 0.93)); const res = await fetch('/frame?n=' + (s.from + f), { method: 'POST', body: blob }); if (!res.ok) throw new Error('프레임 저장 실패 ' + res.status);
    }
  }
  await fetch('/done', { method: 'POST' });
})().catch(e => fetch('/fail', { method: 'POST', body: String((e && e.stack) || e) }));
