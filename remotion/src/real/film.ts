// 실사풍 장면을 한 장씩 그려 lib/film3d.mjs 서버로 보내는 페이지. 일감(장면 조각)을 받아 끝날 때까지 반복한다.
import { parseSpec } from '../draw/spec';
import { needsPaint, paint } from './paint';
import { Stage } from './stage';
(async () => {
  const gl = document.createElement('canvas'), st = new Stage(gl, p => '/' + p), cv = document.createElement('canvas'); cv.width = gl.width; cv.height = gl.height; const c = cv.getContext('2d', { willReadFrequently: true })!;
  const T = [0, 0, 0, 0, 0, 0]; let m = performance.now(); const lap = (i: number) => { const n = performance.now(); T[i] += n - m; m = n; };   // 준비·그리기·덧칠·압축·전송 시간(ms)
  for (;;) {
    const job = await (await fetch('/next')).json(); if (!job) break; const { slot: s, fps, cast, a, b } = job, q = parseSpec(s.draw, s.idx ?? 0), extra = needsPaint(q), shot = await st.shot(q, s.seed, cast, s.low ? s.headY || 1294 : 0); lap(0);
    for (let f = a; f < b; f++) {
      const t = f / fps; st.render(shot, q, t, s.dur / fps); st.sync(); lap(1); if (extra) paint(c, gl, q, t, s.seed); lap(2);
      const blob = await new Promise<Blob | null>(r => (extra ? cv : gl).toBlob(r, 'image/jpeg', 0.93)); lap(3); const res = await fetch('/frame?n=' + (s.from + f), { method: 'POST', body: blob }); if (!res.ok) throw new Error('프레임 저장 실패 ' + res.status); lap(4); T[5]++;
    }
  }
  await fetch('/done', { method: 'POST', body: `준비 ${Math.round(T[0] / 1000)}초, 프레임당 그리기 ${Math.round(T[1] / T[5])} 덧칠 ${Math.round(T[2] / T[5])} 압축 ${Math.round(T[3] / T[5])} 전송 ${Math.round(T[4] / T[5])}ms × ${T[5]}` });
})().catch(e => fetch('/fail', { method: 'POST', body: String((e && e.stack) || e) }));
