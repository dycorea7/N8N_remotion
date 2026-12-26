// 인터뷰 클립(CEO 발언 등)을 나레이션 사이에 끼워 넣는다. 클립이 나오는 동안 나레이션은 멈추고 클립의 원래 소리가 들린다.
//   장면에 clipBefore / clipAfter: [{ url, start, end, name, role, source, lines: [{ text, start, end }] }] 를 붙여 보낸다.
//     start/end = 원본 파일에서 쓸 구간(초), lines = 한글 자막 (start/end는 클립 시작을 0초로 한 시각)
//   1) prepareClips  : 구간을 잘라 화면(소리 없음)과 소리(나레이션 음량에 맞춤)로 나눈다
//   2) insertClips   : 장면·글자 타이밍에 클립 장면을 넣고, 그 뒤를 클립 길이만큼 민다
//   3) buildVoice    : 나레이션을 끊은 자리에 클립 소리를 넣어 음성 파일 하나로 만든다
// 클립 소리가 음성 파일 안에 들어가므로 영상 스타일(classic·editorial·keynote…)과 상관없이 똑같이 동작한다.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';

const GAP = 0.25;          // 클립이 끝나고 나레이션이 다시 시작하기 전 쉼 (초)
export const MAX_CLIP_SEC = 45;

function run(cmd, args, timeout) { return spawnSync(cmd, args, { timeout, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
function ff(args, what, timeout) {
  const r = run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], timeout);
  if (r.status !== 0) throw new Error(`${what} 실패: ${String(r.stderr || r.error || '').slice(-300)}`);
  return r;
}
const round = n => Math.round(n * 1000) / 1000;

export function probe(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', file]);
  let j = {};
  try { j = JSON.parse(r.stdout || '{}'); } catch (e) { /* 읽을 수 없는 파일 */ }
  const streams = j.streams || [], v = streams.find(s => s.codec_type === 'video');
  return { duration: Number(j.format && j.format.duration) || 0, video: v ? { w: v.width, h: v.height } : null, audio: streams.some(s => s.codec_type === 'audio') };
}

/** 음량(LUFS) 측정 */
export function measureLoudness(file) {
  const r = run('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-map', '0:a:0', '-af', 'loudnorm=print_format=json', '-f', 'null', '-']);
  const m = String(r.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) return null;
  const j = JSON.parse(m[0]);
  return Number.isFinite(Number(j.input_i)) ? { i: Number(j.input_i), tp: Number(j.input_tp) } : null;
}

/** 위키미디어 공용의 긴 영상에서 필요한 구간만 가져온다 (전체를 받지 않는다). 반환값의 start/end는 잘라 온 파일 기준 */
export const isCommons = url => /^https:\/\/upload\.wikimedia\.org\/[\w%./()'!,~*+-]+$/.test(String(url || ''));
export function fetchCommonsSegment({ clip, out }) {
  const a = Math.max(0, Number(clip.start) || 0), b = Number(clip.end);
  if (!(b > a) || b - a > MAX_CLIP_SEC) throw new Error(`${clip.name || ''} 클립 구간이 잘못됐습니다: ${clip.start}~${clip.end}`);
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      ff(['-user_agent', 'clip-renderer/1.0', '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_on_network_error', '1', '-ss', String(a), '-t', String(round(b - a + 0.1)), '-i', clip.url, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-c:a', 'pcm_s16le', '-f', 'matroska', out], `${clip.name || ''} 위키미디어 구간 받기`, 4 * 60e3);
      if (!okSegment(out, b - a)) throw new Error(`${clip.name || ''} 위키미디어 구간이 비었거나 짧습니다 (429 가능)`);
      return { ...clip, start: 0, end: round(b - a) };
    } catch (e) { last = e; if (i < 2) spawnSync('sleep', [String(/429|Too Many/i.test(String(e.message)) ? 90 * (i + 1) : 3 * (i + 1))]); }
  }
  throw last;
}

/** 작업에서 클립을 나오는 순서대로 모은다. at = 이 번호의 장면 바로 앞에 끼운다 */
export function collectClips(job) {
  const scenes = (job.scenes || []).filter(s => s && String(s.narration || '').trim());
  const out = [];
  scenes.forEach((s, i) => {
    for (const c of s.clipBefore || []) out.push({ at: i, clip: c });
    // 마지막 장면(아웃트로) 뒤에는 넣지 않는다 → 아웃트로 앞으로
    for (const c of s.clipAfter || []) out.push({ at: Math.min(i + 1, scenes.length - 1), clip: c });
  });
  return out.map((x, k) => ({ ...x, k })).sort((a, b) => a.at - b.at || a.k - b.k);
}

/** 구간 파일에 화면과 소리가 모두 있고 길이가 맞는지. 서버가 중간에 끊으면 ffmpeg는 빈 파일을 만들고도 성공으로 끝난다 */
const okSegment = (file, sec) => { try { const i = probe(file); return !!(i.video && i.audio && i.duration > sec - 0.6); } catch { return false; } };

/**
 * 위키미디어 원본을 한 번만 받는다 (같은 영상의 여러 구간을 구간마다 따로 요청하면 429로 막힌다).
 * 너무 크거나 받지 못하면 null → 구간만 받는 방식으로 넘어간다
 */
export async function downloadCommons(url, out, { maxBytes = 900e6, tries = 4, wait = s => new Promise(ok => setTimeout(ok, s * 1000)) } = {}) {
  for (let i = 0; i < tries; i++) {
    let pause = 15 * (i + 1);
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'clip-renderer/1.0' }, signal: AbortSignal.timeout(15 * 60e3) });
      const size = Number(res.headers.get('content-length')) || 0;
      if (res.status === 429 || res.status >= 500) { pause = Math.min(300, Number(res.headers.get('retry-after')) || 60 * (i + 1)); await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
      if (!res.ok || size > maxBytes) { await res.body?.cancel(); console.log(`위키미디어 원본 받기 건너뜀: HTTP ${res.status}, ${Math.round(size / 1e6)}MB`); return null; }
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(out));
      const got = fs.statSync(out).size;
      if (size && got !== size) throw new Error(`받은 크기가 다릅니다 (${got}/${size})`);
      console.log(`위키미디어 원본 ${Math.round(got / 1e6)}MB 받음`);
      return out;
    } catch (e) {
      console.log(`위키미디어 원본 받기 ${i + 1}번째 실패: ${e.message}`);
      if (i < tries - 1) await wait(pause);
    }
  }
  fs.rmSync(out, { force: true });
  return null;
}

/** 원본 파일 → 화면(mp4, 소리 없음) + 소리(wav). voiceLufs에 맞춰 소리 크기를 조절한다 */
export function cutClip({ file, clip, dir, k, fps, voiceLufs, size = [1920, 1080] }) {
  const info = probe(file);
  const who = clip.name || `클립 ${k + 1}`;
  if (!info.video) throw new Error(`${who} 클립에 영상이 없습니다`);
  if (!info.audio) throw new Error(`${who} 클립에 소리가 없습니다`);
  const start = Math.max(0, Number(clip.start) || 0);
  const end = Math.min(info.duration, Number(clip.end) > start ? Number(clip.end) : info.duration, start + MAX_CLIP_SEC);
  const dur = round(end - start);
  if (!(dur >= 1)) throw new Error(`${who} 클립 구간이 잘못됐습니다: ${clip.start}~${clip.end} (파일 ${info.duration.toFixed(1)}초)`);
  const [W, H] = size;
  const video = path.join(dir, `iv_${k}.mp4`), audio = path.join(dir, `iv_${k}.wav`), poster = path.join(dir, `iv_${k}.jpg`);
  // 화면 비율이 다르면(세로 영상 등) 흐린 배경 위에 전체 화면을 보여 준다. 끝에 1초 멈춘 화면을 붙여 전환 때 검은 화면이 없게 한다
  const fit = `[0:v]setpts=PTS-STARTPTS,split[a][b];[a]scale=${W / 8}:${H / 8}:force_original_aspect_ratio=increase,crop=${W / 8}:${H / 8},gblur=sigma=6,eq=brightness=-0.12,scale=${W}:${H}[bg];[b]scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=${fps},tpad=stop_mode=clone:stop_duration=1,format=yuv420p[v]`;
  ff(['-ss', String(start), '-t', String(dur), '-i', file, '-filter_complex', fit, '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', video], `${who} 화면 자르기`);
  ff(['-i', video, '-ss', String(Math.min(1, dur / 2)), '-frames:v', '1', '-q:v', '2', poster], `${who} 정지 화면`);
  // 소리: 나레이션과 같은 크기로 (가장 큰 소리가 -1.5dB를 넘지 않게)
  const raw = path.join(dir, `iv_${k}_raw.wav`);
  ff(['-ss', String(start), '-t', String(dur), '-i', file, '-map', '0:a:0', '-vn', '-ac', '2', '-ar', '44100', raw], `${who} 소리 자르기`);
  const m = measureLoudness(raw);
  let gain = 0;
  if (m && m.i > -60) gain = Math.max(-20, Math.min(24, (Number.isFinite(voiceLufs) ? voiceLufs : -18) - m.i));
  else throw new Error(`${who} 클립 구간에 들리는 소리가 없습니다`);
  ff(['-i', raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false,afade=t=in:d=0.06,afade=t=out:st=${Math.max(0, dur - 0.12).toFixed(3)}:d=0.12,apad,atrim=0:${dur}`, '-ar', '44100', '-ac', '2', audio], `${who} 소리 맞추기`);
  return { video, audio, poster, dur, gain: round(gain) };
}

/** 장면과 글자 타이밍에 클립을 넣는다. cuts = 나레이션을 끊는 시각 (원래 나레이션 기준) */
export function insertClips(job, list) {
  const scenes = (job.scenes || []).filter(s => s && String(s.narration || '').trim());
  const al = job.alignment || {};
  const chars = al.characters || [], st = al.character_start_times_seconds || [], en = al.character_end_times_seconds || [];
  if (!chars.length || chars.length !== st.length || chars.length !== en.length) throw new Error('alignment 형식이 올바르지 않습니다');
  const narr = scenes.map(s => String(s.narration).trim());
  const script = narr.join('\n'), exact = chars.join('') === script;
  const offs = []; let acc = 0;
  for (const n of narr) { offs.push(acc); acc += n.length + 1; }
  // 장면 첫 글자의 위치. 대본과 글자가 다르면 비율로 찾고, 단어 중간이 잘리지 않게 가까운 줄바꿈·띄어쓰기로 옮긴다
  const charAt = i => {
    if (exact || i === 0) return offs[i];
    const g = Math.min(chars.length - 1, Math.round(offs[i] * chars.length / script.length));
    for (const re of [/\n/, /\s/]) for (let d = 0; d < 60; d++) for (const j of [g - d, g + d]) if (j > 0 && j < chars.length - 1 && re.test(chars[j])) return j + 1;
    return g;
  };
  const cutAt = c0 => {
    if (c0 <= 0) return 0;
    let p = c0 - 1; while (p > 0 && /\s/.test(chars[p])) p--;
    const a = en[p], b = Math.max(a, st[c0]);
    return round(b - a >= 0.3 ? b - 0.15 : (a + b) / 2);
  };

  const C = [], S = [], E = [], outScenes = [], pieces = [], inserts = [];
  let shift = 0, ci = 0, lastCut = 0, li = 0;
  const copyTo = c1 => { for (; ci < c1; ci++) { C.push(chars[ci]); S.push(round(st[ci] + shift)); E.push(round(en[ci] + shift)); } };
  for (let i = 0; i < scenes.length; i++) {
    while (li < list.length && list[li].at === i) {
      const x = list[li++], c0 = charAt(i), cut = cutAt(c0);
      copyTo(c0);
      if (cut > lastCut) pieces.push({ voice: [lastCut, cut] });
      lastCut = cut;
      pieces.push({ clip: x.k, dur: x.dur, gap: GAP });
      const t0 = cut + shift, L = x.dur + GAP;
      const lines = (Array.isArray(x.clip.lines) ? x.clip.lines : []).map(l => ({ text: String((l && l.text) || '').replace(/\s+/g, ' ').trim(), start: Number(l && l.start) || 0, end: Number(l && l.end) || 0 })).filter(l => l.text);
      const text = lines.map(l => l.text).join(' ') || `${x.clip.name || '인터뷰'} 인터뷰`;
      const T = Array.from(text).join('').split(''); // prepare가 쓰는 문자열 길이와 같은 단위
      const a = t0 + 0.15, step = Math.max(0.001, (x.dur - 0.35) / T.length);
      T.forEach((ch, n) => { C.push(ch); S.push(round(a + n * step)); E.push(round(a + (n + 1) * step)); });
      C.push('\n'); S.push(round(t0 + x.dur)); E.push(round(t0 + x.dur));
      outScenes.push({
        narration: text, chapter: scenes[i].chapter,
        // 첫 장면이 아닌 챕터 표지 앞의 클립은 앞 챕터에 속한다
        ...(i > 0 ? { chapter: scenes[i - 1].chapter } : {}),
        visual: { type: 'image', src: x.poster, text: '', highlight: [] },
        interview: { video: x.video, dur: x.dur, name: x.clip.name, role: x.clip.role, source: x.clip.source, lines },
      });
      inserts.push({ at: round(t0), dur: x.dur, name: x.clip.name });
      shift = round(shift + L);
    }
    const { clipBefore, clipAfter, ...rest } = scenes[i];
    outScenes.push(rest);
  }
  copyTo(chars.length);
  pieces.push({ voice: [lastCut, null] });
  return { scenes: outScenes, alignment: { characters: C, character_start_times_seconds: S, character_end_times_seconds: E }, pieces, inserts };
}

/** 나레이션 조각과 클립 소리를 이어 음성 파일 하나로 */
export function buildVoice({ voice, pieces, audios, out }) {
  const inputs = ['-i', voice], idx = {}, f = [], tags = [];
  Object.keys(audios).forEach((k, n) => { inputs.push('-i', audios[k]); idx[k] = n + 1; });
  const nVoice = pieces.filter(p => p.voice).length;
  f.push(`[0:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=${nVoice}${Array.from({ length: nVoice }, (_, i) => `[s${i}]`).join('')}`);
  let vi = 0;
  pieces.forEach((p, i) => {
    if (p.voice) f.push(`[s${vi++}]atrim=start=${p.voice[0]}${p.voice[1] == null ? '' : `:end=${p.voice[1]}`},asetpts=PTS-STARTPTS[p${i}]`);
    else f.push(`[${idx[p.clip]}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,apad=pad_dur=${p.gap + 0.05},atrim=end=${round(p.dur + p.gap)},asetpts=PTS-STARTPTS[p${i}]`);
    tags.push(`[p${i}]`);
  });
  f.push(`${tags.join('')}concat=n=${pieces.length}:v=0:a=1[out]`);
  ff([...inputs, '-filter_complex', f.join(';'), '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', '192k', out], '나레이션에 클립 소리 넣기');
}
