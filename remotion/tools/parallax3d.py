#!/usr/bin/env python3
"""그림 한 장 → 입체 카메라 영상 (AI 영상 모델 없이 코드로만).

  python3 parallax3d.py <그림> <출력.mp4> --sec 3.2 --model midas_small.onnx [--fps 30] [--seed 7] [--move push|left|right|rise]

1) MiDaS(무료, MIT)로 그림의 깊이를 잰다. 모델이 없거나 실패하면 '아래쪽·가운데가 가깝다'는 간단한 깊이로 대신한다.
2) 가까운 것은 많이, 먼 것은 적게 움직여 카메라가 장면 안으로 들어가는 것처럼 만든다.
3) 공기 중 먼지·빛 번짐을 얹는다. 먼지는 가까운 물체 뒤로 가려진다.
그림의 내용은 새로 그리지 않으므로 없던 사람·손이 생기는 일이 없다.
"""
import argparse, math, subprocess, sys
import cv2
import numpy as np

W, H = 1080, 1920
MW, MH = W // 2, H // 2          # 움직임 계산용 해상도


def load_cover(path):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    if im is None:
        raise SystemExit('그림을 읽을 수 없습니다: ' + path)
    h, w = im.shape[:2]
    s = max(W / w, H / h)
    im = cv2.resize(im, (max(W, round(w * s)), max(H, round(h * s))), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    y, x = (im.shape[0] - H) // 2, (im.shape[1] - W) // 2
    return im[y:y + H, x:x + W].copy()


def guided(I, p, r, eps):
    """그림의 윤곽에 맞춰 깊이의 경계를 다듬는다 (guided filter)"""
    k = (2 * r + 1, 2 * r + 1)
    b = lambda a: cv2.boxFilter(a, -1, k)
    mI, mp = b(I), b(p)
    a = (b(I * p) - mI * mp) / (b(I * I) - mI * mI + eps)
    return b(a) * I + b(mp - a * mI)


def depth_of(img, model):
    small = cv2.resize(img, (MW, MH), interpolation=cv2.INTER_AREA)
    src = 'midas'
    try:
        import onnxruntime as ort
        so = ort.SessionOptions(); so.log_severity_level = 3
        ses = ort.InferenceSession(model, so, providers=['CPUExecutionProvider'])
        x = cv2.cvtColor(cv2.resize(img, (256, 256), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
        x = (x - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
        d = np.squeeze(ses.run(None, {ses.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0]).astype(np.float32)
        if not np.isfinite(d).all() or float(d.max() - d.min()) < 1e-3:
            raise ValueError('깊이가 평평함')
    except Exception as e:
        print('깊이 모델 없이 진행: %s' % e, file=sys.stderr)
        src = 'simple'
        yy, xx = np.mgrid[0:256, 0:256].astype(np.float32) / 255
        d = 0.65 * yy + 0.35 * np.exp(-((xx - 0.5) ** 2) / 0.08)
    lo, hi = np.percentile(d, [2, 98])
    d = np.clip((d - lo) / max(hi - lo, 1e-6), 0, 1)
    d = cv2.resize(d, (MW, MH), interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    d = cv2.dilate(d, np.ones((9, 9), np.uint8))     # 앞 물체 가장자리가 배경에 끌려 늘어나지 않게 조금 넓힌다
    d = np.clip(guided(g, d, 10, 2e-3), 0, 1)
    # 창틀·문·건물처럼 긴 직선이 많으면 깊이 차가 선을 휘게 만든다 → 깊이를 더 부드럽게 해서 곧게 둔다
    ed = cv2.Canny(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), 60, 160)
    ls = cv2.HoughLinesP(ed, 1, np.pi / 360, 90, minLineLength=int(MH * 0.16), maxLineGap=8)
    lines = 0 if ls is None else len(ls)
    calm = lines >= 6
    return cv2.GaussianBlur(d, (0, 0), 34 if calm else 6).astype(np.float32), src, lines, calm


def ease(t):                                          # 처음부터 바로 움직이고 끝에서만 살짝 느려진다 (첫 0.5초에 멈춰 보이지 않게)
    return 1 - (1 - t) ** 1.45


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--sec', type=float, default=4.0)
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--model', default='')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--move', default='')
    a = ap.parse_args()

    img = load_cover(a.src)
    dep, src, lines, calm = depth_of(img, a.model)
    rng = np.random.default_rng(a.seed)
    move = a.move or ['left', 'right', 'push', 'rise'][a.seed % 4]
    side = {'left': -1.0, 'right': 1.0}.get(move, 0.0)
    rise = 1.0 if move == 'rise' else 0.0
    n = max(2, round(a.sec * a.fps))

    # 카메라: 앞쪽 물체 기준 최대 이동량(px, 절반 해상도)
    X = (13.0 if calm else 24.0) * side
    Y = (-14.0 if calm else -26.0) * rise
    Z_NEAR, Z_FAR = (0.13, 0.035) if side or rise else (0.20, 0.05)
    PIV = float(np.median(dep[int(MH * .3):int(MH * .75), int(MW * .25):int(MW * .75)]))   # 이 깊이의 물체는 옆으로 안 밀린다
    BASE = 1.075                                       # 가장자리가 비지 않게 미리 조금 확대
    gy, gx = np.mgrid[0:MH, 0:MW].astype(np.float32)
    cx, cy = MW / 2, MH * 0.47
    px, py = gx - cx, gy - cy

    # 빛 번짐: 밝은 곳만 뽑아 넓게 흐린다 (작게 계산)
    q = cv2.resize(img, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    lum = cv2.cvtColor(q, cv2.COLOR_BGR2GRAY)
    thr = max(150, int(np.percentile(lum, 90)))
    m = np.clip((lum.astype(np.float32) - thr) / max(1, 255 - thr), 0, 1)[..., None]
    glow = cv2.GaussianBlur((q * m).astype(np.uint8), (0, 0), 16)
    dark = float(lum.mean()) < 150                     # 밝은 그림엔 먼지를 옅게

    # 먼지: 깊이가 다른 점들
    P = 46
    pxy = rng.random((P, 2)); pz = rng.random(P) ** 0.7
    pv = np.stack([rng.normal(0, .012, P), -rng.uniform(.006, .03, P)], 1); pph = rng.random(P) * 6.28
    tint = q.reshape(-1, 3)[lum.reshape(-1) >= np.percentile(lum, 85)].mean(0)
    tint = np.clip(tint * 0.5 + 255 * 0.5, 0, 255)
    amp = 0.62 if dark else 0.34

    enc = subprocess.Popen(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(a.fps), '-i', '-',
                            '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-g', '15', '-movflags', '+faststart', a.out], stdin=subprocess.PIPE)
    ph = rng.random(4) * 6.28
    for f in range(n):
        t = f / (n - 1); s = f / a.fps; e = ease(t)
        # 손으로 든 듯한 아주 작은 흔들림
        hx = 1.5 * math.sin(s * 1.7 + ph[0]) + 0.8 * math.sin(s * 3.1 + ph[1])
        hy = 1.3 * math.sin(s * 1.4 + ph[2]) + 0.7 * math.sin(s * 2.7 + ph[3])
        tx, ty = X * (2 * e - 1), Y * (2 * e - 1)
        d, mx, my = dep, None, None
        for _ in range(4):                             # 화면 점 → 그림 점 (깊이에 따라 달라 몇 번 되풀이해 맞춘다)
            z = BASE + e * (Z_FAR + (Z_NEAR - Z_FAR) * d)
            k = d - PIV
            mx = cx + (px - tx * k - hx * (0.4 + d)) / z
            my = cy + (py - ty * k - hy * (0.4 + d)) / z
            d = cv2.remap(dep, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        fx = cv2.resize(mx, (W, H), interpolation=cv2.INTER_LINEAR) * 2 + 0.5
        fy = cv2.resize(my, (W, H), interpolation=cv2.INTER_LINEAR) * 2 + 0.5
        fr = cv2.remap(img, fx, fy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)

        # 빛 번짐 + 먼지 (1/4 크기에서 그려 키운다)
        g = cv2.remap(glow, cv2.resize(mx, (W // 4, H // 4)) / 2, cv2.resize(my, (W // 4, H // 4)) / 2, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        g = cv2.convertScaleAbs(g, alpha=0.20 + 0.10 * math.sin(s * 1.9 + ph[0]))
        lay = np.zeros((H // 2, W // 2, 3), np.uint8)
        for i in range(P):
            zz = pz[i]
            u = (pxy[i, 0] + pv[i, 0] * s + 0.01 * math.sin(s * 0.9 + pph[i]) - 0.5) % 1.0
            v = (pxy[i, 1] + pv[i, 1] * s) % 1.0
            zoom = 1 + e * (0.05 + 0.22 * zz)
            x = (u - .5) * MW * zoom + cx + tx * (zz - PIV); y = (v - .5) * MH * zoom + cy + ty * (zz - PIV)
            xi, yi = int(x), int(y)
            if not (0 <= xi < MW and 0 <= yi < MH) or d[yi, xi] > zz + 0.12:
                continue
            tw = (0.55 + 0.45 * math.sin(s * 2.1 + pph[i] * 3)) * min(1, v * 6, (1 - v) * 6)
            cv2.circle(lay, (int(x * 16), int(y * 16)), int((0.9 + 3.0 * zz ** 3) * 16), tuple(float(c) * amp * tw * (1 - 0.55 * zz ** 3) for c in tint), -1, cv2.LINE_AA, 4)
        lay = cv2.GaussianBlur(lay, (0, 0), 1.3)
        lay = cv2.add(lay, cv2.resize(g, (W // 2, H // 2)))
        fr = cv2.add(fr, cv2.resize(lay, (W, H), interpolation=cv2.INTER_LINEAR))
        enc.stdin.write(fr.tobytes())
    enc.stdin.close()
    if enc.wait() != 0:
        raise SystemExit('ffmpeg 인코딩 실패')
    print('parallax3d: %s, 깊이 %s, 직선 %d%s, %.1f초' % (move, src, lines, ' (곧게)' if calm else '', n / a.fps))


if __name__ == '__main__':
    main()
