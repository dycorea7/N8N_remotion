// 번역한 자막을 줄 번호로 짝지어 클립 정보를 완성한다 (시각은 받아쓰기 결과에서만 가져온다)
const src = $('Pick Clips').all().map(i => i.json);
const cut = $('Clip Lines').first().json.clips;
const raw = ($json.content || []).filter(c => c && c.type === 'text').map(c => c.text).join('');
let r = null;
try { r = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) { /* 아래에서 알린다 */ }
if (!r) throw new Error('클립 자막 응답을 읽지 못했습니다: ' + raw.slice(0, 300));
let commons = [];
try { commons = $('Commons Check').all().map(i => i.json); } catch (e) { /* 드라이브 클립 */ }
const clips = src.map((c, k) => {
  const cm = c.commons ? commons[c.src] : null, x = cut[k], ko = r[c.id] || {};
  // 한국어 어순 때문에 두 줄을 한 줄로 옮기면 빈 줄이 온다 → 앞 자막을 그 시간까지 띄운다
  const lines = [];
  x.rows.forEach((l, i) => {
    const text = String(ko[String(i + 1)] || '').trim(), prev = lines[lines.length - 1];
    if (text) lines.push({ text, start: lines.length ? l.start : x.rows[0].start, end: l.end }); else if (prev) prev.end = l.end;
  });
  if (Object.keys(ko).some(n => !x.rows[Number(n) - 1]) || Object.keys(ko).length < x.rows.length || lines.length * 2 < x.rows.length || lines.some(l => !/[가-힣]/.test(l.text))) throw new Error(c.name + ' 클립(' + c.id + ')의 한글 자막이 줄 번호와 맞지 않습니다 — 다시 실행하세요: ' + JSON.stringify(ko).slice(0, 200));
  return { id: c.id, url: cm ? cm.url : 'https://drive.google.com/uc?export=download&id=' + c.fileId, start: x.start, end: x.end, name: c.name, role: c.role,
    source: cm ? (c.source || cm.artist) + ' · ' + cm.license : c.source, credit: cm ? '“' + cm.title + '”, ' + cm.artist + ', ' + cm.license + (cm.licenseUrl ? ' (' + cm.licenseUrl + ')' : '') + ', 일부 발췌·한글 자막 추가' : '',
    sourceUrl: c.sourceUrl, license: cm ? cm.license : c.license, lines: lines.map(l => ({ text: l.text.slice(0, 90), start: l.start, end: l.end })),
    original: x.original, korean: lines.map(l => l.text).join(' '), gist: x.gist, seconds: Math.round((x.end - x.start) * 100) / 100 };
});
console.log(clips.map(c => c.id + ' ' + c.name + ' ' + c.start + '~' + c.end + '초: ' + c.korean).join('\n'));
const facts = src.map(c => c.facts).filter((x, i, a) => x && a.indexOf(x) === i).join('\n');
return [{ json: { topic: src[0].topic, clips, facts } }];
