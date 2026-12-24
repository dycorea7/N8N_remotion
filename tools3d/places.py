# 장소 20곳. 카메라는 (0,-4.2,1.35)에서 +Y를 본다. 사람 자리(원점 둘레 1.2m)와 카메라 앞은 비워 둔다.
from lib import *
W = '#e9e4da'
def room_shell(time, wall=W, floor=None, w=7.2, back=4.2, h=2.75, win=None, ceil='#f1eee8', base='#d8d2c6', front=-6.2, city_z=-34, out='city', frame='#3a3d42', sun_az=None):
    """방: 뒷벽 y=back. win = [(x0,x1,z0,z1,nx,nz)] 뒷벽 창문들"""
    wm = mat(wall, .85, var=.04, bumps=.08, nscale=3); fl = floor or wood(plank=.13); x = w/2
    plane(0, (back+front)/2, 0, w, back-front, fl); plane(0, (back+front)/2, h, w, back-front, mat(ceil, .9, var=.03, bumps=0), rot=(math.pi, 0, 0))
    box(-x-.05, (back+front)/2, 0, .1, back-front, h, wm, 0); box(x+.05, (back+front)/2, 0, .1, back-front, h, wm, 0); box(0, front, 0, w, .1, h, wm, 0)
    xs = -x; 
    for (a, b, c, d, nx, nz) in sorted(win or []):
        if a > xs: box((xs+a)/2, back+.09, 0, a-xs, .18, h, wm, 0)
        if c > 0: box((a+b)/2, back+.09, 0, b-a, .18, c, wm, 0)
        if d < h: box((a+b)/2, back+.09, d, b-a, .18, h-d, wm, 0)
        fr = mat(frame, .4, .3, .03, 0); t = .045
        for i in range(nx+1): box(a+(b-a)*i/nx, back+.08, c, t, .07, d-c, fr, .004)
        for j in range(nz+1): box((a+b)/2, back+.08, c+(d-c)*j/nz-t/2, b-a, .07, t, fr, .004)
        if c > .2: box((a+b)/2, back-.03, c-.05, b-a+.2, .2, .04, mat('#f3f0ea', .4), .008)
        g = plane((a+b)/2, back+.1, (c+d)/2, b-a, d-c, mat('#ffffff', 0, 0, 0, 0, trans=1, alpha=.12), rot=(math.pi/2, 0, 0)); g.visible_shadow = False; g.visible_diffuse = False
        if time != 'night': area((a+b)/2, back+.35, (c+d)/2, b-a, d-c, {'day': 90, 'evening': 24}[time]*(b-a)*(d-c)/4, {'day': '#e8f2ff', 'evening': '#ffb48c'}[time], rot=(-math.pi/2, 0, 0))
        xs = b
    if xs < x: box((xs+x)/2, back+.09, 0, x-xs, .18, h, wm, 0)
    bm = mat(base, .5, var=.02, bumps=0); box(-x+.01, (back+front)/2, 0, .025, back-front, .09, bm, .004); box(x-.01, (back+front)/2, 0, .025, back-front, .09, bm, .004)
    d = sky(time, {'day': 3.2, 'evening': 1.1, 'night': 1}[time], 1.8, az=sun_az if sun_az is not None else {'day': 150, 'evening': 163, 'night': 160}[time])
    if out == 'city': city(time, 55, 40, 110, city_z)
    elif out == 'garden':
        plane(0, 40, -.3, 120, 80, ground(['#3f5a26', '#5d7a35', '#7a8f45'], 1.5)); ts = [tree(5.5, '#5a8a3a', 1), tree(6.5, '#466f30', 2)]; inst(ts[0], [(-3.4, 11, -.3, 1, 1), (4.2, 13, -.3, 2, 1.1), (.8, 19, -.3, 3, 1.2)]); inst(ts[1], [(-7, 17, -.3, 0, 1), (7.5, 20, -.3, 2, 1), (-1.5, 26, -.3, 4, 1.2), (3.5, 28, -.3, 5, 1.2)])
def curtain(x0, x1, y, z0, z1, m, folds=9):
    n = folds*10; V, F = [], []
    for i in range(n+1):
        u = i/n; x = x0+(x1-x0)*u; yy = y+math.sin(u*folds*math.tau)*.045+math.sin(u*folds*3.1)*.012
        for j in range(9): V.append((x+math.sin(j*.6+i)*.002, yy*(1)+math.sin(u*folds*math.tau)*.012*(8-j)/8, z0+(z1-z0)*j/8))
    for i in range(n):
        for j in range(8): a = i*9+j; F.append((a, a+9, a+10, a+1))
    me = bpy.data.meshes.new('cu'); me.from_pydata(V, [], F); me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]; link(bpy.data.objects.new('cu', me))
def lamp_floor(x, y, on, h=1.55):
    cyl(x, y, 0, .15, .025, mat('#2c2a29', .35, .8)); cyl(x, y, .02, .012, h, mat('#2c2a29', .35, .8)); cyl(x, y, h, .2, .28, glow('#ffd9a0', 7) if on else mat('#efe6d6', .9), r2=.14, bev=0)
    if on: point(x, y, h+.12, 60, '#ffc07a', .12)
def plant(x, y, s=1.0, n=26, col='#3f6b35', z=0):
    cyl(x, y, z, .15*s, .3*s, mat('#e8e2d8', .5), r2=.19*s); m = mat(col, .42, var=.3, bumps=.05, nscale=5)
    for i in range(n):
        a = R.random()*math.tau; L = s*R.uniform(.45, .95); t = R.uniform(.25, 1.0); V, F = [], []
        for k in range(8):
            u = k/7; r = L*u*t; zz = z+.3*s+L*(u*(1.25-t*.5)-u*u*t*.75); w = .055*s*math.sin(min(1, u*1.05+.05)*math.pi)**.7; cx, cy = x+math.cos(a)*r, y+math.sin(a)*r; V += [(cx-math.sin(a)*w, cy+math.cos(a)*w, zz+w*.35), (cx, cy, zz), (cx+math.sin(a)*w, cy-math.cos(a)*w, zz+w*.35)]
        for k in range(7): b = k*3; F += [(b, b+1, b+4, b+3), (b+1, b+2, b+5, b+4)]
        me = bpy.data.meshes.new('lf'); me.from_pydata(V, [], F); me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]; link(bpy.data.objects.new('lf', me))
def frame(x, y, z, w, h, art, side=0):
    rot = (0, 0, 0) if side == 0 else (0, 0, math.pi/2); box(x, y, z, w, .03, h, mat('#2b2420', .4), .004, rot); 
    d = (0, -.017) if side == 0 else (-.017*side, 0); plane(x+d[0], y+d[1], z+h/2, w-.05, h-.05, mat('#f5f2ea', .8, bumps=0), rot=(math.pi/2, 0, rot[2])); d = (d[0]*1.1, d[1]*1.1); plane(x+d[0], y+d[1], z+h/2, w*.62, h*.62, ground(art, 3.5, .7, 0), rot=(math.pi/2, 0, rot[2]))
def sofa(x, y, rot, col, w=2.1):
    c, s = math.cos(rot), math.sin(rot); m = mat(col, .92, var=.1, bumps=.35, nscale=30, sheen=.4); P = lambda a, b: (x+a*c-b*s, y+a*s+b*c); q = lambda f, a, b, z, sx, sy, sz, **k: f(*P(a, b), z, sx, sy, sz, m, rot=(k.get('t', 0), 0, rot), **({'puff': k['p']} if 'p' in k else {}))
    q(cush, 0, 0, .1, w, .9, .28); q(cush, 0, .38, .3, w, .24, .52); q(cush, -w/2+.1, -.02, .12, .22, .92, .5); q(cush, w/2-.1, -.02, .12, .22, .92, .5)
    for i in (-1, 1): q(cush, i*(w-.42)/4, -.08, .34, (w-.44)/2, .72, .17, p=.5); q(cush, i*(w-.42)/4, .24, .46, (w-.46)/2, .2, .46, p=.6)
    for i in (-1, 1): [cyl(*P(i*(w/2-.12), b), 0, .02, .11, mat('#3a2c22', .4)) for b in (-.36, .36)]
def chair_office(x, y, rot, col='#2f3338'):
    m = mat(col, .8, bumps=.3, nscale=40); k = mat('#1c1d20', .4, .4); c, s = math.cos(rot), math.sin(rot); cush(x, y, .43, .5, .5, .09, m, (0, 0, rot)); cush(x-.23*-s, y-.23*c*-1, .58, .46, .08, .55, m, (-.1, 0, rot)); cyl(x, y, .12, .03, .32, k)
    for i in range(5): a = i*math.tau/5; box(x+math.cos(a)*.15, y+math.sin(a)*.15, .07, .3, .04, .035, k, .01, (0, 0, a)); sph(x+math.cos(a)*.29, y+math.sin(a)*.29, .035, .035, k, sub=2)
def monitor(x, y, z, rot=0, on=True, w=.56):
    c, s = math.cos(rot), math.sin(rot); k = mat('#17181b', .35, .2, 0, 0); box(x, y, z+.16, w, .03, .34, k, .008, (0, 0, rot)); cyl(x, y+.05, z, .1, .012, k); box(x, y+.04, z, .04, .03, .2, k)
    if on:
        for i in range(5): plane(x+s*.0165+c*(-.18+i*.09)*w/.56, y-c*.0165+s*(-.18+i*.09), z+.24+.02*(i*7 % 5), .06, .05+.035*(i*3 % 5), glow(['#5aa0ff', '#7fe0c0', '#ffb35a', '#5aa0ff', '#c8d8ff'][i], 2.2), rot=(math.pi/2, 0, rot))
        plane(x+s*.0158, y-c*.0158, z+.33, w-.03, .31, glow('#23406e', 1.6), rot=(math.pi/2, 0, rot))
def desk(x, y, rot=0, w=1.4, top='#b98a5a', mon=True, on=True):
    box(x, y, .71, w, .7, .03, wood('#8a5f3a', top, .4, along='x'), .006, (0, 0, rot)); k = mat('#2a2c30', .4, .6); c, s = math.cos(rot), math.sin(rot)
    for i in (-1, 1):
        for j in (-1, 1): a, b = i*(w/2-.06), j*.29; box(x+a*c-b*s, y+a*s+b*c, 0, .04, .04, .71, k, .004, (0, 0, rot))
    if mon: monitor(x+.1*-s, y+.12*c, .74, rot, on); box(x+.16*s, y-.16*c, .74, .4, .13, .015, mat('#2b2d31', .5), .004, (0, 0, rot)); cyl(x+.5*c, y+.5*s, .74, .038, .09, mat(R.choice(['#c4553f', '#e8e2d8', '#3f6f8a']), .3))
def books(x, y, z, w, h, side=0, dens=.95):
    q = x-w/2
    while q < x+w/2-.02:
        t = R.uniform(.018, .05)
        if R.random() < dens: box(q+t/2, y, z, t-.002, .16, h*R.uniform(.68, .95), mat(R.choice(['#7a2f28', '#2f4a63', '#c9b48a', '#3f5a43', '#8a6a3f', '#d9d2c4', '#4a3b52', '#a8552f', '#22303a']), .7, bumps=.05), .003, (0, R.uniform(-.05, .05) if R.random() < .1 else 0, 0), 1)
        q += t
def shelf(x, y, w, h, rows, fill='book', wd=None, depth=.3):
    m = wd or wood('#4a2f1e', '#7a5232', .5, along='x'); [box(x+i*w/2, y, 0, .03, depth, h, m, .003) for i in (-1, 1)]; box(x, y+depth/2-.01, 0, w, .015, h, m, .002)
    for i in range(rows+1): box(x, y, i*(h-.03)/rows, w, depth, .03, m, .003)
    for i in range(rows):
        z = i*(h-.03)/rows+.032; rh = (h-.03)/rows-.05
        if fill == 'book': books(x, y-.03, z, w-.06, min(rh, .3))
        else:
            q = x-w/2+.04
            while q < x+w/2-.09:
                t = R.uniform(.07, .16); c = R.choice(['#c8412f', '#2f6fb0', '#e8b23a', '#3f8a5a', '#e9e4da', '#7a4a9a', '#e87a3a', '#2a3a5a']); hh = rh*R.uniform(.55, .95)
                if R.random() < .5: [cyl(q+t/2, y-.1+j*.11, z, t*.42, hh, mat(c, .25, .1, .03, 0), n=20, bev=.006) for j in range(2)]
                else: box(q+t/2, y-.02, z, t*.92, .2, hh, mat(c, .4, 0, .05, 0), .004)
                box(q+t/2, y-.125, z+hh*.3, t*.6, .004, hh*.32, mat('#f7f3ea', .5, 0, 0, 0), 0); q += t+.01
def bulb(x, y, z, e=28, shade='#1f2023', top=2.75):
    cyl(x, y, z+.1, .004, top-z-.1, mat('#111111', .5)); cyl(x, y, z, .17, .16, mat(shade, .35, .3, 0, 0), r2=.05, bev=0); sph(x, y, z+.02, .045, glow('#ffd59a', 26), sub=3); point(x, y, z-.05, e, '#ffbe7a', .05)
LAMP = {'day': 0, 'evening': 1, 'night': 1}

def office(t):
    room_shell(t, '#e2ded6', ground(['#5d6670', '#6a737d', '#525a63'], 30, .95, .6, .004), w=8.4, back=5.2, h=2.9, win=[(-3.9, 1.5, .35, 2.7, 4, 1)], city_z=-60); box(2.85, 5.17, 0, 2.6, .05, 2.9, wood('#7a5232', '#b98a58', .45, along='z'), .004); shelf(2.9, 4.85, 1.7, 2.0, 5); frame(2.9, 5.13, 2.15, .9, .5, ['#3a5a7a', '#e8ddc8', '#d9a05a'])
    for i, (x, y, r) in enumerate([(-2.6, 3.3, 0), (-.7, 3.5, 0), (2.5, 3.4, 0), (-3.2, 1.6, math.pi/2), (3.3, 1.5, -math.pi/2)]): desk(x, y, r, on=True); chair_office(x+(.1 if i < 3 else (.75 if x < 0 else -.75)), y-(.75 if i < 3 else 0), r+math.pi if i < 3 else r+math.pi, ['#2f3338', '#3c4a5c'][i % 2])
    plant(1.35, 4.4, 1.5); plant(-3.7, 4.6, 1.3)
    for x in (-2.4, 0, 2.4):
        for y in (-1.5, 1.2, 3.8): box(x, y, 2.86, 1.2, .3, .03, glow('#fff4e2', 5.5 if t != 'day' else 4), .005); area(x, y, 2.84, 1.2, .3, 26 if t == 'night' else 34, '#fff1dc')
def room(t):
    room_shell(t, '#d9cfc0', wood('#7a5230', '#b07a48', .35, .14), w=6.6, back=3.6, h=2.7, win=[(-.6, 1.9, .55, 2.35, 2, 1)], city_z=-28)
    cm = mat('#c9b7a0', .95, bumps=.4, nscale=40, sheen=.3); curtain(-1.15, -.55, 3.42, .03, 2.5, cm); curtain(1.85, 2.45, 3.42, .03, 2.5, cm); cyl(.65, 3.42, 2.5-.0, .012, .01, cm); tube([(-1.2, 3.42, 2.52), (2.5, 3.42, 2.52)], .012, mat('#2a2522', .4, .7))
    sofa(-1.75, 2.35, .12, '#5c6f7c'); cush(-2.35, 2.2, .52, .42, .16, .4, mat('#d08a45', .95, bumps=.4, nscale=40), (-.3, 0, .3), .8); lamp_floor(2.55, 2.7, LAMP[t]); plant(1.75, 2.95, 1.05)
    box(.3, 1.9, .0, 2.9, 2.0, .012, mat('#b9a88f', 1, bumps=.8, nscale=60), .004); box(-1.35, 1.25, .34, 1.0, .55, .035, wood('#5a3a22', '#8a5f3a', .35, along='x'), .01); [cyl(-1.35+i*.42, 1.25+j*.2, 0, .018, .34, mat('#2a2522', .4, .7)) for i in (-1, 1) for j in (-1, 1)]; cyl(-1.2, 1.25, .375, .04, .09, mat('#efe9dd', .3)); box(-1.6, 1.28, .375, .2, .28, .03, mat('#7a2f28', .6), .003)
    frame(-2.35, 3.57, 1.45, .6, .8, ['#d9a05a', '#7a8f8a', '#e8ddc8', '#a8553f']); frame(-1.6, 3.57, 1.65, .42, .55, ['#2f4a63', '#c9d2d4', '#8fa6b0'])
    shelf(2.95, 1.2, .5, 1.7, 5)
    if t != 'day': point(-2.6, -2.2, 2.2, 26, '#ffc48a', .3)
    else: area(0, -3, 2.6, 3, 2, 40, '#fff4e6')
    if t == 'night': point(2.6, -1.5, 2.3, 18, '#ffc48a', .3)
def bedroom(t):
    room_shell(t, '#c9cbd2', wood('#6a4a30', '#9a6f46', .4, .14), w=6.2, back=3.8, h=2.65, win=[(.7, 2.4, .8, 2.3, 2, 1)], city_z=-26); cm = mat('#8b93a8', .95, bumps=.4, nscale=40); curtain(.25, .72, 3.62, .03, 2.45, cm); curtain(2.38, 2.8, 3.62, .03, 2.45, cm)
    b = wood('#4a3020', '#7a5232', .4, along='x'); box(-1.45, 3.62, .1, 2.0, .09, 1.05, mat('#6f6a66', .95, bumps=.4, nscale=30), .04); box(-1.45, 2.5, .12, 1.95, 2.2, .2, b, .02); cush(-1.45, 2.48, .3, 1.9, 2.15, .26, mat('#f1ede6', .95, bumps=.25, nscale=8)); cush(-1.45, 2.1, .44, 2.06, 1.55, .2, mat('#7f8fae', .95, bumps=.5, nscale=6, sheen=.3), puff=.25); [cush(-1.45+i*.46, 3.28, .5, .8, .42, .2, mat('#faf7f2', .95, bumps=.3, nscale=9), (.35, 0, 0), .9) for i in (-1, 1)]
    for x in (-2.75, -.15): box(x, 3.4, 0, .45, .4, .5, b, .01); cyl(x, 3.4, .5, .06, .22, mat('#d8cfc0', .4), r2=.03); cyl(x, 3.4, .72, .15, .19, glow('#ffd3a0', 8) if LAMP[t] else mat('#efe6d6', .9), r2=.1, bev=0); LAMP[t] and point(x, 3.4, .82, 26, '#ffb870', .1)
    box(-.6, 1.4, 0, 3.2, 1.9, .015, mat('#a7a29a', 1, bumps=.9, nscale=70), .004); frame(-1.45, 3.77, 1.5, 1.0, .6, ['#3a4a63', '#8fa0b4', '#e8dcc8', '#d9a05a']); plant(2.6, 2.6, 1.0)
    if t == 'day': area(0, -3, 2.55, 3, 2, 36, '#fff4e6')
    else: point(1.8, -2.4, 2.1, 20 if t == 'evening' else 13, '#ffc48a', .3)
def kitchen(t):
    room_shell(t, '#e6e2d9', tiles('#c9c2b6', '#a59d90', .6, .6, .3), w=6.4, back=3.4, h=2.75, win=[(-.75, .85, 1.15, 2.15, 2, 1)], out='garden'); cb = mat('#6f8579', .45, var=.03, bumps=0); ct = ground(['#e9e6e0', '#d3cec6', '#f3f1ec', '#b9b4ac'], 2.4, .2, .0); tl = tiles('#f4f2ec', '#cfcac0', .15, .075, .15, .04, .003, .5)
    p = box(0, 3.395, .92, 6.3, .01, .23, mat('#f4f2ec', .2), 0)
    for i in range(10):
        x = -2.88+i*.64; box(x, 3.08, .1, .625, .6, .77, cb, .006); box(x+(.24 if i % 2 else -.24), 2.765, .55, .012, .025, .16, mat('#c9a15a', .3, 1, 0, 0), .003)
        if abs(x-.05) > 1.15: box(x, 3.22, 1.5, .625, .34, .85, cb, .006); box(x+(.24 if i % 2 else -.24), 3.04, 1.54, .012, .02, .14, mat('#c9a15a', .3, 1, 0, 0), .003)
    box(0, 3.06, .87, 6.35, .66, .04, ct, .006); box(0, 3.1, 0, 6.3, .5, .1, mat('#2a2c2e', .6)); box(1.55, 3.05, .912, .6, .52, .01, mat('#101113', .1), .004); cyl(1.45, 3.08, .925, .11, .13, mat('#b9bec4', .25, 1, 0, 0)); cyl(1.45, 3.08, 1.05, .115, .015, mat('#c9ced4', .2, 1, 0, 0)); cyl(-1.35, 3.0, .91, .05, .24, mat('#c4553f', .3)); cyl(-1.5, 3.08, .91, .045, .18, mat('#e8b23a', .3)); box(-.9, 3.05, .91, .42, .28, .025, wood('#8a5f3a', '#c49a66', .5, along='x'), .008); [sph(-1.0+i*.09, 3.05+(i % 2)*.05, .965, .042, mat(c, .35), sub=3) for i, c in enumerate(['#c8382b', '#d9a02f', '#6f9a3a'])]; tube([(.05, 3.3, .91), (.05, 3.3, 1.2), (.05, 3.12, 1.27), (.05, 3.02, 1.17)], .014, mat('#c9ced4', .15, 1, 0, 0)); plant(.55, 3.18, .33, 18, '#4f8a3a', .91); box(-3.0+.05, 2.2, 0, .7, .7, 1.85, mat('#c3c7cb', .3, .9, .02, 0), .02)
    for x in (-1.2, 0, 1.2): bulb(x, 1.6, 1.95, 26 if t != 'day' else 10, '#e8e2d6')
    for x in (-2, 0, 2): area(x, .2, 2.72, .5, .5, 34 if t != 'day' else 26, '#ffe9cc')
    area(0, -3.4, 2.6, 3, 1.6, 40 if t == 'day' else 22, '#fff0dc')
def cafe(t):
    room_shell(t, '#8a6a52', wood('#5a3d28', '#8a6242', .4, .16), w=8, back=4.6, h=3.2, win=[(-3.6, 1.4, .5, 2.75, 4, 1)], city_z=-5, ceil='#4a4038', frame='#1f1d1c'); box(2.75, 4.53, 0, 2.5, .06, 3.2, brick(), 0); box(3.95, 1, 0, .06, 7, 3.2, brick(), 0)
    top = wood('#6a4428', '#a8713f', .3, along='x')
    for x, y in ((-2.5, 3.0), (-.35, 3.4), (-2.9, 1.0), (1.5, 3.1)):
        cyl(x, y, .72, .36, .035, top, n=48); cyl(x, y, .02, .025, .7, mat('#1b1b1c', .4, .8)); cyl(x, y, 0, .2, .02, mat('#1b1b1c', .4, .8)); cyl(x+.1, y-.05, .755, .038, .075, mat('#f4efe6', .25)); cyl(x+.1, y-.05, .753, .07, .008, mat('#f4efe6', .25))
        for a in (.4, 3.6): 
            cx, cy = x+math.cos(a)*.68, y+math.sin(a)*.5; cyl(cx, cy, .44, .2, .035, top); [tube([(cx+math.cos(q)*.13, cy+math.sin(q)*.13, .44), (cx+math.cos(q)*.19, cy+math.sin(q)*.19, 0)], .012, mat('#1b1b1c', .4, .8), 3) for q in (.8, 2.4, 3.9, 5.5)]; tube([(cx-.16, cy+.13, .46), (cx-.17, cy+.2, .85), (cx+.17, cy+.2, .85), (cx+.16, cy+.13, .46)], .012, mat('#1b1b1c', .4, .8), 3)
    box(3.0, 2.9, 0, 1.7, .6, 1.05, wood('#4a2f1e', '#74502f', .5, along='z'), .01); box(3.0, 2.88, 1.05, 1.8, .72, .05, top, .01); [box(2.75, 4.35, z, 2.0, .26, .035, top, .005) for z in (1.35, 1.8, 2.25)]
    for z in (1.39, 1.84, 2.29):
        for i in range(13): cyl(1.85+i*.15, 4.35, z, R.uniform(.035, .055), R.uniform(.12, .28), mat(R.choice(['#7a4a2a', '#e8e2d6', '#2f4a43', '#b98a4a', '#1f1d1c']), .2, .1, .03, 0), n=20)
    for x, y in ((-2.5, 2.8), (-.35, 3.2), (1.5, 2.9), (3.0, 2.7), (-2.9, .9)): bulb(x, y, 2.05, 34 if t != 'day' else 14, top=3.2)
    plant(-3.55, 4.0, 1.3); area(0, -3, 3.0, 4, 2, 40 if t == 'day' else 24, '#ffdcb4')
def library(t):
    room_shell(t, '#cbbfae', wood('#5a3820', '#8f6036', .3, .13), w=7.4, back=4.8, h=3.3, win=[(-.75, .75, .7, 2.9, 2, 3)], out='garden')
    for x in (-3.05, -1.75, 1.75, 3.05): shelf(x, 4.5, 1.25, 2.75, 7)
    for s in (-1, 1):
        o = [];
        for y in (1.0, 2.4):
            n0 = len(bpy.data.objects); names = set(bpy.data.objects.keys()); shelf(0, 0, 1.3, 2.75, 7); new = [q for q in bpy.data.objects if q.name not in names]
            M = Matrix.Translation((s*3.5, y, 0)) @ Matrix.Rotation(-s*math.pi/2, 4, 'Z'); bpy.context.view_layer.update()
            for q in new: q.matrix_world = M @ q.matrix_world
    box(-1.5, 2.7, .72, 1.3, .7, .04, wood('#4a2f1e', '#7a5232', .35, along='x'), .01); [box(-1.5+i*.58, 2.7+j*.28, 0, .06, .06, .72, wood('#4a2f1e', '#7a5232', .4, along='z'), .005) for i in (-1, 1) for j in (-1, 1)]; cyl(-1.25, 2.75, .76, .07, .02, mat('#b98a3f', .3, 1)); cyl(-1.25, 2.75, .78, .01, .3, mat('#b98a3f', .3, 1)); cyl(-1.25, 2.75, 1.06, .13, .1, mat('#2f6a4a', .2), r2=.07, bev=0); point(-1.25, 2.75, 1.03, 12, '#ffcf90', .05); books(-1.75, 2.7, .76, .3, .24)
    for x, y in ((-1.2, 1.4), (1.2, 1.4), (0, 3.4)): bulb(x, y, 2.45, 46 if t != 'day' else 26, '#c9a15a', 3.3)
    area(0, -3, 3.1, 4, 2, 60 if t == 'day' else 34, '#ffe6c6')
def gym(t):
    room_shell(t, '#b9bcc0', ground(['#26282b', '#33363a', '#1e2023', '#4a4d52'], 9, .75, .3, .004), w=9, back=5, h=3.4, win=[(-4.2, -.2, 1.0, 2.9, 4, 1)], city_z=-20, ceil='#3a3d42'); box(2.3, 4.93, .4, 4.0, .02, 2.2, mat('#dfe6ea', .03, 1, 0, 0), 0); k = mat('#1d1f22', .4, .7); st = mat('#b9bec4', .25, 1, 0, 0)
    for r in range(3):
        box(2.2, 4.3-r*.12, .35+r*.35, 3.2, .3, .05, k, .01)
        for i in range(8): x = .85+i*.39; rr = .055+.008*i; [cyl(x+j*.09, 4.3-r*.12, .4+r*.35+.0, rr, .07, mat('#26282b', .5), rot=(0, math.pi/2, 0), n=6) for j in (-1, 1)]; cyl(x, 4.3-r*.12, .4+r*.35+rr-.06, .015, .12, st, rot=(0, math.pi/2, 0))
    [box(.62+i*3.15, 4.2, 0, .06, .5, 1.3, k, .01) for i in (0, 1)]
    for x in (-3.4, -1.9): [box(x+i*.6, 3.2, 0, .07, .07, 2.3, k, .008) for i in (-1, 1)]; box(x, 3.2, 2.26, 1.27, .07, .07, k, .008); cyl(x, 3.1, 1.25, .014, 1.9, st, rot=(0, math.pi/2, 0)); [cyl(x+i*.8, 3.1, 1.25+.95-.025-.0, .225, .05, mat('#1a1b1d', .6), rot=(0, math.pi/2, 0)) for i in (-1, 1)]; box(x, 2.6, .4, .3, 1.2, .08, mat('#8a2f28', .5, bumps=.1), .03); box(x, 2.6, 0, .06, 1.0, .4, k)
    sph(3.4, 2.6, .33, .33, mat('#3f7fae', .45)); 
    for x in (-3, 0, 3):
        for y in (-1.5, 2.2): box(x, y, 3.34, 1.6, .14, .05, glow('#f4f8ff', 9), .01); area(x, y, 3.3, 1.6, .14, 62, '#eef4ff')
def hospital(t):
    room_shell(t, '#e8efee', tiles('#d5dcdc', '#b9c2c2', .6, .6, .22), w=6.6, back=4.0, h=2.7, win=[(-2.6, -.4, .9, 2.3, 2, 1)], out='garden', ceil='#f4f6f5'); mt = mat('#dfe5e7', .35, .4, .02, 0); box(-1.6, 2.6, .5, .95, 2.05, .08, mt, .02); cush(-1.6, 2.55, .56, .92, 2.0, .18, mat('#f7f9f9', .95, bumps=.2, nscale=8)); cush(-1.6, 2.2, .66, .98, 1.3, .13, mat('#8cc3bb', .95, bumps=.4, nscale=7), puff=.2); cush(-1.6, 3.3, .74, .62, .36, .14, mat('#ffffff', .95, bumps=.2), (.3, 0, 0), .8); [cyl(-1.6+i*.4, 2.6+j*.9, 0, .02, .5, mt) for i in (-1, 1) for j in (-1, 1)]; [tube([(-1.6+i*.5, 1.9, .6), (-1.6+i*.5, 1.9, .95), (-1.6+i*.5, 2.9, .95), (-1.6+i*.5, 2.9, .6)], .014, mt, 3) for i in (-1, 1)]; box(-1.6, 3.66, .3, 1.0, .05, .8, mt, .02)
    cyl(-.75, 3.2, 0, .013, 1.9, mt); [box(-.75+i*.12, 3.2, 1.62, .11, .04, .19, mat('#cfe6ee', .1, 0, 0, 0, trans=.6), .015) for i in (-1, 1)]; box(-.75, 3.2, 1.88, .3, .012, .012, mt); curtain(.55, 1.9, 3.2, .3, 2.35, mat('#a9d3cc', .95, bumps=.2, nscale=30), 14); tube([(.4, 3.2, 2.37), (3.2, 3.2, 2.37)], .012, mt, 3); box(2.55, 3.6, 0, .9, .5, .9, mat('#f2f5f5', .4, 0, .02, 0), .01); monitor(2.5, 3.55, .9, -.15); box(.9, 3.96, 1.45, .55, .02, .55, mat('#4fae9c', .4), .02); box(.9, 3.945, 1.52, .13, .01, .41, mat('#ffffff', .4), .004); box(.9, 3.945, 1.66, .41, .01, .13, mat('#ffffff', .4), .004)
    for x in (-1.6, 1.6):
        for y in (-1.5, 1.8): box(x, y, 2.67, 1.1, .5, .03, glow('#f6fbff', 5), .005); area(x, y, 2.65, 1.1, .5, 44, '#f2f8ff')
def store(t):
    room_shell(t, '#eceae5', tiles('#dcd9d2', '#c2beb6', .6, .6, .15), w=7.2, back=6.5, h=3.0, ceil='#f4f3f0'); m = mat('#eef0f1', .4, .3, .01, 0); shelf(0, 6.2, 2.6, 2.2, 5, 'x', m, .45); shelf(-2.6, 6.2, 2.4, 2.2, 5, 'x', m, .45); shelf(2.6, 6.2, 2.4, 2.2, 5, 'x', m, .45)
    for s in (-1, 1):
        for y in (.6, 2.3, 4.0):
            names = set(bpy.data.objects.keys()); shelf(0, 0, 1.65, 1.95, 5, 'x', m, .4); bpy.context.view_layer.update(); M = Matrix.Translation((s*2.35, y, 0)) @ Matrix.Rotation(-s*math.pi/2, 4, 'Z')
            for q in [q for q in bpy.data.objects if q.name not in names]: q.matrix_world = M @ q.matrix_world
    for y in (-2.5, .2, 2.9, 5.2): box(-1.1, y, 2.95, .18, 1.6, .04, glow('#fbfdff', 8), .005); box(1.1, y, 2.95, .18, 1.6, .04, glow('#fbfdff', 8), .005); area(0, y, 2.93, 2.4, 1.6, 60, '#f6f9ff')
def subway(t):
    world([(0, '#05060a'), (1, '#05060a')], .3); wl = mat('#d9dcdd', .35, .2, .02, 0); st = mat('#c9ced3', .18, 1, 0, 0); plane(0, 1.5, 0, 5.6, 12, ground(['#5d6165', '#6b7074', '#50555a'], 30, .5, .1, .002)); plane(0, 1.5, 2.35, 5.6, 12, wl, (math.pi, 0, 0))
    y0 = 2.2; box(0, y0+.05, 0, 9, .1, .75, wl, 0); box(0, y0+.05, 1.85, 9, .1, .5, wl, 0); [box(x, y0+.05, .75, .35, .1, 1.1, wl, .02) for x in (-3.2, -1.6, 0, 1.6, 3.2)]; plane(0, y0+.12, 1.3, 9, 1.1, mat('#0b0f16', .05, .2, 0, 0), (math.pi/2, 0, 0))
    for i in range(9): x = R.uniform(-3.4, 3.4); plane(x, y0+.115, R.uniform(1.05, 1.6), R.uniform(.3, .9), .025, glow(R.choice(['#ffd59a', '#9fc4ff', '#ffffff']), 5), (math.pi/2, 0, 0))
    se = mat('#2f5f9a', .85, bumps=.4, nscale=50); box(0, y0-.25, .3, 7.4, .5, .12, mat('#aab0b5', .3, .6), .02); [cush(-3.15+i*.52, y0-.27, .4, .5, .46, .1, se) for i in range(13)]; [cush(-3.15+i*.52, y0-.03, .55, .5, .09, .48, se) for i in range(13)]; [plane(x, y0-.002, 2.08, .75, .22, mat(c, .4, 0, .1, 0), (math.pi/2, 0, 0)) for x, c in ((-2.4, '#e8a03a'), (-.8, '#3f8a9a'), (.8, '#c8553f'), (2.4, '#4a6a9a'))]
    for x in (-2.5, 1.45): cyl(x, y0-.62, 0, .018, 2.35, st)
    tube([(-4, y0-.7, 2.05), (4, y0-.7, 2.05)], .016, st)
    for i in range(12): x = -3.3+i*.6; tube([(x, y0-.7, 2.05), (x, y0-.7, 1.88)], .009, mat('#e8e2d2', .6), 2); bpy.ops.mesh.primitive_torus_add(location=(x, y0-.7, 1.81), rotation=(math.pi/2, 0, 0), major_radius=.065, minor_radius=.011); bpy.context.object.data.materials.append(mat('#f3f1ea', .4))
    for y in (-3, -1, 1): box(0, y, 2.31, 7, .22, .03, glow('#f8fbff', 7), .005); area(0, y, 2.29, 7, .22, 60, '#f4f8ff')
def stage(t):
    world([(0, '#04030a'), (1, '#04030a')], .2); plane(0, 1.5, 0, 16, 14, wood('#4a2c1a', '#7a4a2a', .25, .12)); cr = mat('#7a1420', .9, var=.15, bumps=.3, nscale=30, sheen=.8); curtain(-5, 5, 4.6, 0, 6.5, cr, 34); curtain(-5.5, -2.5, 3.2, 0, 6.5, cr, 12); curtain(2.5, 5.5, 3.2, 0, 6.5, cr, 12)
    spot(0, -2.5, 6, 0, 0, 0, 1500, '#fff0d0', 26, .5); spot(-3, 0, 6, -1.5, 4.4, 1.5, 700, '#ff8a5a', 60, 1); spot(3, 0, 6, 1.5, 4.4, 1.5, 700, '#ff9a6a', 60, 1); spot(-3.5, -3, 4, 0, 0, 1.2, 260, '#ffd9a8', 30, 1)
    for i in range(7): x = -3+i; cyl(x, 2.7, 5.2, .1, .25, mat('#17171a', .4, .6)); sph(x, 2.6, 5.15, .07, glow(['#ffd28a', '#ff9a5a'][i % 2], 30), sub=3)
def street(t):
    sky(t, 1, 1, {'day': 62, 'evening': 150, 'night': 60}[t]); plane(0, 40, 0, 200, 120, ground(['#4a4b4d', '#58595b', '#3e3f41'], 5, .85 if t == 'day' else .35, .5, .004)); pv = tiles('#a7a39b', '#85817a', .5, .5, .7, .1, .006)
    for s in (-1, 1): box(s*5.6, 30, 0, 6, 72, .14, pv, .02)
    box(0, -2, 0, 5.2, 7.6, .012, tiles('#9d9a94', '#7e7b75', .4, .2, .6 if t == 'day' else .3, .12, .005, .5), 0); [box(-2.2+i*.88, 3.6, 0, .45, 2.6, .006, mat('#e9e7e0', .7, bumps=.4), 0) for i in range(6)]
    cols = ['#a8937a', '#8a8f94', '#b5a894', '#7a5a48', '#c2b8a8', '#6f7f8a']; warm = ['#ffd59a', '#fff0d2', '#ffe0b0']
    for s in (-1, 1):
        y = 5
        for i in range(6):
            d = R.uniform(8, 12); x = s*(8.6+5); facade(x, y+d/2, 10, d, R.uniform(11, 26), t, R.choice(cols), .5, shop=True)
            fx = s*8.58; lit = t != 'day'
            for k in range(2):
                yy = y+d*(.27+.46*k); g = plane(fx, yy, 1.7, d*.38, 2.5, glow(R.choice(warm), 3.2) if lit else mat('#5d7480', .08, .4, 0, 0), (math.pi/2, 0, -s*math.pi/2)); box(fx-s*.5, yy, 3.05, 1.0, d*.42, .06, mat(R.choice(['#a83a2f', '#2f5f7a', '#3f6a4a', '#d9a03a', '#4a3a5a']), .8), .01, (0, s*.3, 0)); box(fx-s*.06, yy, 3.3, .1, d*.4, .5, glow(R.choice(['#ff7a5a', '#ffd15a', '#7ad0ff', '#ffffff', '#8affc0']), 3.4) if lit else mat(R.choice(['#a83a2f', '#2f5f7a', '#e8e2d6']), .5), .02); lit and area(fx-s*.3, yy, 1.8, d*.35, 2.2, 45, '#ffd9a0', (0, s*math.pi/2*-1, 0))
            y += d
    tr = tree(5.2, '#5b8a3c' if t == 'day' else '#4f7a38', 3, .9)
    for i, y in enumerate((5.5, 13, 21, 30)):
        for s in (-1, 1): inst(tr, [(s*3.7, y+(1.5 if s > 0 else 0), .1, i*1.7+s, 1)])
        for s in (-1, 1): x = s*3.3; cyl(x, y+3.6, .1, .06, 4.6, mat('#23262a', .4, .7), r2=.04); box(x-s*.5, y+3.6, 4.65, 1.1, .1, .07, mat('#23262a', .4, .7), .02); box(x-s*.85, y+3.6, 4.62, .4, .14, .03, glow('#ffe0ae', 30 if t != 'day' else .6), .01); t != 'day' and point(x-s*.85, y+3.6, 4.5, 330, '#ffc98a', .12)
    for x, y, c in ((-1.4, 17, '#8a2a24'), (1.5, 24, '#d9dcdf'), (-1.5, 31, '#24364a'), (1.4, 40, '#1c1d1f')):
        m = mat(c, .25, .4, 0, 0, coat=1); cush(x, y, .3, 1.75, 4.2, .62, m, puff=.1); cush(x, y+.2, .85, 1.5, 2.2, .55, mat('#11161c', .05, .3, 0, 0), puff=.2); [cyl(x+i*.78, y+j*1.35, .33-.1, .33, .2, mat('#111111', .8), rot=(0, math.pi/2, 0)) for i in (-1, 1) for j in (-1, 1)]; [sph(x+i*.6, y-2.08, .62, .1, glow('#fff3d8' if x > 0 else '#ff3a2a', 22 if t != 'day' else 2), (1.3, .4, .7), 3) for i in (-1, 1)]
    facade(-9, 118, 24, 20, 62, t, '#6f7780', .5); facade(16, 130, 22, 20, 84, t, '#8f8577', .4); facade(-34, 135, 24, 20, 90, t, '#5b636d', .4); 
    if t != 'day': area(0, -4.5, 3.6, 4, 2, 70, '#ffd0a0', (.5, 0, 0)); point(-2.6, 2.2, 3.6, 160, '#ffc98a', .2)
def rooftop(t):
    sky(t, 1, 1, {'day': 60, 'evening': 158, 'night': 60}[t]); plane(0, 0, 0, 16, 14, tiles('#8f908e', '#6f706e', 1.2, 1.2, .8, .08, .006)); box(0, 3.6, 0, 16, .25, .35, mat('#a5a29b', .9, bumps=.4), .02); m = mat('#2a2d31', .35, .8, 0, 0); [box(-7.5+i*.14, 3.6, .35, .018, .018, .8, m, .003, seg=1) for i in range(108)]; box(0, 3.6, 1.13, 16, .06, .05, m, .01); box(-3.3, 2.4, 0, 1.6, .45, .42, wood('#6a4a30', '#a37848', .6, along='x'), .02); plant(-4.3, 3.0, 1.2); plant(3.4, 2.9, 1.4); box(4.8, 2.6, 0, 1.2, .9, .9, mat('#c9ccce', .4, .4), .02)
    city(t, 78, 64, 150, -58, .46, 40, 88)
    if t != 'day': tube([(-6, 3.5, 2.9), (-3, 3.4, 2.45), (0, 3.4, 2.75), (3, 3.4, 2.4), (6, 3.5, 2.9)], .006, m, 2); [sph(x, 3.42, 2.32+.0*x+.18*math.cos(x*1.05), .035, glow('#ffd28a', 40), sub=2) for x in [(-5.4+i*.6) for i in range(19)]]; [point(x, 3.2, 2.3, 24, '#ffc27a', .06) for x in (-4, -1.4, 1.4, 4)]; area(0, -4.5, 3.4, 4, 2, 46, '#ffd2a4', (.6, 0, 0))
def park(t):
    sky(t, 1, 1, {'day': 55, 'evening': 140, 'night': 60}[t]); path = lambda x, y: abs(x-.35*math.sin(y*.16)*min(1, max(0, y)/6)) > 1.25; plane(0, 45, -.012, 140, 110, ground(['#3a5220', '#4f6b2b', '#64803a'], 1.2)); V = []; terrain(-1.4, 1.4, -7, 60, 6, 80, lambda x, y: .0, ground(['#a8977c', '#bcab90', '#8f7f66'], 6, .95, .5, .006))
    if True:
        me = bpy.context.scene.collection.objects[-1].data
        for v in me.vertices: v.co.x += .35*math.sin(v.co.y*.16)*min(1, max(0, v.co.y)/6)
    grassfield(-9, 9, -3.4, 24, 150000, .075, '#5d8a36', path); a, b, c = tree(6.5, '#5f8f3c', 1), tree(7.5, '#4a7a34', 2), tree(5.5, '#7a9a40', 4); inst(a, [(-3.6, 6, 0, 0, 1), (4.6, 9, 0, 2, 1.1), (-6, 15, 0, 4, 1.2), (5.5, 22, 0, 1, 1.2), (-3.5, 29, 0, 1, 1.2)]); inst(b, [(3.2, 15.5, 0, 1, 1), (-8.5, 9, 0, 3, 1), (8.6, 14, 0, 5, 1.1), (-9, 24, 0, 2, 1.3), (10, 30, 0, 0, 1.3), (1, 42, 0, 3, 1.3)]); inst(c, [(6.4, 5, 0, 1, 1), (-5.2, 21, 0, 2, 1.1), (3.6, 31, 0, 4, 1.2), (-12, 34, 0, 1, 1.4), (14, 40, 0, 1, 1.5), (-6, 45, 0, 3, 1.4), (7, 48, 0, 3, 1.4)])
    w = wood('#5a3d28', '#8a6242', .6, along='x'); [box(2.35, 4.2-.0+i*.13, .43, 1.7, .11, .035, w, .008) for i in range(4)]; [box(2.35, 4.72, .58+i*.14, 1.7, .03, .11, w, .008, (-.15, 0, 0)) for i in range(3)]; [box(2.35+i*.7, 4.4, 0, .05, .5, .43, mat('#202225', .5, .6), .008) for i in (-1, 1)]
    for x, y in ((-1.9, 7), (2.1, 14), (-1.8, 22)): cyl(x, y, 0, .05, 3.1, mat('#23262a', .4, .7), r2=.035); sph(x, y, 3.2, .16, glow('#ffe2b4', 24) if t != 'day' else mat('#f0ede6', .4), sub=3); t != 'day' and point(x, y, 3.2, 260, '#ffca8c', .16)
    if t != 'day': area(0, -4.5, 3.4, 4, 2, 50 if t == 'night' else 30, '#ffd2a4', (.6, 0, 0))
def forest(t):
    sky(t, .9, 1.5, {'day': 128, 'evening': 150, 'night': 140}[t]); zf = lambda x, y: .22*math.sin(x*.5+1)*math.sin(y*.33)*min(1, (abs(x)+abs(y))/6)+max(0, y-30)*.3; terrain(-45, 45, -8, 90, 120, 130, zf, ground(['#2e2a1c', '#4a3f28', '#3d4a24', '#5a4a30'], 2.2, .95, .8, .03)); grassfield(-9, 9, -2.6, 18, 60000, .12, '#4f7a30', lambda x, y: math.sin(x*1.1)*math.sin(y*.9+1)+R.random() > .55, zf); ts = [tree(11, '#34602a', i+4, 1.7, .062, '#4a3b2c', .7) for i in range(3)]; r = random.Random(7)
    P = [];
    for i in range(150):
        y = r.uniform(3.5, 46) if i < 80 else r.uniform(34, 80); x = r.uniform(-22, 22) if i < 80 else r.uniform(-38, 38)
        if abs(x) < 1.6+.0*y and y < 14: x += 3*(1 if x > 0 else -1)
        P.append((x, y, zf(x, y)-.1, r.random()*6, r.uniform(.8, 1.35)))
    for i in range(3): inst(ts[i], P[i::3])
    fm = [];
    for i in range(34): x, y = r.uniform(-6, 6), r.uniform(1.6, 11); abs(x) > 1.3 and plant2(x, y, zf(x, y), r)
    v = bpy.context.scene.world; 
    if t != 'day': area(0, -4.5, 3.4, 4, 2, 36, '#ffd2a4' if t == 'evening' else '#9fb4ff', (.6, 0, 0))
    else: area(1.5, -4, 4, 4, 3, 50, '#fff2d8', (.6, 0, 0))
def plant2(x, y, z, r):
    m = mat('#4a7a2f', .5, var=.35, bumps=0, nscale=6)
    for i in range(12):
        a = r.random()*math.tau; L = r.uniform(.35, .7); V, F = [], []
        for k in range(7): u = k/6; q = L*u*.8; w = .05*math.sin((u*.95+.05)*math.pi); c = (x+math.cos(a)*q, y+math.sin(a)*q, z+L*(u*1.1-u*u*.85)); V += [(c[0]-math.sin(a)*w, c[1]+math.cos(a)*w, c[2]), (c[0]+math.sin(a)*w, c[1]-math.cos(a)*w, c[2])]
        F = [(k*2, k*2+1, k*2+3, k*2+2) for k in range(6)]; me = bpy.data.meshes.new('f'); me.from_pydata(V, [], F); me.materials.append(m); link(bpy.data.objects.new('f', me))
def fbm(x, y, s, o=5):
    from mathutils import noise as N
    return N.fractal(Vector((x*s, y*s, 3.1)), 1.0, 2.0, o)
def mountains(t, y0=160, h=70, col=('#4a5a4a', '#6f7a6f', '#8d9490'), snow=True):
    def z(x, y): d = (y-y0)/170; return max(0, h*(.55+.9*abs(fbm(x, y, .011, 7)))*min(1, max(0, d*2.2))*(1.1-.2*abs(x)/260)-6)
    m, nt, b = nodes('mtn'); g = nt.nodes.new('ShaderNodeNewGeometry'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Position'], sp.inputs[0]); n = noise(nt, coord(nt), .06, 10, .65); ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 1/h/1.2; nt.links.new(sp.outputs[2], ad.inputs[0]); sc = nt.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY'; sc.inputs[1].default_value = .35; nt.links.new(n, sc.inputs[0]); nt.links.new(sc.outputs[0], ad.inputs[2]); nt.links.new(ramp(nt, ad.outputs[0], [(.1, col[0]), (.45, col[1]), (.72, col[2]), (.86, '#f4f7fa' if snow else col[2])]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .95; bump(nt, b, n, .7, 2)
    terrain(-260, 260, y0-20, y0+240, 260, 130, z, m)
def haze(t, d=.0016):
    w = bpy.context.scene.world; 
def hill(t):
    sky(t, 1, 1, {'day': 58, 'evening': 148, 'night': 60}[t]); zf = lambda x, y: (.02*x*x*.05 if False else 0)-.0025*y*y*(1 if y > 0 else 0)*min(1, y/20 if y > 0 else 0)+.25*math.sin(x*.22+1)*min(1, max(0, y)/8); terrain(-40, 40, -8, 60, 80, 90, zf, ground(['#4a6426', '#64823a', '#7f9648'], .8)); grassfield(-9, 9, -3.4, 20, 170000, .13, '#6b9440', None, zf); r = random.Random(4); fl = [mat(c, .6, bumps=0) for c in ('#f3e27a', '#ffffff', '#e88aa0')]
    for i in range(260): x, y = r.uniform(-7, 7), r.uniform(.8, 13); sph(x, y, zf(x, y)+r.uniform(.1, .17), .022, r.choice(fl), (1, 1, .45), 1)
    terrain(-240, 240, 45, 215, 110, 80, lambda x, y: -15+19*min(1, max(0, (y-60)/130))+9*fbm(x, y, .02, 4), ground(['#3a5228', '#5a7338', '#76894a'], .06)); tr = tree(8, '#3f6a30', 2); inst(tr, [(X, Y, -15.5+19*min(1, max(0, (Y-60)/130))+9*fbm(X, Y, .02, 4), r.random()*6, r.uniform(.8, 1.5)) for X, Y in [(r.uniform(-90, 90), r.uniform(62, 180)) for _ in range(260)]]); inst(tree(6, '#5f8f3c', 1), [(-6.5, 15, -.3, 0, 1)]); mountains(t, 190, 95); 
    if t != 'day': area(0, -4.5, 3.4, 4, 2, 34, '#ffd2a4' if t == 'evening' else '#b9c6ff', (.6, 0, 0))
def sea(t):
    sky(t, 1, 1, {'day': 60, 'evening': 172, 'night': 170}[t]); zf = lambda x, y: -.055*max(0, y-1.5)+.02*fbm(x, y, .9, 4); terrain(-16, 16, -8, 14, 260, 200, zf, ground(['#b59a72', '#cdb58c', '#d9c49e'], 3, .9, .9, .008)); m, nt, b = nodes('sea'); nt.links.new(ramp(nt, noise(nt, coord(nt), .05, 4), [(.3, '#0d3a4a'), (.7, '#1a5a68')]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .08; b.inputs['Transmission Weight'].default_value = 0; v = coord(nt, (1, 2.6, 1)); bump(nt, b, noise(nt, v, 1.4, 9, .6), .55, .06)
    terrain(-60, 60, 3.2, 60, 300, 260, lambda x, y: -.13+.05*math.sin(y*.9+.5*math.sin(x*.25)+.8*fbm(x, y, .12, 3))*min(1, (y-3)/5)+.03*fbm(x, y, .7, 3), m); plane(0, 700, -.17, 3000, 1284, m)
    fo = mat('#f6fafa', .9, bumps=.8, nscale=22)
    for k, yy in enumerate((3.55, 6.0, 9.4)):
        V, F = [], []
        for i in range(400): x = -15+i*.075; y = yy+.28*fbm(x, k*9, .35, 4)+.1*fbm(x, k, 1.7, 3); w = (.16 if k == 0 else .1)*(1+1.4*abs(fbm(x, 5+k, 1.1, 4))); z = -.075+.012*k if k == 0 else -.07; V += [(x, y, z), (x, y+w, z+.005)]
        F = [(i*2, i*2+2, i*2+3, i*2+1) for i in range(399)]; me = bpy.data.meshes.new('fo'); me.from_pydata(V, [], F); me.materials.append(fo); link(bpy.data.objects.new('fo', me))
    if t != 'day': area(0, -4.5, 3.4, 4, 2, 40, '#ffc89a' if t == 'evening' else '#b9c6ff', (.6, 0, 0))
def road(t):
    sky(t, 1, 1, {'day': 58, 'evening': 176, 'night': 60}[t]); plane(0, 200, 0, 6.4, 430, ground(['#3d3e40', '#4b4c4e', '#333436'], 7, .8, .7, .004)); [plane(0, 2+i*7, .004, .13, 3, mat('#e8c65a', .7, bumps=.3)) for i in range(40)]; [plane(s*3.0, 200, .004, .12, 430, mat('#e6e4dc', .7, bumps=.3)) for s in (-1, 1)]; plane(0, 200, -.03, 900, 440, ground(['#6a6a34', '#8a8446', '#5a6a30'], .5)); grassfield(-14, 14, -3, 40, 150000, .2, '#8f9150', lambda x, y: abs(x) > 3.3); tr = tree(7, '#4f7a35', 2); r = random.Random(6); inst(tr, [(s*r.uniform(9, 40), r.uniform(18, 130), 0, r.random()*6, r.uniform(.7, 1.3)) for _ in range(26) for s in (-1, 1)]); mountains(t, 200, 80, snow=False)
    for i in range(9): cyl(5.2, 9+i*22, 0, .1, 7.5, mat('#4a3a2c', .9)); box(5.2, 9+i*22, 6.8, 1.6, .1, .1, mat('#4a3a2c', .9))
    if t != 'day': area(0, -4.5, 3.4, 4, 2, 44, '#ffc89a' if t == 'evening' else '#b9c6ff', (.6, 0, 0))
def space(t):
    world([(0, '#05060f'), (.5, '#0a0b1c'), (1, '#05060f')], .5, stars=14); sun(35, 70, 4.2, '#fff4e4', .005); zf = lambda x, y: .5*fbm(x, y, .12, 6)*min(1, (abs(x)+abs(y))/5)-.0012*max(0, y)**2; terrain(-60, 60, -8, 90, 300, 260, zf, ground(['#6f6d6b', '#8a8886', '#55534f'], .9, .95, .9, .05)); r = random.Random(3)
    for i in range(140): x, y = r.uniform(-14, 14), r.uniform(1.6, 40); s = r.uniform(.03, .32)*(1 if abs(x) > 1.3 else .3); sph(x, y, zf(x, y), s, mat('#7a7876', .95, bumps=1, nscale=5), (1, r.uniform(.7, 1.3), r.uniform(.4, .8)), 3)
    m, nt, b = nodes('earth'); n = noise(nt, coord(nt), .035, 12, .6); nt.links.new(ramp(nt, n, [(.42, '#0b2f63'), (.52, '#13508a'), (.55, '#4a6a3a'), (.66, '#8a7a4a')]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; sph(-20, 110, 62, 26, m, sub=6); m2, nt, b = nodes('cl'); n = noise(nt, coord(nt), .06, 14, .65); nt.links.new(ramp(nt, n, [(.48, (0, 0, 0, 1)), (.66, (1, 1, 1, 1))]), b.inputs['Alpha']); b.inputs['Base Color'].default_value = (1, 1, 1, 1); sph(-20, 110, 62, 26.3, m2, sub=6); area(0, -4.5, 3, 4, 2, 40, '#dfe8ff', (.6, 0, 0))
def abstract(t):
    c = {'day': ('#dfe7ee', '#9fc0dc', '#ffffff'), 'evening': ('#8d6f5c', '#eab58c', '#fff0da'), 'night': ('#232c48', '#5a6fae', '#cfdcff')}[t]; world([(0, c[0]), (1, c[0])], .25); m = mat(c[0], .32, 0, .02, 0, coat=.3); V, F = [], []
    pr = [(-9, 0), (4.0, 0)]+[(4+1.8*math.sin(a), 1.8-1.8*math.cos(a)) for a in [i*math.pi/2/14 for i in range(1, 15)]]+[(5.8, 22)]
    for y, z in pr: V += [(-14, y, z), (14, y, z)]
    F = [(i*2, i*2+1, i*2+3, i*2+2) for i in range(len(pr)-1)]; me = bpy.data.meshes.new('cy'); me.from_pydata(V, [], F); me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]; link(bpy.data.objects.new('cy', me))
    spot(0, 1.2, 5.2, 0, 5.8, 2.4, 1100, c[1], 75, 1); area(-3.6, -2.5, 3.4, 2.2, 2.2, 260, c[2], (0, -.9, 0)); area(3.4, .5, 2.6, 1.2, 2.4, 170, c[1], (0, 1.2, 0)); cyl(0, .1, 0, .95, .05, mat(c[0], .25, .1, 0, 0, coat=.6), n=96, bev=.012); r = random.Random(5)
    for i in range(16): x = r.uniform(-3.4, 3.4); sph(x, r.uniform(3.6, 5.2), r.uniform(.6, 4.6), r.uniform(.04, .13), glow(r.choice([c[1], c[2]]), 7), sub=3)
PLACES = {f.__name__: f for f in (office, room, bedroom, kitchen, cafe, library, gym, hospital, store, subway, stage, street, rooftop, park, forest, hill, sea, road, space, abstract)}
