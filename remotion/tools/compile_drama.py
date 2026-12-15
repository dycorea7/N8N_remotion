#!/usr/bin/env python3
"""AI 드라마 몰아보기(롱폼) 만들기.

완결된 시리즈의 9:16 회차 영상들을 받아 16:9 한 편으로 이어 붙인다.
- 화면: 흐리게 깔린 같은 영상 위에 세로 영상을 가운데 둔다
- 왼쪽 위에 회차 라벨(1화, 2화 …)
- 앞에 제목 카드, 끝에 완결 카드
- 썸네일(1280x720)과 챕터 시간표를 함께 만든다

사용: python3 compile_drama.py job.json out/ID.mp4 [--preview SECONDS]
job.json 예시:
{
  "job_id": "comp_청소부",
  "series": "청소부 할머니의 정체",
  "subtitle": "전 5화 몰아보기",
  "outro": "시청해 주셔서 감사합니다",
  "episodes": [{"label": "1화", "title": "…", "url": "https://…"}, …],
  "thumb": {"episode": 5, "time": 3.0, "lines": ["청소부 할머니의", "정체"], "badge": "전 5화 몰아보기"}
}
url 대신 path(로컬 파일)도 된다.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

W, H, FPS = 1920, 1080, 30
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.environ.get('FONT_DIR', os.path.join(HERE, 'fonts'))
FONT_BOLD = os.path.join(FONT_DIR, 'NotoSansKR-Bold.otf')
FONT_BLACK = os.path.join(FONT_DIR, 'NotoSansKR-Black.otf')
VENC = ['-c:v', 'libx264', '-preset', os.environ.get('X264_PRESET', 'veryfast'), '-crf', '20',
        '-pix_fmt', 'yuv420p', '-r', str(FPS), '-video_track_timescale', '15360']
AENC = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']


def run(cmd):
    print('+', ' '.join(cmd[:6]), '…', flush=True)
    subprocess.run(cmd, check=True)


def probe_duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                          '-of', 'default=nw=1:nk=1', path], capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def has_audio(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries',
                          'stream=index', '-of', 'csv=p=0', path], capture_output=True, text=True)
    return bool(out.stdout.strip())


def fetch(ep, dst):
    if ep.get('path'):
        shutil.copy(ep['path'], dst)
        return
    url = ep['url']
    # 구글 드라이브 공개 링크: 큰 파일은 확인 페이지가 나오므로 confirm=t를 붙인다
    if 'drive.google.com' in url and 'confirm=' not in url:
        url += ('&' if '?' in url else '?') + 'confirm=t'
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0',
                                                       'Accept': 'application/octet-stream'})
            with urllib.request.urlopen(req, timeout=300) as r, open(dst, 'wb') as f:
                shutil.copyfileobj(r, f)
            if os.path.getsize(dst) > 100_000:
                return
            print('받은 파일이 너무 작음, 다시 시도', flush=True)
        except Exception as e:  # noqa: BLE001
            print('다운로드 실패:', e, flush=True)
    raise SystemExit('회차 영상을 받지 못했습니다: ' + ep.get('label', '?'))


def textfile(tmp, name, text):
    p = os.path.join(tmp, name)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(text)
    return p


def esc(path):
    return path.replace('\\', '/').replace(':', '\\:').replace("'", "\\'")


def drawtext(tf, font, size, y, color='white', x='(w-text_w)/2', border=6, extra=''):
    return (f"drawtext=fontfile='{esc(font)}':textfile='{esc(tf)}':fontsize={size}:fontcolor={color}"
            f":x={x}:y={y}:borderw={border}:bordercolor=black@0.85{extra}")


BG = (f"scale=480:270:force_original_aspect_ratio=increase,crop=480:270,boxblur=12:2,"
      f"scale={W}:{H},eq=brightness=-0.28:saturation=0.85")


def still(src, t, dst):
    run(['ffmpeg', '-y', '-v', 'error', '-ss', str(t), '-i', src, '-frames:v', '1', dst])


def card(tmp, frame_png, lines, out, dur):
    """흐린 배경 위에 큰 글자 카드 (무음)."""
    big, small = lines
    t1 = textfile(tmp, os.path.basename(out) + '_1.txt', big)
    t2 = textfile(tmp, os.path.basename(out) + '_2.txt', small)
    fade = f",fade=t=in:st=0:d=0.6,fade=t=out:st={dur - 0.6}:d=0.6"
    vf = (f"[0:v]{BG},"
          + drawtext(t1, FONT_BLACK, 118, '(h-text_h)/2-70', border=8) + ','
          + drawtext(t2, FONT_BOLD, 58, '(h)/2+80', color='0xFFD54A', border=5)
          + fade + '[v]')
    run(['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-t', str(dur), '-i', frame_png,
         '-f', 'lavfi', '-t', str(dur), '-i', 'anullsrc=r=48000:cl=stereo',
         '-filter_complex', vf, '-map', '[v]', '-map', '1:a', *VENC, *AENC, '-shortest', out])


def episode(tmp, src, label, out, limit=None):
    tf = textfile(tmp, os.path.basename(out) + '_label.txt', label)
    vf = (f"[0:v]split[a][b];[a]{BG}[bg];[b]scale=-2:{H}[fg];[bg][fg]overlay=(W-w)/2:0,"
          + drawtext(tf, FONT_BLACK, 52, 48, x='56', border=0,
                     extra=":box=1:boxcolor=0xE53935@0.92:boxborderw=18")
          + '[v]')
    cmd = ['ffmpeg', '-y', '-v', 'error', '-i', src]
    if not has_audio(src):
        cmd += ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
    cmd += ['-filter_complex', vf, '-map', '[v]', '-map', '0:a' if has_audio(src) else '1:a']
    if limit:
        cmd += ['-t', str(limit)]
    else:
        cmd += ['-shortest']
    run(cmd + [*VENC, *AENC, out])


def thumbnail(tmp, frame_png, th, out):
    lines = th.get('lines') or []
    badge = th.get('badge') or ''
    parts = [f"[0:v]split[a][b];[a]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,"
             f"boxblur=14:2,eq=brightness=-0.3[bg];[b]scale=-2:720[fg];[bg][fg]overlay=60:0"]
    # 글자 칸 너비(세로 영상 오른쪽) ≈ 720px. 한글 한 글자 ≈ 글자 크기만큼 넓다 → 긴 줄은 줄여서 넣는다
    longest = max([len(l.replace(' ', '')) + 0.4 * l.count(' ') for l in lines[:3]] or [1])
    size = int(max(64, min(104, 720 / max(1, longest))))
    y = 150
    for i, line in enumerate(lines[:3]):
        tf = textfile(tmp, f'thumb_{i}.txt', line)
        color = 'white' if i % 2 == 0 else '0xFFD54A'
        parts.append(drawtext(tf, FONT_BLACK, size, y, color=color, x='w-text_w-60', border=9))
        y += int(size * 1.35)
    if badge:
        tf = textfile(tmp, 'thumb_badge.txt', badge)
        parts.append(drawtext(tf, FONT_BLACK, 56, 600, x='w-text_w-60', border=0,
                              extra=":box=1:boxcolor=0xE53935:boxborderw=16"))
    vf = ','.join(parts)
    run(['ffmpeg', '-y', '-v', 'error', '-i', frame_png, '-vf', vf, '-frames:v', '1', '-q:v', '2', out])


def fmt(t):
    t = int(round(t))
    return f"{t // 60}:{t % 60:02d}" if t < 3600 else f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}"


def main():
    job_path, out_path = sys.argv[1], sys.argv[2]
    preview = None
    if '--preview' in sys.argv:
        preview = float(sys.argv[sys.argv.index('--preview') + 1])
    with open(job_path, encoding='utf-8') as f:
        job = json.load(f)
    eps = job['episodes']
    tmp = tempfile.mkdtemp(prefix='comp_')
    os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)

    srcs = []
    for i, ep in enumerate(eps):
        p = os.path.join(tmp, f'src{i + 1}.mp4')
        fetch(ep, p)
        srcs.append(p)

    segs, chapters, t = [], [], 0.0
    intro_png = os.path.join(tmp, 'intro.png')
    still(srcs[0], 2.0, intro_png)
    intro = os.path.join(tmp, 'seg00.mp4')
    card(tmp, intro_png, [job['series'], job.get('subtitle', f'전 {len(eps)}화 몰아보기')], intro, 4)
    segs.append(intro)
    chapters.append((0.0, '오프닝'))
    t += probe_duration(intro)

    for i, (ep, src) in enumerate(zip(eps, srcs)):
        seg = os.path.join(tmp, f'seg{i + 1:02d}.mp4')
        episode(tmp, src, ep['label'], seg, preview)
        chapters.append((t, ep['label'] + (' ' + ep['title'] if ep.get('title') else '')))
        segs.append(seg)
        t += probe_duration(seg)

    outro_png = os.path.join(tmp, 'outro.png')
    still(srcs[-1], max(0.0, probe_duration(srcs[-1]) - 1.5), outro_png)
    outro = os.path.join(tmp, 'seg99.mp4')
    card(tmp, outro_png, [job['series'] + ' · 완결', job.get('outro', '시청해 주셔서 감사합니다')], outro, 4)
    segs.append(outro)
    chapters.append((t, '엔딩'))
    t += probe_duration(outro)

    lst = os.path.join(tmp, 'list.txt')
    with open(lst, 'w') as f:
        for s in segs:
            f.write(f"file '{s}'\n")
    run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy',
         '-movflags', '+faststart', out_path])

    th = job.get('thumb') or {}
    th_ep = max(1, min(len(srcs), int(th.get('episode', len(srcs)))))
    th_png = os.path.join(tmp, 'thumb_src.png')
    still(srcs[th_ep - 1], float(th.get('time', 3.0)), th_png)
    thumb_path = os.path.splitext(out_path)[0] + '.jpg'
    thumbnail(tmp, th_png, {'lines': th.get('lines') or [job['series']],
                            'badge': th.get('badge') or job.get('subtitle', '몰아보기')}, thumb_path)

    result = {
        'job_id': job.get('job_id'),
        'status': 'done',
        'format': 'compilation',
        'duration_sec': round(probe_duration(out_path), 1),
        'size_mb': round(os.path.getsize(out_path) / 1e6, 1),
        'chapters': [{'t': round(c[0], 1), 'ts': fmt(c[0]), 'title': c[1]} for c in chapters],
        'chaptersText': '\n'.join(f'{fmt(c[0])} {c[1]}' for c in chapters),
        'thumbnail': os.path.basename(thumb_path),
        'warnings': [],
    }
    with open(out_path + '.result.json', 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print(json.dumps(result, ensure_ascii=False, indent=1))
    shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
