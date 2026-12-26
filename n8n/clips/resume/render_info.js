// 렌더와 승인 메시지에 쓰는 값 (본편의 Build Render Job과 같은 이름·모양)
const p = $('Parse Longform Script').first().json;
return [{ json: { jobId: p.jobId, repo: 'dycorea7/N8N_remotion', branch: 'interview-clips', sceneCount: p.sceneCount, clips: p.clips, imagesOk: p.imagesOk } }];
