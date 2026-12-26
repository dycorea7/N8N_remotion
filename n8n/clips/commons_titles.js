// 위키미디어 공용: 영상마다 한 번씩만 조회한다
const seen = [];
$input.all().forEach(i => { if (i.json.commons && seen.indexOf(i.json.commons) < 0) seen.push(i.json.commons); });
return seen.map(title => ({ json: { title } }));
