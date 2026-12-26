// n8n 코드 노드들을 가짜 입력으로 차례로 돌려 본다: node run_nodes.mjs
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
import { collectClips, insertClips } from '../../../remotion/lib/interview.mjs';
import { prepare } from '../../../remotion/lib/prepare.mjs';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AF = Object.getPrototypeOf(async function () {}).constructor;
export const out = {};
const items = a => a.map(x => (x && x.json !== undefined ? x : { json: x }));
export const set = (n, a) => { out[n] = items(a); };
const $ = n => { if (!out[n]) return { isExecuted: false, first: () => { throw new Error('노드가 실행되지 않음: ' + n); }, all: () => { throw new Error('노드가 실행되지 않음: ' + n); } }; return { isExecuted: true, first: () => out[n][0], all: () => out[n] }; };
const $now = { toFormat: () => '20260101_000000' };
export async function run(file, name, input) {
  const inp = items(input);
  const log = []; const con = { log: (...a) => log.push(a.join(' ')) };
  const self = { helpers: { getBinaryDataBuffer: async (i, p) => Buffer.from(inp[i].binary[p].data, 'base64') } };
  out[name] = items(await new AF('$', '$json', '$input', '$now', 'console', fs.readFileSync(path.join(dir, file), 'utf8')).call(self, $, inp[0].json, { all: () => inp, first: () => inp[0] }, $now, con));
  if (process.env.V) console.log('·', name, '|', log.join(' / ').slice(0, 300));
  return out[name].map(x => x.json);
}
const speech = (t0, sents) => { const w = []; let t = t0; for (const s of sents) { for (const x of s.split(' ')) { w.push({ text: x, start: t, end: t + 0.3, type: 'word' }, { text: ' ', start: t + 0.3, end: t + 0.35, type: 'spacing' }); t += 0.35; } t += 0.4; } return { language_code: 'eng', words: w }; };

export async function pipeline(nasaSearch) {
  for (const k of Object.keys(out)) delete out[k];
  set('Read Clip Sheet', [
    { row_number: 2, 상태: '완료', 주제: '옛 주제', 파일이름: 'old', 인물: 'A', 출처: 'x' },
    { row_number: 3, 상태: '대기', 주제: 'AI와 우주', 파일이름: 'Clip One', 인물: '홍길동', 직함: '예시 CEO', 출처: '예시 채널', 출처링크: 'https://example.com', 라이선스: 'CC BY', 시작초: '', 끝초: '' },
    { row_number: 4, 상태: '대기', 주제: '다른 주제', 파일이름: 'zzz', 인물: 'B', 출처: 'x' },
    { row_number: 5, 상태: '대기 ', 주제: 'AI와 우주', 파일이름: '둘째.mp4', 인물: '김예시', 출처: '예시 강연', 시작초: '0:02', 끝초: 7 }]);
  set('List Clip Files', [{ id: 'F1', name: 'clip one.MP4' }, { id: 'F2', name: '둘째.mp4'.normalize('NFD') }]);
  const pc = await run('pick_clips.js', 'Pick Clips', [{}]);
  assert.deepEqual(pc.map(x => [x.id, x.fileId, x.rowNumber, x.start, x.end]), [['C1', 'F1', 3, null, null], ['C2', 'F2', 5, 2, 7]]);
  set('ElevenLabs Transcribe', [speech(1, ['Hello and welcome to the show.', 'I think change is coming faster than anyone expected.', 'So start learning today.', 'Thank you.']), speech(0, ['One two three four five.', 'Six seven eight nine ten eleven.', 'Twelve thirteen fourteen.'])]);
  await run('clip_segments.js', 'Clip Segments', out['ElevenLabs Transcribe']);
  // 줄 번호가 밀려도 실제 말로 맞는 줄을 찾는다
  const cl = await run('clip_lines.js', 'Clip Lines', [{ content: [{ type: 'text', text: 'ok ' + JSON.stringify({ clips: { C1: { from: 2, to: 3, start_words: 'I think change is coming', end_words: 'So start learning today.', gist: '빠르다' }, C2: {} } }) }] }]);
  assert(cl[0].clips[0].original === 'I think change is coming faster than anyone expected. So start learning today.');
  const ko = Object.fromEntries(cl[0].clips.map(c => [c.id, Object.fromEntries(c.rows.map((x, i) => [i + 1, '자막 ' + (i + 1)]))]));
  const cr = await run('clip_ready.js', 'Clip Ready', [{ content: [{ type: 'text', text: JSON.stringify(ko) }] }]);
  const [a, b] = cr[0].clips;
  assert(a.lines.length === cl[0].clips[0].rows.length && a.start > 3 && b.start >= 1.4 && b.end <= 8.5);
  const kit = JSON.parse(fs.readFileSync(path.join(dir, 'prompt_kit.json'), 'utf8'));
  const br = await run('build_request.js', 'Build Longform Request', [kit]);
  const pr = br[0].body.messages[0].content;
  assert(!pr.includes('{{') && pr.includes('C2: 김예시') && pr.includes('Topic: AI와 우주'));
  const N = i => `이 장면은 ${i}번 이야기예요. 로켓이 올라가는 모습을 보면서 우리가 무엇을 준비할지 천천히 같이 생각해 볼까요. 숫자는 ${i + 10}%라고 해 볼게요.`;
  const chapters = Array.from({ length: 7 }, (_, c) => ({ title: '장 ' + (c + 1), scenes: Array.from({ length: 14 }, (_, k) => ({ narration: N(c * 14 + k), tone: 'curious', visual: k % 3 === 1 ? { type: 'image', prompt: 'a tall rocket lifting off from a launch pad at dawn', footage: 'rocket launch liftoff flames' } : k % 3 === 2 ? { type: 'stat', label: '비율', value: c * 14 + k + 10, suffix: '%', bg: 'a quiet city street at night with lights', bgFootage: 'city street night traffic' } : { type: 'headline', text: '핵심 ' + k } })) }));
  chapters[0].scenes.splice(2, 0, { clip: 'C1' });
  chapters[3].scenes.unshift({ clip: 'c2' });      // 챕터 첫 장면에 잘못 넣은 경우
  chapters[4].scenes.splice(3, 0, { clip: 'C1' }); // 두 번 쓴 경우
  chapters[6].scenes[13].visual = { type: 'outro', text: '끝', cta: '구독' };
  const script = { title: '제목', description: '설명', tags: ['a'], hashtags: ['#a'], category: 'other', mood: 'calm_reflective', style: 'either', thumbnail: { text: '썸네일', prompt: 'a glowing city skyline at night' }, chapters };
  const msg = { content: [{ type: 'text', text: JSON.stringify(script) }], stop_reason: 'end_turn' };
  set('Claude - Longform Script', [msg]);
  const lc = await run('length_check.js', 'Length Check', [msg]);
  await run('final_script.js', 'Final Script', [lc[0].longEnough ? lc[0] : msg]);
  const fr = await run('fact_check_request.js', 'Fact Check Request', [out['Final Script'][0]]);
  assert(fr[0].body.messages[0].content.includes('- 홍길동: I think'));
  const fv = await run('fact_verdict.js', 'Fact Verdict', [{ content: [{ text: '{"ok":false,"problems":[{"text":"t","issue":"i"}]}' }] }]);
  assert(fv[0].fixBody.messages.length === 3);
  const [p] = await run('parse_script.js', 'Parse Longform Script', [out['Final Script'][0]]);
  assert.equal(p.scenes.length, 98);
  assert.deepEqual(p.scenes.map((s, i) => (s.clipAfter ? i + ':' + s.clipAfter.map(c => c.id) : '')).filter(Boolean), ['1:C1', '41:C2']);
  assert.equal(p.scenes[42].visual.type, 'chapter');
  const tc = await run('tts_chunks.js', 'TTS Chunks', [p]); assert(tc.every(x => x.text.length <= 1600));
  const fj = await run('prepare_footage_jobs.js', 'Prepare Footage Jobs', [{}]);
  const nj = await run('nasa_jobs.js', 'NASA Jobs', [{}]);
  assert(nj.length === 20 && fj.length > nj.length && nj[0].q === 'rocket launch');
  set('Pixabay Search', fj.map((j, k) => ({ hits: [{ id: k, duration: 12, tags: 'rocket, fire, sky', pageURL: 'https://pixabay.com/x', videos: { large: { url: 'https://cdn/x.mp4', width: 1920, height: 1080, size: 9e6, thumbnail: 'https://cdn/x.jpg' } } }] })));
  set('NASA Search', await nasaSearch(nj));
  const [fc] = await run('footage_candidates.js', 'Footage Candidates', [{}]);
  const nasaN = Object.values(fc.cands).filter(c => c.list[0].id.toString().startsWith('nasa:')).length;
  assert(nasaN > 0, 'NASA 후보가 없습니다');
  const picks = Object.fromEntries(Object.keys(fc.cands).map(s => [s, s + '-C1']));
  const [pf] = await run('pick_footage.js', 'Pick Footage', [{ content: [{ type: 'text', text: JSON.stringify({ picks }) }] }]);
  set('Read Longform Log', [{ a: 1 }]);
  const ij = await run('prepare_image_jobs.js', 'Prepare Image Jobs', [{}]);
  set('Image Loop', ij.map(() => ({ images: [{ url: 'https://fal/x.jpg' }] })));
  const script2 = p.scenes.map(s => s.narration).join('\n'), C = script2.split('');
  set('TTS Unpack', [{ alignment: { characters: C, character_start_times_seconds: C.map((_, i) => i * 0.12), character_end_times_seconds: C.map((_, i) => i * 0.12 + 0.11) } }]);
  set('Upload Voice to Drive', [{ id: 'V' }]); set('List Music Files', [{ id: 'M', name: 'calm_reflective_1.mp3' }]);
  await run('build_render_job.js', 'Build Render Job', [{}]);
  const job = JSON.parse(Buffer.from(out['Build Render Job'][0].binary.data.data, 'base64').toString());
  const meta = out['Build Render Job'][0].json;
  assert(meta.interviews === 2 && meta.nasaClips > 0 && meta.branch === 'interview-clips');
  // 렌더러가 이 작업을 그대로 받아들이는지: 클립을 끼운 뒤에도 글자와 타이밍이 정확히 맞아야 한다
  const list = collectClips(job).map(x => ({ ...x, dur: 8, video: 'job/a.mp4', poster: 'job/a.jpg' }));
  const ins = insertClips(job, list), before = prepare(job), after = prepare({ ...job, scenes: ins.scenes, alignment: ins.alignment });
  assert(after.alignmentExact && after.scenes.filter(s => s.interview).length === 2);
  assert(Math.abs(after.durationInFrames - before.durationInFrames - 24 * 16.5) <= 2);
  assert(Math.abs(after.scenes.at(-1).start - before.scenes.at(-1).start - 16.5) < 0.02);
  set('Check Render Result', [{ chapters: after.chapters, nasa: 2, jobId: 'j' }]);
  const [um] = await run('build_upload_meta.js', 'Build Upload Meta', [{}]);
  assert(/🎬 영상 출처\n- 홍길동: 예시 채널 \(CC BY\) https:\/\/example.com\n- 김예시: 예시 강연\n- 우주·로켓 영상: NASA/.test(um.description) && um.chapterCount === 7);
  let rows = await run('clip_rows.js', 'Clip Rows', [{}]); assert(rows[0].상태 === '거절' && rows[1].row_number === 5);
  set('YouTube Upload', [{ uploadId: 'abc' }]); rows = await run('clip_rows.js', 'Clip Rows', [{}]); assert(rows[0].상태 === '완료' && rows[0].영상링크.endsWith('abc'));
  return { fc, pf, job };
}
// 위키미디어 공용 영상 하나에서 두 구간을 고르는 경우
export async function commonsPipeline(info) {
  delete out['Load Transcript'];
  const row = (n, memo) => ({ row_number: n, 상태: '대기', 주제: 'T', 파일이름: '', 인물: '일론 머스크', 직함: 'CEO', 출처: '', 출처링크: 'https://commons.wikimedia.org/wiki/File:Conversation_with_Elon_Musk_-_World_Economic_Forum_Annual_Meeting_2026.webm', 메모: memo, 자료: '- fact A' });
  set('Read Clip Sheet', [row(3, 'a'), row(4, 'b')]); set('List Clip Files', [{}]);
  const pc = await run('pick_clips.js', 'Pick Clips', [{}]);
  assert(pc.length === 2 && pc[1].src === 0 && pc[0].commons.startsWith('File:Conversation with Elon Musk - World'));
  const ct = await run('commons_titles.js', 'Commons Titles', pc); assert.equal(ct.length, 1);
  const cc = await run('commons_check.js', 'Commons Check', [info || { query: { pages: { 1: { videoinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/8/81/A.webm?utm_source=x', size: 3e8, mime: 'video/webm', duration: 2154, descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.webm', derivatives: [{ src: 'https://upload.wikimedia.org/t/A.480p.webm', type: 'video/webm; codecs="vp9"', height: 480 }, { src: 'https://upload.wikimedia.org/t/A.240p.webm?utm=1', type: 'video/webm; codecs="vp9"', height: 240 }], extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: '<a href="x">World Economic Forum</a>' }, DateTimeOriginal: { value: '2026-01-22' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0' } } }] } } } }]);
  assert(!/\?/.test(cc[0].url + cc[0].audioUrl) && cc[0].artist === 'World Economic Forum');
  const w = []; [['speaker_1', 'Welcome Elon to the stage.'], ['speaker_0', 'Solar is five times better in space.'], ['speaker_0', 'So we will launch AI satellites.'], ['speaker_1', 'Wow.'], ['speaker_0', 'The lowest cost place will be space.']].forEach(([s, x]) => x.split(' ').forEach(y => { const t = w.length * 0.4; w.push({ text: y, start: t, end: t + 0.35, type: 'word', speaker_id: s }); }));
  set('ElevenLabs Transcribe', [{ language_code: 'eng', words: w }]);
  const sg = await run('clip_segments.js', 'Clip Segments', out['ElevenLabs Transcribe']);
  const pr = sg[0].body.messages[0].content; assert(pr.includes('1 [') && pr.includes('S0: Solar') && pr.includes('(same transcript as C1)') && sg[0].prepared[0].segs.length === 5);
  const ans = (x, y) => [{ content: [{ type: 'text', text: JSON.stringify({ clips: { C1: { from: 0, to: 0, start_words: x[0], end_words: x[1] }, C2: { from: 9, to: 9, start_words: y[0], end_words: y[1] } } }) }] }];
  const A = ['Solar is five times better', 'we will launch AI satellites.'], B = ['The lowest cost place will', 'place will be space.'];
  // 받아쓴 결과를 파일로 저장했다가 다시 읽어도 결과가 같아야 한다
  const one = await run('clip_lines.js', 'x', ans(A, B));
  await run('transcript_file.js', 'Transcript File', out['ElevenLabs Transcribe']);
  const tf = out['Transcript File'][0]; assert(tf.json.name === cc[0].transcriptName && /^transcript_[\p{L}\p{N}_]+\.json$/u.test(tf.json.name));
  assert.deepEqual(await run('find_transcript.js', 'Find Transcript', cc), [{ transcriptName: tf.json.name, fileId: '', saved: false }]);
  set('List Clip Files', [{ id: 'other', name: 'b.json' }, { id: 'T1', name: tf.json.name }]);
  assert((await run('find_transcript.js', 'Find Transcript', cc))[0].fileId === 'T1');
  await run('load_transcript.js', 'Load Transcript', [tf]); delete out['ElevenLabs Transcribe'];
  assert.equal((await run('clip_segments.js', 'x', out['Load Transcript']))[0].body.messages[0].content, sg[0].body.messages[0].content);
  const cl = await run('clip_lines.js', 'Clip Lines', ans(A, B)); assert.deepEqual(cl, one);
  const T = o => [{ content: [{ type: 'text', text: '```json\n' + JSON.stringify(o) + '\n```' }] }];
  const good = Object.fromEntries(cl[0].clips.map(c => [c.id, Object.fromEntries(c.rows.map((x, i) => [i + 1, '가' + i]))]));
  const cr = await run('clip_ready.js', 'Clip Ready', T(good));
  assert(cr[0].facts === '- fact A' && cr[0].clips[0].url === cc[0].url && /CC BY 4.0/.test(cr[0].clips[0].credit) && cr[0].clips[1].start > cr[0].clips[0].end - 0.01);
  await assert.rejects(run('clip_ready.js', 'x', T({ C1: { 1: '가' }, C2: {} })), /줄 번호와 맞지/);
  { const [m] = await run('clip_ready.js', 'x', T({ ...good, C1: { ...good.C1, 2: '' } })), c = cl[0].clips[0]; assert(c.rows.length === 2 && m.clips[0].lines.length === 1 && m.clips[0].lines[0].end === c.rows[1].end); }
  await assert.rejects(run('clip_lines.js', 'x', ans(A, A)), /겹칩니다/);
  await assert.rejects(run('clip_lines.js', 'x', ans(['Welcome Elon to the stage.', 'better in space.'], B)), /여러 사람/);
  await assert.rejects(run('clip_lines.js', 'x', ans(['He never said this', 'we will launch AI satellites.'], B)), /맞지 않습니다/);
  const br = await run('build_request.js', 'B', [JSON.parse(fs.readFileSync(path.join(dir, 'prompt_kit.json'), 'utf8'))]); assert(br[0].body.messages[0].content.endsWith('- fact A'));
  return cc[0];
}
export const fakeNasa = async nj => nj.map((j, k) => ({ collection: { items: [
  { data: [{ nasa_id: 'brief' + k, title: 'Launch Briefing' }], links: [{ href: 'https://images-assets.nasa.gov/video/b/b~thumb.jpg', render: 'image' }] },
  { data: [{ nasa_id: 'Lift Off ' + k, title: 'Rocket Liftoff B-roll', description: 'NASA video' }], links: [{ href: 'http://images-assets.nasa.gov/video/Lift Off ' + k + '/Lift Off ' + k + '~thumb.jpg', rel: 'preview', render: 'image' }] }] } }));
if (process.argv[1] === fileURLToPath(import.meta.url)) { await commonsPipeline(); const r = await pipeline(fakeNasa); console.log('모두 통과 | 실사', Object.keys(r.pf.picks).length, '컷, NASA', Object.values(r.pf.picks).filter(p => String(p.video).startsWith('nasa:')).length); }
