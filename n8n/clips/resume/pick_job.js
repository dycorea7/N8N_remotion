// 이어서 렌더할 작업 파일을 고른다. JOB을 비워 두면 인터뷰 클립 롱폼 중 가장 최근 작업을 쓴다
const JOB = '';
const files = $input.all().map(i => i.json).filter(f => f && f.id && /^(iv_\d{8}_\d{6}_|lf_20261226_115354_)\w+\.json$/.test(f.name || ''));
const time = f => f.name.slice(3, 18);
const f = JOB ? files.find(x => x.name === JOB + '.json') : files.sort((a, b) => (time(a) < time(b) ? 1 : -1))[0];
if (!f) throw new Error('이어서 렌더할 작업 파일이 드라이브에 없습니다: ' + (JOB || 'iv_…'));
console.log('이어서 렌더: ' + f.name);
return [{ json: { id: f.id, name: f.name } }];
