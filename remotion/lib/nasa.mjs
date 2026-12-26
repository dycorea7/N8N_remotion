// NASA 영상 라이브러리(images.nasa.gov)에서 장면 배경으로 쓸 짧은 구간만 가져온다.
//   visual.video / bgVideo = 'nasa:<NASA ID>', 정지 화면(src/bgSrc) = NASA가 준 미리보기 사진 (검수할 때 본 화면)
// NASA 영상은 몇 분~몇 시간짜리가 많다 → 전체를 받지 않고, 미리보기 사진과 가장 닮은 순간을 찾아 그 근처만 자른다.
import { spawn } from 'node:child_process';

const API = 'https://images-api.nasa.gov/asset/';
const TW = 48, TH = 27;

function exec(cmd, args, ms = 60000) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = []; let err = '';
    const t = setTimeout(() => p.kill('SIGKILL'), ms);
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => { err = (err + d).slice(-4000); });
    p.on('error', e => { clearTimeout(t); resolve({ code: -1, out: Buffer.alloc(0), err: e.message }); });
    p.on('close', code => { clearTimeout(t); resolve({ code, out: Buffer.concat(out), err }); });
  });
}
async function gray(input, at) {
  const r = await exec('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', ...(at == null ? [] : ['-ss', at.toFixed(2)]), '-i', input, '-frames:v', '1', '-vf', `scale=${TW}:${TH},format=gray`, '-f', 'rawvideo', '-']);
  return r.out.length >= TW * TH ? r.out.subarray(0, TW * TH) : null;
}
// 밝기 차이에 덜 흔들리게 평균을 뺀 차이
function diff(a, b) { let ma = 0, mb = 0, d = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; } ma /= a.length; mb /= b.length; for (let i = 0; i < a.length; i++) d += Math.abs((a[i] - ma) - (b[i] - mb)); return d / a.length; }
function spread(a) { let m = 0, v = 0; for (const x of a) m += x; m /= a.length; for (const x of a) v += (x - m) ** 2; return Math.sqrt(v / a.length); }

export function pickRendition(hrefs) {
  const mp4 = hrefs.map(h => encodeURI(decodeURI(String(h).replace(/^http:/, 'https:')))).filter(h => /\.mp4$/i.test(h) && /^https:\/\/images-assets\.nasa\.gov\//.test(h));
  for (const tag of ['~large', '~medium', '~orig', '~small', '~mobile']) { const u = mp4.find(h => h.includes(tag)); if (u) return u; }
  return mp4[0] || '';
}

export async function fetchNasaClip({ id, thumb, out, sec = 15, fps = 24, size = [1920, 1080] }) {
  if (!/^[\w .,()&'+-]{3,200}$/.test(id)) throw new Error('NASA ID가 이상합니다');
  const res = await fetch(API + encodeURIComponent(id), { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('NASA 파일 목록 HTTP ' + res.status);
  const j = await res.json();
  const url = pickRendition(((j.collection && j.collection.items) || []).map(x => x.href));
  if (!url) throw new Error('NASA mp4 파일이 없습니다');
  const pr = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', url]);
  const D = parseFloat(pr.out.toString()) || 0;
  if (!(D > 3)) throw new Error('NASA 영상 길이를 읽지 못했습니다: ' + pr.err.slice(-150));

  // 미리보기 사진과 닮은 순간 찾기 (자막·로고 화면이나 다른 장면을 피한다)
  const ref = thumb ? await gray(thumb) : null;
  const N = Math.max(6, Math.min(48, Math.round(D / 2)));
  const times = Array.from({ length: N }, (_, i) => D * (i + 0.5) / N);
  const frames = [];
  for (let i = 0; i < N; i += 6) frames.push(...await Promise.all(times.slice(i, i + 6).map(t => gray(url, t))));
  let best = -1, bestD = Infinity;
  frames.forEach((f, i) => { if (!f || spread(f) < 8) return; const d = ref ? diff(f, ref) : Math.abs(i - N / 2); if (d < bestD) { bestD = d; best = i; } });
  if (best < 0) throw new Error('NASA 영상에서 쓸 만한 화면을 찾지 못했습니다');
  if (ref && bestD > 22) throw new Error('NASA 영상에서 미리보기와 같은 장면을 찾지 못했습니다 (차이 ' + bestD.toFixed(0) + ')');
  const t = times[best];

  // 그 순간이 들어 있는 한 컷 안에서 시작한다 (앞 컷이 섞이지 않게)
  const w0 = Math.max(0, t - 6);
  const sc = await exec('ffmpeg', ['-hide_banner', '-nostdin', '-ss', w0.toFixed(2), '-t', (t - w0 + 0.05).toFixed(2), '-i', url, '-an', '-vf', 'scale=320:-2,select=gt(scene\\,0.3),showinfo', '-f', 'null', '-'], 90000);
  const cuts = [...sc.err.matchAll(/pts_time:([\d.]+)/g)].map(m => w0 + Number(m[1]));
  const from = Math.max(0, Math.min(D - 1, Math.max(t - 1.2, (cuts.length ? cuts[cuts.length - 1] : 0) + 0.1)));
  const start = Math.max(0, Math.min(from, D - Math.min(sec, D)) > (cuts.length ? cuts[cuts.length - 1] : 0) ? Math.min(from, D - Math.min(sec, D)) : from);
  const [W, H] = size;
  const cut = await exec('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-ss', start.toFixed(2), '-t', String(sec), '-i', url, '-an', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], 180000);
  if (cut.code !== 0) throw new Error('NASA 영상 자르기 실패: ' + cut.err.slice(-200));
  return { url, start: Math.round(start * 10) / 10, duration: Math.round(D), match: Math.round(bestD) };
}
