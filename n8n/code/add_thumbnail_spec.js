// 렌더 작업 파일(job.json)에 쇼츠 썸네일 정보를 넣는다 → 렌더러가 9:16 썸네일 jpg도 만든다
// 문구 = 첫 장면(훅)의 화면 문구 또는 나레이션, 배경 = 장면 사진·실사 영상 한 프레임 (렌더러가 고름)
const item = $input.first();
const buf = await this.helpers.getBinaryDataBuffer(0, 'data');
const job = JSON.parse(buf.toString('utf8'));
const p = $('Parse Script JSON').first().json;
const cut = (t, n) => { t = String(t || '').trim(); if (t.length <= n) return t; const k = t.lastIndexOf(' ', n); return (k > n * 0.5 ? t.slice(0, k) : t.slice(0, n)).trim(); };
const s0 = (p.scenes || [])[0] || {};
const v0 = s0.visual || {};
const fromVisual = v0.type === 'headline' || v0.type === 'icon' ? v0.text : '';
// 숫자 표기: narration은 음성용 한글 읽기(칠십오만)라서 쓰지 않고, 자막용 display(75만)를 쓴다
const title = String(p.title || '').replace(/\s*[|｜].*$/, '').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();
const said = String(s0.display || '').split(/[.!?…]/)[0].trim();
const text = cut(fromVisual, 22) || (title && title.length <= 30 ? title : '') || (said && said.length <= 24 ? said : '') || cut(title || said, 26);
let highlight = (Array.isArray(v0.highlight) ? v0.highlight : []).filter(h => h && text.includes(h)).slice(0, 1);
if (!highlight.length) highlight = (text.match(/\d[\d,.]*\s?(?:천|백|만|억|조)*\s?(?:원|달러|명|배|년|개월|개|일|시간|분|%|퍼센트)?/) || []).slice(0, 1).map(h => h.trim());
let row = {};
try { row = $('Pick Next Topic').first().json || {}; } catch (e) {}
const BADGE = { bible: '오늘의 말씀', wealth: '돈 공부', health: '건강 상식', quote: '오늘의 명언', other: '' };
const badge = String(row.Source || '').trim() === 'series' && row.Series ? String(row.Series).trim().slice(0, 14) : (BADGE[p.category] || '');
const firstImg = (job.scenes || []).findIndex(s => s && s.visual && s.visual.type === 'image' && (s.visual.src || s.visual.video));
job.thumbnail = { text, highlight, badge, scene: firstImg >= 0 ? firstImg : 0 };
console.log('썸네일: ' + text + (badge ? ' [' + badge + ']' : '') + ' | 배경 장면 ' + (job.thumbnail.scene + 1));
const bin = await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(job), 'utf8'), (item.json.jobId || 'job') + '.json', 'application/json');
return [{ json: Object.assign({}, item.json, { thumbText: text }), binary: { data: bin } }];
