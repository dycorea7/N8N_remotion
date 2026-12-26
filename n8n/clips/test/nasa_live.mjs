// 실제 NASA 검색 → 후보 고르기 → 짧은 구간 가져오기 → 시험 렌더용 job.json (GitHub Actions에서 실행)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { commonsPipeline, pipeline } from './run_nodes.mjs';
const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': 'clip-license-lookup/1.0' } }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json(); };
// 위키미디어 공용: 실제 라이선스 조회 → 원본에서 구간만 받기
const cm = await commonsPipeline(await get('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=videoinfo&viprop=url%7Csize%7Cmime%7Cextmetadata%7Cderivatives&titles=' + encodeURIComponent('File:Conversation with Elon Musk - World Economic Forum Annual Meeting 2026.webm')));
console.log('위키미디어: ' + JSON.stringify(cm));
const Q = ['rocket launch', 'astronaut spacewalk', 'moon surface'];
const res = {}; for (const q of Q) res[q] = await get('https://images-api.nasa.gov/search?media_type=video&page_size=50&q=' + encodeURIComponent(q));
const r = await pipeline(async nj => nj.map((_, k) => res[Q[k % 3]]));
const nasa = []; for (const c of Object.values(r.fc.cands)) for (const x of c.list) if (String(x.id).startsWith('nasa:') && !nasa.some(n => n.id === x.id)) nasa.push(x);
console.log('NASA 후보 ' + nasa.length + '개'); nasa.forEach(n => console.log(' ', n.video, '|', n.tags, '|', n.poster));
const D = process.argv[2], sh = a => { const x = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (x.status) throw new Error(x.stderr); };
const N = ['로켓이 하늘로 올라가요.', '이제 직접 들어 볼게요.', '우주에서 본 지구예요.', '그래픽 뒤에도 영상이 나와요.', '오늘 이야기는 여기까지예요.'];
sh(['-f', 'lavfi', '-i', `sine=f=300:d=${N.length * 4}`, '-b:a', '128k', D + '/voice.mp3']);
sh(['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=5', '-f', 'lavfi', '-i', 'sine=f=1500:d=5', '-pix_fmt', 'yuv420p', '-c:a', 'aac', D + '/clip.mp4']);
const C = [], S = [], E = []; N.forEach((n, i) => { [...n].forEach((c, k) => { C.push(c); S.push(i * 4 + k * 3.4 / n.length); E.push(i * 4 + (k + 1) * 3.4 / n.length); }); if (i < N.length - 1) { C.push('\n'); S.push(i * 4 + 3.4); E.push(i * 4 + 3.4); } });
const v = k => nasa[Math.min(k, nasa.length - 1)];
const scenes = [{ type: 'image', src: v(0).poster, video: v(0).video }, { type: 'headline', text: '들어 보기' }, { type: 'image', src: v(2).poster, video: v(2).video }, { type: 'headline', text: '배경 영상', bgSrc: v(4).poster, bgVideo: v(4).video }, { type: 'outro', text: '끝', cta: '구독' }].map((visual, i) => ({ narration: N[i], visual, chapter: 0 }));
scenes[1].clipAfter = [{ url: D + '/clip.mp4', start: 0, end: 4, name: '홍길동', role: '예시', source: '시험', lines: [{ text: '시험 자막이에요.', start: 0, end: 4 }] },
  { url: cm.url, start: 1580, end: 1590, name: '일론 머스크', role: '스페이스X CEO', source: cm.artist + ' · ' + cm.license, lines: [{ text: '(위키미디어 구간 시험)', start: 0, end: 10 }] }];
fs.writeFileSync(D + '/job.json', JSON.stringify({ job_id: 'nasa_live', format: 'long', fps: 24, lang: 'ko', category: 'other', scenes, alignment: { characters: C, character_start_times_seconds: S, character_end_times_seconds: E }, audio_base64: fs.readFileSync(D + '/voice.mp3').toString('base64'), style: 'ai' }));
