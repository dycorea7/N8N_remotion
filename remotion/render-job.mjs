// GitHub Actions(또는 로컬)에서 작업 1건을 렌더한다.
//   node render-job.mjs <job.json 경로 또는 URL> <출력 mp4 경로>
// job.json = n8n이 만든 { job_id, lang, category, title, scenes, alignment, audio_base64 | audio_url, music_url, music_volume }
//   롱폼은 추가로 { format: 'long', fps: 24, chapters: [{title}], thumbnail: {text, highlight, src, badge} } (장면마다 chapter 번호)
//   쇼츠도 thumbnail: {text, highlight, badge, scene?, src?} 를 주면 9:16 썸네일을 만든다.
//   썸네일이 있으면 <출력>.jpg 도 만든다.
//   장면의 clipBefore/clipAfter: 인터뷰 클립을 원래 소리로 끼워 넣는다 (lib/interview.mjs)
//   visual.video/bgVideo = 'nasa:<ID>': NASA 영상에서 짧은 구간을 가져온다 (lib/nasa.mjs)
// 결과 요약은 <출력>.result.json 으로 남긴다.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { prepare } from './lib/prepare.mjs';
import { sliceLongJob } from './lib/slice.mjs';
import { film3d } from './lib/film3d.mjs';
import { probeDuration, sceneDurations, clipAlignment } from './lib/cliptiming.mjs';
import { buildVoice, collectClips, cutClip, downloadCommons, fetchCommonsSegment, insertClips, isCommons, measureLoudness } from './lib/interview.mjs';
import { fetchNasaClip } from './lib/nasa.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const [, , jobArg, outArg] = process.argv;
if (!jobArg || !outArg) { console.error('usage: node render-job.mjs <job.json|url> <out.mp4>'); process.exit(2); }
const BROWSER = process.env.BROWSER_EXECUTABLE || null;

async function fetchBuf(url, maxBytes = 40e6) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get('content-type') || '';
      if (type.includes('text/html')) throw new Error('파일 대신 HTML 페이지가 왔습니다 (드라이브 공유 설정 확인)');
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) throw new Error('파일이 너무 큽니다');
      return buf;
    } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 2000 * attempt)); }
  }
  throw new Error(`${url.slice(0, 120)} 다운로드 실패: ${lastErr.message}`);
}

const extOf = (url, fallback) => { const m = String(url).split('?')[0].match(/\.(jpe?g|png|webp|mp3|wav|m4a|mp4|webm|mov)$/i); return m ? m[0].toLowerCase() : fallback; };

const t0 = Date.now();
let job = /^https?:\/\//.test(jobArg) ? JSON.parse((await fetchBuf(jobArg)).toString('utf8')) : JSON.parse(fs.readFileSync(jobArg, 'utf8'));
// 롱폼 구간 쇼츠: { source_job_url, scene_from, scene_to } → 롱폼 작업에서 장면·정렬·음성을 잘라 세로 쇼츠 작업으로
if (job.source_job_url) {
  const srcUrl = String(job.source_job_url);
  const srcJob = /^https?:\/\//.test(srcUrl) ? JSON.parse((await fetchBuf(srcUrl, 120e6)).toString('utf8')) : JSON.parse(fs.readFileSync(srcUrl, 'utf8'));
  job = sliceLongJob(srcJob, job);
  console.log(`롱폼 ${job.source.job_id} 장면 ${job.source.scene_from + 1}~${job.source.scene_to + 1} → 쇼츠 ${job.source.seconds}초 (정렬 일치 ${job.source.exact})`);
}
// 수동 재렌더용: 워크플로 입력 style이 있으면 job.json의 스타일을 덮어쓴다
if (process.env.STYLE_OVERRIDE) job.style = String(process.env.STYLE_OVERRIDE).trim();
const id = String(job.job_id || 'job').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'job';
const rel = `job/${id}`;
const dir = path.join(__dirname, 'public', rel);
fs.mkdirSync(dir, { recursive: true });
const warnings = [];

// ── 나레이션 ──
// 드라마 쇼츠(no_voice): 나레이션 없이 클립 소리만 쓴다
if (job.no_voice) { /* 나레이션 없음 */ }
else if (job.audio_base64) fs.writeFileSync(path.join(dir, 'voice.mp3'), Buffer.from(job.audio_base64, 'base64'));
else if (job.audio_url) fs.writeFileSync(path.join(dir, 'voice.mp3'), await fetchBuf(job.audio_url));
else throw new Error('audio_base64 또는 audio_url이 필요합니다');
// 롱폼 구간 쇼츠: 나레이션을 그 구간만 자른다 (정렬 시각은 slice.mjs가 이미 0초 기준으로 옮겼다)
if (job.audio_trim) {
  const full = path.join(dir, 'voice_full.mp3');
  fs.renameSync(path.join(dir, 'voice.mp3'), full);
  const { start, end } = job.audio_trim;
  const cut = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-i', full, '-ss', String(start), '-to', String(end), '-c:a', 'libmp3lame', '-b:a', '192k', path.join(dir, 'voice.mp3')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (cut.status !== 0) throw new Error('나레이션 자르기 실패: ' + String(cut.stderr || cut.error || '').slice(-300));
}

// ── AI 이미지: 받아서 public에 두고 경로를 바꾼다. 실패한 장면은 headline으로 대체된다 ──
let imgOk = 0, imgFail = 0, clipOk = 0, clipFail = 0;
await Promise.all((job.scenes || []).map(async (s, i) => {
  const v = s && s.visual;
  if (!v) return;
  // 이미지 장면(src)과 그래픽 장면의 사진 배경(bgSrc)
  // 실사 영상(video)은 이미지 장면에만. src는 같은 영상의 정지 화면이라 영상을 못 받으면 사진 장면으로 남는다
  for (const key of ['src', 'bgSrc', 'video', 'bgVideo']) {
    if ((key === 'src' || key === 'video') && v.type !== 'image') { if (key === 'video') delete v.video; continue; }
    if (key === 'bgVideo' && (v.type === 'image' || !v.bgSrc)) { delete v.bgVideo; continue; }
    if ((key === 'video' || key === 'bgVideo') && String(v[key] || '').startsWith('nasa:')) {
      const id = v[key].slice(5), pic = key === 'video' ? v.src : v.bgSrc, name = `nasa_${i}.mp4`;
      try {
        const r = await fetchNasaClip({ id, thumb: pic && String(pic).startsWith('job/') ? path.join(__dirname, 'public', pic) : '', out: path.join(dir, name), fps: Number(job.fps) || 30, size: job.format === 'long' ? [1920, 1080] : [1080, 1920] });
        v[key] = `${rel}/${name}`; v[key + 'Start'] = 0; s.credit = '영상: NASA'; clipOk++;
        console.log(`장면 ${i + 1} NASA ${id} ${r.start}초부터 (전체 ${r.duration}초, 차이 ${r.match})`);
      } catch (e) { warnings.push(`장면 ${i + 1} NASA 영상 실패 → 정지 화면으로: ${e.message}`); delete v[key]; s.credit = '사진: NASA'; clipFail++; }
      continue;
    }
    if (!/^https?:\/\//.test(String(v[key] || ''))) continue;
    try {
      const isVid = key === 'video' || key === 'bgVideo';
      const name = `${key === 'src' ? 'img' : key === 'video' ? 'clip' : key === 'bgVideo' ? 'bgclip' : 'bg'}_${i}${extOf(v[key], isVid ? '.mp4' : '.jpg')}`;
      fs.writeFileSync(path.join(dir, name), await fetchBuf(v[key], isVid ? 60e6 : 20e6));
      v[key] = `${rel}/${name}`;
      if (isVid) clipOk++; else imgOk++;
    } catch (e) {
      warnings.push(`장면 ${i + 1} ${key === 'src' ? '이미지 실패 → 텍스트 장면으로 대체' : key === 'video' ? '실사 영상 실패 → 정지 화면으로' : key === 'bgVideo' ? '배경 실사 영상 실패 → 정지 화면으로' : '사진 배경 실패 → 배경 없이'}: ${e.message}`);
      delete v[key];
      if (key === 'bgSrc') delete v.bgVideo;
      if (key === 'video' || key === 'bgVideo') clipFail++; else imgFail++;
    }
  }
}));

// ── 코드로 그리는 장면(visual.draw): 그림 파일 자리를 먼저 잡아 둔다 → prepare가 그림 있는 장면으로 다룬다 ──
let drawnOk = 0, drawError = '', drawStyle = '';
(job.scenes || []).forEach((s, i) => {
  const v = s && s.visual;
  if (!v || !v.draw || v.type === 'chapter') return;
  const key = v.type === 'image' ? 'src' : 'bgSrc';
  if (v[key] || v.video || v.bgVideo) { delete v.draw; return; } // 이미 그림·영상이 있으면 그것을 쓴다
  v[key] = `${rel}/draw_${i}.jpg`;
});

// ── 썸네일 배경 이미지 (롱폼·쇼츠 공통: job.thumbnail.src가 URL이면 받아 둔다) ──
const isLong = job.format === 'long';
let thumbSrc = '';
if (job.thumbnail && /^https?:\/\//.test(String(job.thumbnail.src || ''))) {
  try {
    const name = `thumb${extOf(job.thumbnail.src, '.jpg')}`;
    fs.writeFileSync(path.join(dir, name), await fetchBuf(job.thumbnail.src, 20e6));
    thumbSrc = `${rel}/${name}`;
  } catch (e) { warnings.push('썸네일 이미지 실패 → 장면 이미지 사용: ' + e.message); }
}

// ── 드라마 쇼츠(no_voice): 장면 길이를 클립 실제 길이에 맞춘다 (5초·8초 클립이 섞여도 끝 화면이 멈추지 않게) ──
if (job.no_voice) {
  const sc = (job.scenes || []).filter(s => s && String(s.narration || '').trim());
  const secs = sc.map(s => {
    const v = s.visual || {};
    return v.type === 'image' && v.video && !/^https?:/.test(v.video) ? probeDuration(path.join(__dirname, 'public', v.video)) : null;
  });
  const al = clipAlignment(sc.map(s => String(s.narration).trim()), sceneDurations(secs));
  job.alignment = al;
  console.log('clip timing: ' + secs.map(x => (x ? x.toFixed(2) : '-')).join(' / ') + ' → ' + al.total.toFixed(1) + 's');
}

// ── 인터뷰 클립: 나레이션을 끊고 클립의 원래 소리를 넣는다. 클립 없이 만들면 앞뒤 말이 어색해지므로 실패하면 렌더를 멈춘다 ──
const ivList = job.no_voice ? [] : collectClips(job);
let interviews = [];
if (ivList.length) {
  const voice = path.join(dir, 'voice.mp3'), narrationOnly = path.join(dir, 'voice_narration.mp3');
  const lufs = measureLoudness(voice);
  const originals = new Map(); // 위키미디어 원본: 주소마다 한 번만 받는다
  for (const x of ivList) {
    const file = path.join(dir, `iv_src_${x.k}`);
    let clip = x.clip;
    let original = null;
    if (isCommons(clip.url)) {
      if (!originals.has(clip.url)) originals.set(clip.url, await downloadCommons(clip.url, path.join(dir, `iv_original_${originals.size}`)));
      original = originals.get(clip.url);
      if (!original) clip = fetchCommonsSegment({ clip, out: file });
    }
    else if (/^https?:\/\//.test(String(x.clip.url || ''))) fs.writeFileSync(file, await fetchBuf(x.clip.url, 120e6));
    else fs.copyFileSync(String(x.clip.url), file);
    const c = cutClip({ file: original || file, clip, dir, k: x.k, fps: Number(job.fps) || 30, voiceLufs: lufs && lufs.i, size: job.format === 'long' ? [1920, 1080] : [1080, 1920] });
    Object.assign(x, { dur: c.dur, audio: c.audio, video: `${rel}/iv_${x.k}.mp4`, poster: `${rel}/iv_${x.k}.jpg` });
    fs.rmSync(file, { force: true });
    console.log(`인터뷰 ${x.k + 1} ${x.clip.name || ''} ${c.dur}초 (소리 ${c.gain > 0 ? '+' : ''}${c.gain}dB)`);
  }
  for (const f of originals.values()) if (f) fs.rmSync(f, { force: true });
  const ins = insertClips(job, ivList);
  fs.renameSync(voice, narrationOnly);
  buildVoice({ voice: narrationOnly, pieces: ins.pieces, audios: Object.fromEntries(ivList.map(x => [x.k, x.audio])), out: voice });
  job.scenes = ins.scenes; job.alignment = ins.alignment; interviews = ins.inserts;
  // 번들에 넣을 필요 없는 중간 파일은 지운다
  fs.rmSync(narrationOnly, { force: true });
  for (const x of ivList) for (const f of [x.audio, path.join(dir, `iv_${x.k}_raw.wav`)]) fs.rmSync(f, { force: true });
}

let props = prepare(job);

// ── 코드 그림 렌더: 장면마다 그린 애니메이션을 영상 하나(drawn.mp4)로 이어 만들고, 장면은 자기 구간만 재생한다 ──
let serveUrl = '';
const makeBundle = () => bundle({ entryPoint: path.join(__dirname, 'src/index.ts'), publicDir: path.join(__dirname, 'public') });
const drawn = props.scenes.map((s, i) => ({ s, i })).filter(x => x.s.visual.draw);
if (drawn.length) {
  const td = Date.now();
  try {
    if (job.format === 'long') throw new Error('가로 영상은 아직 지원하지 않습니다');
    const seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973;
    const headY = props.style === 'keynote' ? 1294 : 1428; // 얼굴이 자막에 가리지 않는 높이: 자막이 낮은 keynote는 자막 위, 나머지는 자막 아래
    let from = 0;
    const slots = drawn.map(({ s, i }) => { const dur = Math.ceil((s.end - s.start + 0.5) * props.fps); const x = { from, dur, draw: s.visual.draw, low: s.visual.type !== 'image', headY, idx: drawn.findIndex(d => d.s.visual.draw === s.visual.draw), seed: 0 }; x.seed = seed + x.idx; from += dur; return x; });
    const input = { fps: props.fps, durationInFrames: from, slots, cast: seed };
    const film = path.join(dir, 'drawn.mp4');
    // 실사풍 3D로 먼저 만들고(lib/film3d.mjs), 안 되거나 너무 오래 걸리면 그림체(Drawn)로 만든다
    const flat = async () => {
      serveUrl = await makeBundle(); drawStyle = 'flat';
      const comp = await selectComposition({ serveUrl, id: 'Drawn', inputProps: input, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });
      await renderMedia({ serveUrl, composition: comp, inputProps: input, codec: 'h264', crf: 20, muted: true, imageFormat: 'jpeg', jpegQuality: 92, concurrency: '100%', outputLocation: film, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });
    };
    if (job.draw_style === 'flat') await flat();
    else try { await film3d({ slots, fps: props.fps, cast: seed, frames: from, out: film, browser: BROWSER, publicDir: path.join(__dirname, 'public') }); drawStyle = 'real'; }
    catch (e) { warnings.push('실사풍 3D 실패 → 그림체로 대신: ' + String((e && e.message) || e).slice(0, 300)); await flat(); }
    drawn.forEach(({ s }, k) => {
      const v = s.visual, pic = v.type === 'image' ? v.src : v.bgSrc, at = (slots[k].from + Math.min(slots[k].dur - 2, Math.round(1.4 * props.fps))) / props.fps;
      const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-ss', at.toFixed(3), '-i', film, '-frames:v', '1', '-q:v', '2', path.join(__dirname, 'public', pic)], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
      if (r.status !== 0) throw new Error('그림 뽑기 실패: ' + String(r.stderr || r.error || '').slice(-200));
      if (v.type === 'image') { v.video = `${rel}/drawn.mp4`; v.videoStart = slots[k].from / props.fps; } else { v.bgVideo = `${rel}/drawn.mp4`; v.bgVideoStart = slots[k].from / props.fps; }
      drawnOk++;
    });
    console.log(`코드 그림(${drawStyle}) ${drawnOk}장면, ${(from / props.fps).toFixed(1)}초 (${((Date.now() - td) / 1000).toFixed(0)}초 걸림)`);
  } catch (e) { // 그림이 실패해도 글자 장면으로 렌더는 계속한다
    drawError = String((e && e.message) || e).slice(0, 300); drawnOk = 0;
    warnings.push('코드 그림 실패 → 그림 없이: ' + drawError);
    (job.scenes || []).forEach(s => { const v = s && s.visual; if (v && v.draw) { delete v.draw; delete v.src; delete v.bgSrc; } });
    props = prepare(job);
  }
}
if (!job.no_voice) props.audioSrc = `${rel}/voice.mp3`;

// ── 입체 영상(visual.motion3d): AI 영상 모델 없이 그림 한 장을 코드로 움직인다 (tools/parallax3d.py) ──
// 이미지 장면 = src → video, 그래픽 장면 = bgSrc → bgVideo. 이미 영상이 있으면 건너뛰고, 실패하면 그림 그대로(기존 줌)
let motionOk = 0, motionFail = 0;
props.scenes.forEach((s, i) => {
  const v = s.visual;
  if (!v.motion3d) return;
  const isImg = v.type === 'image';
  const pic = isImg ? v.src : v.bgSrc;
  if ((isImg ? v.video : v.bgVideo) || !pic || !String(pic).startsWith('job/')) return;
  const out = `${rel}/motion_${i}.mp4`;
  const seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, i + 1) % 100000;
  const r = spawnSync(process.env.PARALLAX_PYTHON || 'python3', [path.join(__dirname, 'tools/parallax3d.py'), path.join(__dirname, 'public', pic), path.join(__dirname, 'public', out),
    '--sec', (s.end - s.start + 0.5).toFixed(2), '--fps', String(props.fps), '--seed', String(seed), '--model', process.env.PARALLAX_MODEL || ''], { encoding: 'utf8', timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status === 0 && fs.existsSync(path.join(__dirname, 'public', out))) {
    if (isImg) { v.video = out; v.videoStart = 0; } else { v.bgVideo = out; v.bgVideoStart = 0; }
    motionOk++;
    const note = String(r.stderr || '').split('\n').find(l => l.startsWith('깊이 모델')); // 모델 없이 간단한 깊이로 만든 경우만 알린다
    if (note) warnings.push(`장면 ${i + 1} ${note.slice(0, 160)}`);
    console.log(`장면 ${i + 1} ${r.stdout.trim()}`);
  } else {
    motionFail++;
    warnings.push(`장면 ${i + 1} 입체 영상 실패 → 그림으로: ${String(r.stderr || r.error || '').trim().slice(-200)}`);
  }
});
if (!props.alignmentExact) warnings.push('정렬 문자와 대본이 달라 장면 시점을 비율로 근사했습니다');

// ── 배경음악 ──
if (job.music_url) {
  try {
    fs.writeFileSync(path.join(dir, 'music.mp3'), await fetchBuf(job.music_url));
    props.musicSrc = `${rel}/music.mp3`;
    props.musicVolume = Number.isFinite(Number(job.music_volume)) ? Number(job.music_volume) : 0.16;
  } catch (e) { warnings.push('배경음악 생략: ' + e.message); }
}

// 쇼츠 썸네일 배경(클립 한 프레임)도 public에 있어야 하므로 번들 전에 뽑아 둔다
const thumbBg = job.thumbnail && job.thumbnail.text ? pickThumbBg() : undefined;

// public 파일을 다 놓은 뒤에 번들해야 staticFile로 읽힌다
console.log(`assets ready (${((Date.now() - t0) / 1000).toFixed(0)}s) — images ${imgOk} ok / ${imgFail} failed, clips ${clipOk} ok / ${clipFail} failed`);
// 코드 그림 때문에 이미 번들했으면 그 뒤에 생긴 파일(그림·음악·썸네일 배경)만 옮겨 넣는다
if (serveUrl) fs.cpSync(dir, path.join(serveUrl, 'public', rel), { recursive: true });
else serveUrl = await makeBundle();
const composition = await selectComposition({ serveUrl, id: isLong ? 'Long' : 'Short', inputProps: props, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });

// 썸네일은 영상보다 먼저 만든다 (렌더가 길어서 실패하면 원인 파악이 늦어지지 않게)
// 롱폼: 1280×720 'Thumb' / 쇼츠: 1080×1920 'ThumbShort' (job.thumbnail.text가 있을 때만)
// 쇼츠 배경: thumbnail.src → thumbnail.scene 장면의 실사 클립 한 프레임 → 그 장면 이미지 → 첫 이미지 장면 → 사진 배경
function frameFromClip(clipRel, sec) {
  try {
    const out = path.join(dir, 'thumb_frame.jpg');
    const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-ss', String(sec), '-i', path.join(__dirname, 'public', clipRel), '-frames:v', '1', '-q:v', '2', out], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    return r.status === 0 && fs.existsSync(out) ? `${rel}/thumb_frame.jpg` : '';
  } catch (e) { return ''; }
}
function pickThumbBg() {
  if (thumbSrc) return thumbSrc;
  const sc = props.scenes;
  const want = Number.isInteger(Number(job.thumbnail.scene)) ? Number(job.thumbnail.scene) : -1;
  const order = [...(sc[want] ? [sc[want]] : []), ...sc.filter(s => s.visual.type === 'image'), ...sc];
  for (const s of order) {
    const v = s.visual || {};
    if (v.type === 'image' && v.video && !/^https?:/.test(v.video)) { const f = frameFromClip(v.video, Math.min(2, Math.max(0.5, (s.end - s.start) / 3))); if (f) return f; }
    if (v.type === 'image' && v.src) return v.src;
    if (!isLong && v.bgSrc) return v.bgSrc;
  }
  return undefined;
}
let thumbPath = null;
if (job.thumbnail && job.thumbnail.text) {
  try {
    const tp = { category: props.category, lang: props.lang, text: String(job.thumbnail.text).slice(0, 40), highlight: job.thumbnail.highlight || [], badge: String(job.thumbnail.badge || '').slice(0, 14), src: thumbBg };
    const still = await selectComposition({ serveUrl, id: isLong ? 'Thumb' : 'ThumbShort', inputProps: tp, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });
    thumbPath = outArg.replace(/\.mp4$/, '') + '.jpg';
    await renderStill({ serveUrl, composition: still, inputProps: tp, output: thumbPath, imageFormat: 'jpeg', jpegQuality: isLong ? 90 : 85, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });
    // 유튜브 썸네일은 2MB 이하
    if (fs.statSync(thumbPath).size > 1.9e6) await renderStill({ serveUrl, composition: still, inputProps: tp, output: thumbPath, imageFormat: 'jpeg', jpegQuality: 70, browserExecutable: BROWSER, timeoutInMilliseconds: 120000 });
  } catch (e) { warnings.push('썸네일 생성 실패: ' + e.message); thumbPath = null; }
}


// ── 음량 맞추기: 유튜브 기준(-14 LUFS)으로 전체 소리를 올린다 (영상은 다시 인코딩하지 않음) ──
// 유튜브는 큰 소리만 줄이고 작은 소리는 키워 주지 않아서, 작게 올리면 그대로 작게 들린다.
const TARGET_LUFS = -14;
function normalizeLoudness(file, bitrate) {
  const ff = (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const ln = `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11`;
  const p1 = ff(['-i', file, '-map', '0:a:0', '-af', `${ln}:print_format=json`, '-f', 'null', '-']);
  if (p1.error) return { skipped: 'ffmpeg 없음: ' + p1.error.message };
  const m = String(p1.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) return { skipped: '음량 측정 실패' };
  const j = JSON.parse(m[0]);
  const tmp = file.replace(/\.mp4$/, '') + '.norm.mp4';
  const p2 = ff(['-y', '-i', file, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy',
    '-af', `${ln}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,aresample=48000`,
    '-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', tmp]);
  if (p2.status !== 0 || !fs.existsSync(tmp)) return { skipped: '음량 적용 실패: ' + String(p2.stderr || '').slice(-300) };
  fs.renameSync(tmp, file);
  return { before_lufs: Number(j.input_i), target_lufs: TARGET_LUFS };
}

const tr = Date.now();
let lastLog = 0;
await renderMedia({
  serveUrl, composition, inputProps: props, codec: 'h264', crf: isLong ? 26 : 23, audioBitrate: isLong ? '160k' : '192k',
  outputLocation: outArg, browserExecutable: BROWSER, timeoutInMilliseconds: 120000,
  onProgress: ({ progress }) => { const step = isLong ? 20 : 10; const p = Math.floor(progress * step); if (p > lastLog) { lastLog = p; console.log(`render ${Math.round(p * 100 / step)}% (${((Date.now() - tr) / 60000).toFixed(1)}분)`); } },
});

const loudness = normalizeLoudness(outArg, isLong ? '160k' : '192k');
if (loudness.skipped) warnings.push('음량 맞추기 생략: ' + loudness.skipped);
else console.log(`loudness ${loudness.before_lufs} → ${loudness.target_lufs} LUFS`);

const result = {
  job_id: id,
  status: 'done',
  duration_sec: Math.round(props.durationInFrames / props.fps),
  render_sec: Math.round((Date.now() - tr) / 1000),
  total_sec: Math.round((Date.now() - t0) / 1000),
  size_mb: Number((fs.statSync(outArg).size / 1e6).toFixed(1)),
  format: isLong ? 'long' : 'short',
  scenes: isLong ? props.scenes.length : props.scenes.map(s => s.visual.type),
  chapters: props.chapters || [],
  thumbnail: thumbPath ? path.basename(thumbPath) : null,
  images: { ok: imgOk, failed: imgFail },
  clips: { ok: clipOk, failed: clipFail },
  interviews,
  nasa: props.scenes.filter(s => /NASA/.test(s.credit || '')).length,
  motion3d: { ok: motionOk, failed: motionFail },
  drawn: { ok: drawnOk, style: drawStyle, error: drawError },
  loudness,
  warnings,
  source: job.source || null,
};
fs.writeFileSync(outArg + '.result.json', JSON.stringify(result));
console.log(JSON.stringify(result));
