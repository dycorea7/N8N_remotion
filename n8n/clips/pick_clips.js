// 시트에서 '대기' 클립을 고른다: 맨 위 '대기' 행의 주제가 이번 롱폼 주제이고, 주제가 같은 '대기' 클립을 모두 쓴다
const MAX_CLIPS = 8;
const t = v => String(v == null ? '' : v).trim();
const rows = $('Read Clip Sheet').all().map(i => i.json).filter(r => t(r['상태']) === '대기' && t(r['파일이름']));
if (!rows.length) throw new Error("InterviewClips 탭에 '대기' 상태인 클립이 없습니다. 상태·주제·파일이름·인물·출처를 적어 주세요.");
const topic = t(rows[0]['주제']);
if (!topic) throw new Error('첫 번째 대기 클립에 주제가 비어 있습니다 (' + t(rows[0]['파일이름']) + ')');
const files = $('List Clip Files').all().map(i => i.json).filter(f => f && f.id && f.name);
const base = n => t(n).normalize('NFC').toLowerCase().replace(/\.(mp4|mov|m4v|webm|mkv)$/, '');
const sec = v => { const s = t(v); if (!s) return null; const p = s.split(':').map(Number); return p.some(x => !Number.isFinite(x)) ? null : p.reduce((a, x) => a * 60 + x, 0); };   // 95 또는 1:35
const problems = [], out = [];
rows.filter(r => t(r['주제']) === topic).slice(0, MAX_CLIPS).forEach(r => {
  const fn = t(r['파일이름']), f = files.find(x => base(x.name) === base(fn));
  if (!f) { problems.push('드라이브 폴더에 없음: ' + fn); return; }
  if (!t(r['인물']) || !t(r['출처'])) { problems.push('인물 또는 출처가 비어 있음: ' + fn); return; }
  const start = sec(r['시작초']), end = sec(r['끝초']);
  if (start != null && end != null && end <= start) { problems.push('끝초가 시작초보다 빠름: ' + fn); return; }
  out.push({ json: { id: 'C' + (out.length + 1), rowNumber: r.row_number, topic, fileId: f.id, fileName: f.name, name: t(r['인물']), role: t(r['직함']), source: t(r['출처']), sourceUrl: t(r['출처링크']), license: t(r['라이선스']), memo: t(r['메모']), start, end } });
});
if (problems.length) throw new Error('클립을 준비하지 못했습니다:\n' + problems.join('\n'));
console.log('주제: ' + topic + ' | 클립 ' + out.length + '개: ' + out.map(o => o.json.name + ' (' + o.json.fileName + ')').join(', '));
return out;
