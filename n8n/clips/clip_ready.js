// 고른 구간과 번역을 확인해 클립 정보를 완성한다 (시각은 받아쓰기 결과에서만 가져온다)
const src = $('Pick Clips').all().map(i => i.json);
const prepared = $('Clip Segments').first().json.prepared;
const raw = ($json.content || []).filter(c => c && c.type === 'text').map(c => c.text).join('');
let r = null;
try { r = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).clips; } catch (e) { /* 아래에서 알린다 */ }
if (!r) throw new Error('클립 자막 응답을 읽지 못했습니다: ' + raw.slice(0, 300));
const MAX_SEC = 30;
const n2 = x => Math.round(x * 100) / 100;
let commons = [];
try { commons = $('Commons Check').all().map(i => i.json); } catch (e) { /* 드라이브 클립 */ }
const taken = [];
const clips = src.map((c, k) => {
  const cm = c.commons ? commons[c.src] : null;
  const p = prepared[k], a = r[c.id] || {};
  const last = p.segs.length - 1;
  const from = p.fixed ? 0 : Math.max(0, Math.min(last, Math.floor(Number(a.from) || 0)));
  let to = p.fixed ? last : Math.max(from, Math.min(last, Math.floor(Number(a.to))));
  if (!Number.isFinite(to)) throw new Error(c.name + ' 클립에서 쓸 구간을 고르지 못했습니다');
  while (to > from && p.segs[to].end - p.segs[from].start > MAX_SEC) to--;
  const segs = p.segs.slice(from, to + 1), ko = (Array.isArray(a.ko) ? a.ko : []).map(x => String(x || '').trim());
  if (ko.length < segs.length || ko.slice(0, segs.length).some(x => !x)) throw new Error(c.name + ' 클립의 한글 자막이 빠졌습니다 (' + ko.length + '/' + segs.length + '줄)');
  // 한 사람의 말이어야 하고(짧은 맞장구는 허용), 같은 영상의 다른 클립과 겹치지 않아야 한다
  const total = segs.reduce((n, s) => n + s.end - s.start, 0), by = {};
  segs.forEach(s => { by[s.spk] = (by[s.spk] || 0) + s.end - s.start; });
  if (Math.max(...Object.values(by)) < total * 0.8) throw new Error(c.name + ' 클립 구간에 여러 사람의 말이 섞였습니다 (' + c.id + ') — 다시 실행하거나 메모를 자세히 적어 주세요');
  if (taken.some(x => x.src === c.src && c.commons && from <= x.to && to >= x.from)) throw new Error(c.name + ' 클립이 같은 영상의 다른 클립과 겹칩니다 (' + c.id + ')');
  taken.push({ src: c.src, from, to });
  // 앞뒤로 조금 여유를 두되 이웃한 말이 섞이지 않게
  const prevEnd = from > 0 ? p.segs[from - 1].end : 0, nextStart = to < last ? p.segs[to + 1].start : segs[segs.length - 1].end + 1;
  const start = n2(Math.max(0, segs[0].start - 0.2, (prevEnd + segs[0].start) / 2 > segs[0].start - 0.2 && prevEnd > 0 ? (prevEnd + segs[0].start) / 2 : 0));
  const end = n2(Math.min(segs[segs.length - 1].end + 0.35, (segs[segs.length - 1].end + Math.max(nextStart, segs[segs.length - 1].end)) / 2 + 0.05));
  const lines = segs.map((s, i) => ({ text: ko[i].slice(0, 90), start: n2(Math.max(0, s.start - start)), end: n2((i + 1 < segs.length ? segs[i + 1].start : end + 1) - start) }));
  return { id: c.id, url: cm ? cm.url : 'https://drive.google.com/uc?export=download&id=' + c.fileId, start, end, name: c.name, role: c.role,
    source: cm ? (c.source || cm.artist) + ' · ' + cm.license : c.source, credit: cm ? '“' + cm.title + '”, ' + cm.artist + ', ' + cm.license + (cm.licenseUrl ? ' (' + cm.licenseUrl + ')' : '') + ', 일부 발췌·한글 자막 추가' : '',
    sourceUrl: c.sourceUrl, license: cm ? cm.license : c.license, lines,
    original: segs.map(s => s.text).join(' '), korean: lines.map(l => l.text).join(' '), gist: String(a.gist || '').trim(), seconds: n2(end - start) };
});
console.log(clips.map(c => c.id + ' ' + c.name + ' ' + c.start + '~' + c.end + '초: ' + c.korean).join('\n'));
const facts = src.map(c => c.facts).filter((x, i, a) => x && a.indexOf(x) === i).join('\n');
return [{ json: { topic: src[0].topic, clips, facts } }];
