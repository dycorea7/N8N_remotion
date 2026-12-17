// 첫 장면만 영상화 1/2: 첫 장면(훅)의 fal 그림을 Seedance 이미지→영상(5초)으로 보낼 요청을 만든다
// 첫 장면 그림이 없으면(화이트보드·플랫 스킨, 그림 실패) skip → 그림 없이 그대로 렌더
let reqs = [], res = [];
try { reqs = $('Prepare Image Jobs').all(); } catch (e) { /* 이미지 단계 없음 */ }
try { res = $('fal.ai Generate Image').all(); } catch (e) { /* 이미지가 하나도 없던 실행 */ }
let hit = null;
reqs.forEach(function (r, k) {
  if (hit || r.json.skip || Number(r.json.sceneIndex) !== 0) return;
  const o = res[k] && res[k].json;
  const url = o && o.images && o.images[0] && o.images[0].url;
  if (url) hit = { url: url, kind: r.json.kind || 'image', prompt: String((r.json.body && r.json.body.prompt) || '') };
});
if (!hit) { console.log('첫 장면 그림이 없어 영상화 건너뜀'); return [{ json: { skip: true } }]; }
// 장면 내용(화풍 앞말 다음 문장)만 짧게 + 움직임 지시. 구도·인물·화풍은 그대로 두고 은은하게만 움직인다
const scene = hit.prompt.split('. ').slice(1).join('. ').split(', upright')[0].slice(0, 300);
const prompt = 'Subtle cinematic motion for a vertical short video opening shot: slow gentle camera push-in, soft natural movement in light, air, water, leaves or background details. ' + scene + '. Keep the same composition, people, style and colours; calm and realistic movement, no sudden changes, no text.';
console.log('첫 장면 영상화 (' + hit.kind + '): ' + hit.url);
return [{ json: { kind: hit.kind, image: hit.url, body: { prompt: prompt, image_url: hit.url, resolution: '720p', duration: '5', enable_safety_checker: true } } }];
