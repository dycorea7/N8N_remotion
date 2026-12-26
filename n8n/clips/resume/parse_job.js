// 저장된 작업 파일에서 승인·업로드에 필요한 정보를 꺼낸다 (대본·목소리·그림은 다시 만들지 않는다)
const job = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
// meta가 생기기 전에 만든 첫 편
const FIRST = { lf_20261226_115354_44jof: {
  topic: 'AI는 왜 우주로 가려 할까: 머스크의 우주 데이터센터, 정말 될까', clipRows: [3, 4, 5], imagesOk: 5, warnings: [],
  description: 'AI가 쓰는 전기가 빠르게 늘면서, 데이터센터를 아예 우주로 보내자는 이야기가 나오고 있어요. 일론 머스크는 2~3년 안에 우주가 AI를 두기에 가장 싼 곳이 될 거라고 말했어요. 정말 그럴까요?\n\n머스크가 다보스에서 직접 한 말을 원래 목소리로 듣고, 샘 올트먼과 젠슨 황, 공학자들의 의견까지 나란히 놓고 따져 봤어요. 우리 집 전기와는 어떤 관계가 있는지도 쉽게 풀었어요.\n\n이 영상은 기술 이야기이며 투자 권유가 아니에요. 비용과 시기는 발표 시점의 추정치라 달라질 수 있어요.',
  hashtags: ['#우주데이터센터', '#일론머스크', '#AI전력'], tagStr: '우주 데이터센터,일론 머스크,AI 전력,스페이스X,스타마인드,샘 올트먼,젠슨 황,데이터센터 전기,우주 태양광,AI 전기 사용량' } };
const m = job.meta || FIRST[job.job_id];
if (!m) throw new Error('작업 파일에 업로드 정보(meta)가 없습니다: ' + job.job_id);
const clipsUsed = job.scenes.flatMap(s => [...(s.clipBefore || []), ...(s.clipAfter || [])]);
return [{ json: { ...m, warnings: m.warnings || [], title: job.title, chapters: job.chapters, category: job.category, clipsUsed, jobId: job.job_id,
  sceneCount: job.scenes.length, clips: (JSON.stringify(job.scenes).match(/"(video|bgVideo)":"(nasa:|https?:)/g) || []).length } }];
