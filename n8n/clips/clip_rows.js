// 쓴 클립의 시트 상태를 바꾼다: 업로드했으면 완료, 거절했으면 거절
let url = '';
try { const id = $('YouTube Upload').first().json.uploadId; if (id) url = 'https://youtube.com/watch?v=' + id; } catch (e) { /* 거절된 경우 */ }
return $('Pick Clips').all().map(i => ({ json: { row_number: i.json.rowNumber, '상태': url ? '완료' : '거절', '영상링크': url } }));
