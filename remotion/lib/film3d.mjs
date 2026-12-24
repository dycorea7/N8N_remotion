// 실사풍 3D 장면 영상 만들기: 크롬 여러 개가 장면 조각을 나눠 그리고(src/real/film.ts), 프레임을 모아 ffmpeg로 묶는다.
// Remotion 화면 캡처를 거치지 않아 2~3배 빠르다. 그래픽카드 없이 CPU(SwiftShader)로 그린다.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { ensureBrowser } from '@remotion/renderer';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPE = { '.json': 'application/json', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.js': 'text/javascript' };
const findBrowser = async b => b || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p)) || (await ensureBrowser()).path;

export async function film3d({ slots, fps, cast, frames, out, browser, publicDir, workers = Math.min(4, Math.max(2, os.cpus().length)), maxMinutes = 20, threads = +(process.env.SW_THREADS || 0) }) {
  const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'film3d-')), exe = await findBrowser(browser), procs = [];
  const js = (await build({ entryPoints: [path.join(ROOT, 'src/real/film.ts')], bundle: true, write: false, format: 'iife', minify: true, logLevel: 'error', nodePaths: [path.join(ROOT, 'node_modules')] })).outputFiles[0].contents;
  // 일감: 장면마다 45프레임씩. 같은 장면은 되도록 같은 크롬이 이어서 그린다(준비 시간 절약)
  const jobs = slots.flatMap((slot, k) => { const r = []; for (let a = 0; a < slot.dur; a += 45) r.push({ k, slot, fps, cast, a, b: Math.min(slot.dur, a + 45) }); return r; });
  const owner = new Map(), got = new Set(); let stop; const finished = new Promise((ok, no) => { stop = { ok, no }; }); finished.catch(() => {});
  const take = w => { let i = jobs.findIndex(j => owner.get(j.k) === w); if (i < 0) i = jobs.findIndex(j => !owner.has(j.k)); if (i < 0) i = jobs.length - 1; if (i < 0) return null; const j = jobs.splice(i, 1)[0]; owner.set(j.k, w); return j; };
  const last = new Map(), n = Math.min(workers, slots.length); let ended = 0;
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), w = (q.headers.referer || '').split('w=')[1] || '0'; last.set(w, Date.now());
    if (u.pathname === '/') { r.setHeader('content-type', 'text/html'); return r.end('<meta charset=utf8><body><script src=/film.js></script>'); }
    if (u.pathname === '/film.js') { r.setHeader('content-type', TYPE['.js']); return r.end(js); }
    if (u.pathname === '/next') return r.end(JSON.stringify(take(w)));
    if (u.pathname === '/frame') { const k = +u.searchParams.get('n'), f = fs.createWriteStream(path.join(tmp, `f${String(k).padStart(6, '0')}.jpg`)); q.pipe(f); f.on('error', e => stop.no(e)); f.on('finish', () => { got.add(k); r.end('ok'); if (got.size === frames) setTimeout(stop.ok, 3000); }); return; }
    if (u.pathname === '/fail') { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { r.end(); stop.no(new Error('3D 페이지 오류: ' + b.slice(0, 400))); }); return; }
    if (u.pathname === '/done') { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { console.log(`  크롬 ${w}: ${b}`); r.end(); if (++ended === n) stop.ok(); }); return; }
    const f = path.join(publicDir, path.normalize(decodeURIComponent(u.pathname))); if (!f.startsWith(publicDir) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); r.setHeader('cache-control', 'max-age=3600'); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const timer = setInterval(() => {
    const min = (Date.now() - t0) / 60000; if (min > maxMinutes) stop.no(new Error(`${maxMinutes}분 안에 못 끝냄 (${got.size}/${frames}프레임)`));
    if (min > 3 && got.size < 30) stop.no(new Error('3분 동안 거의 진행이 없음')); if ([...last.values()].every(x => Date.now() - x > 150000) && min > 2.5) stop.no(new Error('크롬이 멈춤'));
  }, 5000);
  if (threads) fs.writeFileSync(path.join(tmp, 'SwiftShader.ini'), `[Processor]\nThreadCount=${threads}\n`);
  try {
    for (let i = 0; i < n; i++) {
      const p = spawn(exe, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--no-first-run', '--remote-debugging-port=0', '--window-size=400,400', `--user-data-dir=${path.join(tmp, 'chrome' + i)}`, `http://127.0.0.1:${server.address().port}/?w=${i}`], { stdio: 'ignore', cwd: tmp });
      p.on('error', e => stop.no(e)); p.on('exit', c => { if (got.size < frames) stop.no(new Error('크롬이 꺼짐 ' + c)); }); procs.push(p);
    }
    await finished;
  } finally { clearInterval(timer); procs.forEach(p => { p.removeAllListeners('exit'); p.kill('SIGKILL'); }); server.closeAllConnections?.(); server.close(); }
  const t1 = Date.now(), r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-framerate', String(fps), '-i', path.join(tmp, 'f%06d.jpg'), '-vf', 'noise=alls=3:allf=t,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', '30', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  for (let i = 0; i < 5; i++) try { fs.rmSync(tmp, { recursive: true, force: true }); break; } catch { await new Promise(ok => setTimeout(ok, 400)); }
  if (r.status !== 0) throw new Error('영상 묶기 실패: ' + String(r.stderr || r.error || '').slice(-300));
  console.log(`3D 장면: ${frames}프레임, 크롬 ${n}개, 그리기 ${((t1 - t0) / 1000).toFixed(0)}초 + 묶기 ${((Date.now() - t1) / 1000).toFixed(0)}초`);
}
