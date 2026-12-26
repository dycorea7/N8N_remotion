// 드라이브 폴더에 이 영상을 받아쓴 저장본이 있는지 찾는다 (폴더 목록은 List Clip Files에서 이미 받았다)
const files = $('List Clip Files').all().map(i => i.json).filter(f => f && f.id && f.name);
const found = $input.all().map(i => { const f = files.find(x => x.name === i.json.transcriptName); return { transcriptName: i.json.transcriptName, fileId: f ? f.id : '' }; });
// 한 편에 쓰는 영상이 모두 저장돼 있을 때만 저장본을 쓴다
const saved = found.every(f => f.fileId);
console.log(saved ? '받아쓴 저장본 사용' : '새로 받아쓰기');
return found.map(f => ({ json: { ...f, saved } }));
