// 클립 원본은 두 가지: 드라이브 폴더의 파일(파일이름) 또는 위키미디어 공용 영상 링크(출처링크, 파일이름은 비움 → 라이선스 확인 뒤 자동으로 받는다)
// 시트에서 '대기' 클립을 고른다: 맨 위 '대기' 행의 주제가 이번 롱폼 주제이고, 주제가 같은 '대기' 클립을 모두 쓴다
const MAX_CLIPS = 8;
const t = v => String(v == null ? '' : v).trim();
const commonsTitle = u => { const m = t(u).match(/^https:\/\/commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/); if (!m) return ''; try { return decodeURIComponent(m[1]).replace(/_/g, ' '); } catch (e) { return ''; } };
const rows = $('Read Clip Sheet').all().map(i => i.json).filter(r => t(r['상태']) === '대기' && (t(r['파일이름']) || commonsTitle(r['출처링크'])));
if (!rows.length) throw new Error("InterviewClips 탭에 '대기' 상태인 클립이 없습니다. 상태·주제·인물과, 파일이름(드라이브) 또는 출처링크(위키미디어 공용)를 적어 주세요.");
const topic = t(rows[0]['주제']);
if (!topic) throw new Error('첫 번째 대기 클립에 주제가 비어 있습니다 (' + t(rows[0]['인물']) + ')');
const files = $('List Clip Files').all().map(i => i.json).filter(f => f && f.id && f.name);
const base = n => t(n).normalize('NFC').toLowerCase().replace(/\.(mp4|mov|m4v|webm|mkv)$/, '');
const sec = v => { const s = t(v); if (!s) return null; const p = s.split(':').map(Number); return p.some(x => !Number.isFinite(x)) ? null : p.reduce((a, x) => a * 60 + x, 0); };   // 95 또는 1:35
const problems = [], out = [], sources = [];
rows.filter(r => t(r['주제']) === topic).slice(0, MAX_CLIPS).forEach(r => {
  const commons = t(r['파일이름']) ? '' : commonsTitle(r['출처링크']);
  const fn = t(r['파일이름']) || commons, f = commons ? { id: '', name: commons } : files.find(x => base(x.name) === base(fn));
  if (!f) { problems.push('드라이브 폴더에 없음: ' + fn); return; }
  if (!t(r['인물']) || (!commons && !t(r['출처']))) { problems.push('인물 또는 출처가 비어 있음: ' + fn); return; }
  const start = sec(r['시작초']), end = sec(r['끝초']);
  if (start != null && end != null && end <= start) { problems.push('끝초가 시작초보다 빠름: ' + fn); return; }
  // 같은 위키미디어 영상에서 여러 구간을 쓰면 한 번만 받아 받아쓴다 (src = 받아쓰기 결과 번호)
  let src = out.length;
  if (commons) { src = sources.indexOf(commons); if (src < 0) src = sources.push(commons) - 1; }
  out.push({ json: { commons, src, facts: t(r['자료']), id: 'C' + (out.length + 1), rowNumber: r.row_number, topic, fileId: f.id, fileName: f.name, name: t(r['인물']), role: t(r['직함']), source: t(r['출처']), sourceUrl: t(r['출처링크']), license: t(r['라이선스']), memo: t(r['메모']), start, end } });
});
if (out.some(o => o.json.commons) && out.some(o => !o.json.commons)) problems.push('한 편에는 드라이브 클립과 위키미디어 클립을 섞을 수 없습니다. 한쪽으로 맞춰 주세요');
if (problems.length) throw new Error('클립을 준비하지 못했습니다:\n' + problems.join('\n'));
console.log('주제: ' + topic + ' | 클립 ' + out.length + '개: ' + out.map(o => o.json.name + ' (' + o.json.fileName + ')').join(', '));
return out;
