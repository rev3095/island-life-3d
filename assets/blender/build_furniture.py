"""가구 빌더: assets/furniture/specs/<slug>.json → .blend / .glb / 렌더 / 통계

실행:  blender -b --factory-startup --python build_furniture.py -- <spec.json> <assets_dir> [--no-render]
(보통은 tools/build-furniture.mjs 로 실행한다)

배경 빌더(build_env.py)와 같은 toonkit 도구·재질 규칙을 쓴다. 스펙의 kind 가 BUILDERS 중 어떤 함수로 만들지 정한다.
좌표계: Blender Z-up, 정면 = -Y. 1.0 = 게임 타일 1칸 (캐릭터 키 ≈ 1.0).
바닥 가구는 원점 = 발자국(footprint) 가운데 바닥. 벽·창문 가구는 원점 = 벽면 바닥 (뒤 +Y 가 벽, 앞 -Y 로 나온다).
게임은 외곽선을 재질 이름으로 뺀다(style.noOutline) → 여기서도 같은 이름은 렌더 외곽선을 뺀다.
"""
import bpy, bmesh, json, math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import toonkit
from toonkit import (V, Model, add_outlines, aim, align_z, bezier, box, capsule, cone, cylinder, ellipsoid, jitter,
                     reset_scene, rot_xyz, setup_render, shot, thumbnail, toonify, tube, world_bounds)

args = sys.argv[sys.argv.index('--') + 1:]
SPEC_PATH, ASSETS = os.path.abspath(args[0]), os.path.abspath(args[1])
DO_RENDER = '--no-render' not in args
spec = json.load(open(SPEC_PATH, encoding='utf-8'))
SLUG, KIND = spec['slug'], spec['kind']
P = {k: v['value'] for k, v in spec.get('params', {}).items()}
PAL = spec['palette']
# --out=<폴더>: 상점·박물관 붙박이(assets/furniture/fixtures)처럼 가구 목록 밖에 둘 때 (기본 assets/furniture)
OUT_BASE = next((a.split('=', 1)[1] for a in args if a.startswith('--out=')), os.path.join(ASSETS, 'furniture'))
OUT = {k: os.path.join(OUT_BASE, k) for k in ('models', 'renders', 'blender')}
for d in OUT.values():
    os.makedirs(d, exist_ok=True)
TAU = math.pi * 2

# src/core/materials.js 의 DEFAULT_NO_OUTLINE 과 같은 목록 + 스펙의 noOutline
NO_OUTLINE = {'eye', 'eyeHighlight', 'blush', 'marking', 'innerEar', 'glasses', 'glow', 'flame', 'flameCore', 'crack', 'paper',
              'waterLight', 'center', 'petalDark', 'rockDark', 'shellRib', 'flower', 'grassDark', 'pebble', 'window'}
NO_OUTLINE |= set(spec.get('style', {}).get('noOutline', []))
_part_add = toonkit.Part.add


def _add(self, tmp, mat, outline=None, smooth=None):
    """외곽선을 따로 정하지 않으면 재질 이름으로 정한다 (게임과 같은 규칙)"""
    if outline is None:
        outline = not (isinstance(mat, str) and mat in NO_OUTLINE)
    return _part_add(self, tmp, mat, outline, smooth)


toonkit.Part.add = _add


# ================================================================ 도형 도우미
def annulus(center, r_in, r_out, axis=(0, 0, 1), thick=0.004, seg=32):
    """납작한 고리 (나이테·무늬 줄). axis 쪽으로 thick 만큼 두께가 있는 닫힌 도형."""
    bm = bmesh.new()
    R = align_z(V(axis))
    c = V(center)
    rings = []
    for z in (0.0, thick):
        for r in (r_out, r_in):
            rings.append([bm.verts.new(c + R @ V((math.cos(TAU * k / seg) * r, math.sin(TAU * k / seg) * r, z))) for k in range(seg)])
    bo, bi, to, ti = rings
    for k in range(seg):
        j = (k + 1) % seg
        bm.faces.new([to[k], to[j], ti[j], ti[k]])
        bm.faces.new([bo[k], bi[k], bi[j], bo[j]])
        bm.faces.new([bo[k], bo[j], to[j], to[k]])
        bm.faces.new([bi[k], ti[k], ti[j], bi[j]])
    return bm


def rail(points, radii, seg=10, flat=1.0, side=None):
    """점들을 따라가는 관. 방향이 위아래로 크게 꺾여도 단면이 뒤틀리지 않게 앞 단면을 이어서 돌린다.
    flat < 1 이면 납작한 띠 — side 방향(첫 단면 기준)이 넓은 쪽이 된다 (잎사귀를 눕힐 때)."""
    pts = [V(p) for p in points]
    n = len(pts)
    tans = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
    if side is not None:
        x = (V(side) - tans[0] * V(side).dot(tans[0])).normalized()
    else:
        ref = V((0, 0, 1)) if abs(tans[0].z) < 0.9 else V((1, 0, 0))
        x = tans[0].cross(ref).normalized()
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        if i:
            x = (tans[i - 1].rotation_difference(tans[i]) @ x).normalized()
        y = tans[i].cross(x).normalized()
        rings.append([bm.verts.new(p + (x * math.cos(a) + y * math.sin(a) * flat) * max(radii[i], 1e-4))
                      for a in (TAU * k / seg for k in range(seg))])
    for i in range(n - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(seg):
            bm.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return bm


def scallop(center, w, h, d=0.012, rot=None):
    """부채꼴 조개 (앞 -Y 를 본다). 위쪽(경첩)으로 갈수록 좁아진다."""
    from mathutils import Matrix
    bm = ellipsoid((0, 0, 0), (w, d, h), seg=16, rings=10)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.x *= 1 - 0.55 * (v.co.z / h)
    M = Matrix.Translation(V(center)) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return bm


def log(m, a, b, r, rings=(True, True), seg=24, side='bark', cut='wood'):
    """통나무 토막: 옆면 껍질, 자른 면 + 나이테 두 줄"""
    a, b = V(a), V(b)
    ax = (b - a).normalized()
    m.add(cylinder(a, b, r, seg=seg), lambda c, n: cut if abs(n.dot(ax)) > 0.7 else side)
    for end, out, on in ((a, -ax, rings[0]), (b, ax, rings[1])):
        if on:
            for r0, r1 in ((0.56, 0.65), (0.2, 0.28)):
                m.add(annulus(end, r * r0, r * r1, axis=out, thick=0.003, seg=seg), 'ring')


def side_table(m, top_z=0.5, w=0.6, d=0.5):
    """작은 협탁 (라디오·사진 받침)"""
    m.add(box((0, 0, top_z), (w, d, 0.05), bevel=0.018), 'wood')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (w / 2 - 0.06), sy * (d / 2 - 0.06), top_z / 2), (0.05, 0.05, top_z), bevel=0.012), 'woodDark')
    m.add(box((0, 0, 0.15), (w - 0.1, d - 0.1, 0.03), bevel=0.01), 'woodDark')


def glints(m, x, y, z, h=0.22):
    """유리 앞면 반짝임 두 줄"""
    m.add(box((x, y, z), (0.022, 0.004, h), bevel=0.002, rot=rot_xyz(y=0.55)), 'glint')
    m.add(box((x + 0.06, y, z + 0.02), (0.014, 0.004, h * 0.55), bevel=0.002, rot=rot_xyz(y=0.55)), 'glint')


def glass_frame(m, W, D, z0, z1, mat='frame', t=0.028):
    """유리 상자의 테두리만 (앞 유리는 비워 안이 보이게)"""
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * W / 2, sy * D / 2, (z0 + z1) / 2), (t, t, z1 - z0), bevel=0.006), mat)
    for z in (z0 + t / 2, z1 - t / 2):
        for sy in (1, -1):
            m.add(box((0, sy * D / 2, z), (W + t, t, t), bevel=0.006), mat)
        for sx in (1, -1):
            m.add(box((sx * W / 2, 0, z), (t, D + t, t), bevel=0.006), mat)


# ================================================================ 통나무 가구
def b_log_chair(M):
    sh = 0.42 * P.get('seatHeight', 1)
    m = M.part('chair')
    log(m, (0, -0.03, 0), (0, -0.03, sh), 0.26, rings=(False, True))
    for sx in (1, -1):   # 등받이 기둥 (앉는 통나무 뒤에 붙는다)
        m.add(cylinder((sx * 0.15, 0.17, 0.1), (sx * 0.15, 0.2, sh + 0.33), 0.045, 0.04, seg=10), 'bark')
    log(m, (-0.27, 0.21, sh + 0.35), (0.27, 0.21, sh + 0.35), 0.075, seg=16)
    sp = V((0.19, -0.21, sh * 0.62))   # 옆에 돋은 새싹
    m.add(cylinder(sp, sp + V((0.06, -0.05, 0.08)), 0.012, seg=6), 'leaf')
    m.add(ellipsoid(sp + V((0.1, -0.07, 0.1)), (0.06, 0.026, 0.012), rot=rot_xyz(y=-0.5, z=0.7), seg=12, rings=6), 'leaf')
    m.add(ellipsoid(sp + V((0.03, -0.1, 0.1)), (0.045, 0.02, 0.01), rot=rot_xyz(y=0.6, z=-0.5), seg=12, rings=6), 'leaf')


def b_log_table(M):
    r = 0.82 * P.get('topSize', 1)
    m = M.part('table')
    log(m, (0, 0, 0.6), (0, 0, 0.72), r, rings=(False, True), seg=40)
    m.add(annulus((0, 0, 0.72), r * 0.8, r * 0.85, thick=0.003, seg=40), 'ring')
    m.add(cylinder((0, 0, 0), (0, 0, 0.61), 0.2, 0.16, seg=18), 'bark')
    for k in range(4):   # 뿌리 넷
        a = TAU * k / 4 + 0.4
        d = V((math.cos(a), math.sin(a), 0))
        m.add(capsule(d * 0.08 + V((0, 0, 0.22)), d * 0.36 + V((0, 0, 0.06)), 0.06, seg=10, rings=6), 'bark')


def b_woodpile(M):
    m = M.part('pile')
    rnd = random.Random(3)
    r = 0.125
    for sy in (1, -1):   # 받침목
        m.add(box((0, sy * 0.22, 0.03), (0.84, 0.08, 0.06), bevel=0.015), 'bark')
    z0 = 0.06 + r
    rows = [(-2 * r - 0.01, z0), (0, z0), (2 * r + 0.01, z0),
            (-r - 0.005, z0 + 0.215), (r + 0.005, z0 + 0.215), (0, z0 + 0.43)]
    for x, z in rows:
        dy = rnd.uniform(-0.04, 0.04)
        log(m, (x, -0.34 + dy, z), (x, 0.34 + dy, z), r * rnd.uniform(0.94, 1.0), seg=18)
    for sx in (1, -1):   # 옆 말뚝
        m.add(cylinder((sx * 0.42, 0, 0), (sx * 0.42, 0, 0.58), 0.035, 0.03, seg=10), 'bark')


def b_campfire(M):
    m = M.part('fire')
    for k in range(9):
        a = TAU * k / 9
        m.add(jitter(ellipsoid((math.cos(a) * 0.33, math.sin(a) * 0.33, 0.05), (0.09, 0.08, 0.07), seg=8, rings=5), 0.012, k, keep_bottom=0.0), 'rock', smooth=False)
    for k in range(3):
        a = TAU * k / 3
        d = V((math.cos(a), math.sin(a), 0))
        m.add(capsule(d * 0.24 + V((0, 0, 0.04)), -d * 0.05 + V((0, 0, 0.16)), 0.045, seg=10, rings=6), 'bark')
    flame = M.part('flame', pivot=(0, 0, 0.08))
    flame.add(cone((0, 0, 0.08), (0, 0, 0.55), 0.15, 0.0, seg=12), 'flame')
    flame.add(cone((0, -0.03, 0.08), (0, -0.03, 0.36), 0.08, 0.0, seg=10), 'flameCore')


# ================================================================ 침대·소파·옷장·책장
def b_wood_bed(M):
    m = M.part('bed')
    L, W = 2.7, 1.6
    hy = L / 2
    m.add(box((0, 0, 0.24), (W, L, 0.18), bevel=0.04), 'frame')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - 0.06), sy * (hy - 0.06), 0.08), (0.12, 0.12, 0.16), bevel=0.02), 'frameDark')
    m.add(box((0, -0.04, 0.42), (W - 0.1, L - 0.2, 0.2), bevel=0.07), 'sheet')
    # 머리판 (+Y, 벽 쪽)
    m.add(box((0, hy - 0.02, 0.68), (W + 0.04, 0.1, 0.9), bevel=0.04), 'frame')
    m.add(capsule((-(W / 2 + 0.02), hy - 0.02, 1.12), (W / 2 + 0.02, hy - 0.02, 1.12), 0.065, seg=12, rings=6), 'frameDark')
    for sx in (1, -1):
        m.add(box((sx * (W / 2 + 0.02), hy - 0.02, 0.6), (0.14, 0.15, 1.2), bevel=0.04), 'frameDark')
        m.add(ellipsoid((sx * (W / 2 + 0.02), hy - 0.02, 1.24), (0.09, 0.09, 0.07), seg=14, rings=8), 'frameDark')
    # 발판 (-Y)
    m.add(box((0, -hy + 0.03, 0.42), (W + 0.04, 0.08, 0.42), bevel=0.03), 'frame')
    for sx in (1, -1):
        m.add(box((sx * (W / 2 + 0.02), -hy + 0.03, 0.36), (0.13, 0.13, 0.72), bevel=0.04), 'frameDark')
    m.add(ellipsoid((0, hy - 0.42, 0.6), (0.52, 0.22, 0.1), seg=24, rings=12), 'pillow')
    # 이불: 발 쪽 2/3 를 덮고 양옆으로 늘어진다
    by0, by1 = -hy + 0.12, 0.42
    bl, bc = by1 - by0, (by0 + by1) / 2
    m.add(box((0, bc, 0.54), (W - 0.02, bl, 0.07), bevel=0.03), 'blanket')
    for sx in (1, -1):
        m.add(box((sx * (W / 2 - 0.02), bc, 0.42), (0.05, bl, 0.26), bevel=0.02), 'blanket')
    m.add(box((0, by1 - 0.06, 0.58), (W - 0.02, 0.17, 0.05), bevel=0.02), 'stripe')     # 접어 올린 끝
    for y in (bc - 0.45, bc - 0.05):
        m.add(box((0, y, 0.576), (W - 0.04, 0.12, 0.012), bevel=0.004), 'stripe')


def b_sofa(M):
    m = M.part('sofa')
    W, D = 1.8, 0.84
    m.add(box((0, 0.02, 0.26), (W - 0.1, D - 0.04, 0.28), bevel=0.08), 'fabric')
    for sx in (1, -1):
        m.add(box((sx * 0.4, -0.06, 0.45), (0.78, 0.66, 0.14), bevel=0.06), 'cushion')
    m.add(box((0, 0.31, 0.6), (W - 0.1, 0.22, 0.66), bevel=0.1), 'fabric')
    for sx in (1, -1):
        m.add(box((sx * 0.4, 0.17, 0.68), (0.76, 0.14, 0.4), bevel=0.06, rot=rot_xyz(x=-0.16)), 'cushion')
        m.add(box((sx * (W / 2 - 0.1), 0.02, 0.4), (0.2, D, 0.44), bevel=0.08), 'fabric')
        m.add(capsule((sx * (W / 2 - 0.1), -D / 2 + 0.06, 0.62), (sx * (W / 2 - 0.1), D / 2 - 0.06, 0.62), 0.11, seg=14, rings=8), 'fabric')
        for sy in (1, -1):
            m.add(cone((sx * (W / 2 - 0.12), sy * (D / 2 - 0.1), 0.13), (sx * (W / 2 - 0.12), sy * (D / 2 - 0.1), 0.0), 0.04, 0.025, seg=10), 'leg')


def b_wardrobe(M):
    m = M.part('wardrobe')
    W, D, H = 1.6, 0.6, 2.0
    m.add(box((0, 0, 1.02), (W, D, 1.84), bevel=0.04), 'wood')
    m.add(box((0, 0, H - 0.03), (W + 0.1, D + 0.06, 0.1), bevel=0.03), 'woodDark')
    m.add(box((0, 0, 0.1), (W + 0.06, D + 0.04, 0.12), bevel=0.03), 'woodDark')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - 0.06), sy * (D / 2 - 0.06), 0.02), (0.1, 0.1, 0.06), bevel=0.015), 'woodDark')
        m.add(box((sx * 0.385, -D / 2 - 0.005, 1.04), (0.74, 0.03, 1.68), bevel=0.02), 'door')
        for z in (1.42, 0.66):   # 문의 네모 장식
            m.add(box((sx * 0.385, -D / 2 - 0.022, z), (0.54, 0.012, 0.62), bevel=0.01), 'woodDark')
            m.add(box((sx * 0.385, -D / 2 - 0.03, z), (0.46, 0.012, 0.54), bevel=0.01), 'door')
        m.add(ellipsoid((sx * 0.06, -D / 2 - 0.04, 1.04), (0.03, 0.025, 0.03), seg=12, rings=8), 'knob')


def b_bookshelf(M):
    m = M.part('shelf')
    W, D, H = 1.72, 0.42, 1.56
    for sx in (1, -1):
        m.add(box((sx * (W / 2 - 0.04), 0, H / 2), (0.08, D, H), bevel=0.02), 'wood')
    m.add(box((0, 0, H - 0.035), (W + 0.04, D + 0.03, 0.07), bevel=0.02), 'wood')
    m.add(box((0, 0, 0.06), (W, D, 0.12), bevel=0.02), 'woodDark')
    m.add(box((0, D / 2 - 0.02, H / 2), (W - 0.1, 0.04, H - 0.1), bevel=0.01), 'woodDark')
    floors = [0.12, 0.6, 1.08]
    for z in floors[1:]:
        m.add(box((0, 0, z), (W - 0.12, D - 0.02, 0.05), bevel=0.012), 'wood')
    rnd = random.Random(int(P.get('seed', 4)))
    colors = ['bookRed', 'bookBlue', 'bookGreen', 'bookYellow', 'bookPink']
    inner = W - 0.18
    n = 0
    for zi, z0 in enumerate(floors):
        base = z0 + (0.06 if zi == 0 else 0.025)
        top = (floors[zi + 1] - 0.025) if zi + 1 < len(floors) else H - 0.07
        avail = top - base
        x = -inner / 2 + 0.01
        stop = inner / 2 - (0.04 if zi == 1 else 0.56)
        while x + 0.09 < stop:   # 세워 꽂은 책
            w, hh = rnd.uniform(0.07, 0.11), avail * rnd.uniform(0.66, 0.9)
            m.add(box((x + w / 2, -0.01, base + hh / 2), (w - 0.008, D - 0.1, hh), bevel=0.012), colors[n % 5])
            x += w
            n += 1
        if zi == 1:
            continue
        # 기울어진 책 하나: 왼쪽 아래 모서리를 축으로 왼쪽 책에 기댄다
        w, hh, th = 0.08, avail * 0.82, -0.3
        R = rot_xyz(y=th)
        pivot = V((x + abs(math.sin(th)) * hh + 0.005, -0.01, base))
        m.add(box(pivot + R @ V((w / 2, 0, hh / 2)), (w, D - 0.12, hh), bevel=0.012, rot=R), colors[n % 5])
        n += 1
        for k in range(2):   # 오른쪽에 눕힌 책 두 권
            m.add(box((inner / 2 - 0.18 + k * 0.015, -0.01, base + 0.03 + k * 0.055), (0.3 - k * 0.04, D - 0.14, 0.055), bevel=0.01), colors[(n + k) % 5])
        n += 2


# ================================================================ 조명·화분·러그
def b_floor_lamp(M):
    h = P.get('height', 1)
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.05), 0.2, 0.18, seg=24), 'base')
    m.add(ellipsoid((0, 0, 0.05), (0.09, 0.09, 0.04), seg=16, rings=8), 'base')
    m.add(cylinder((0, 0, 0.05), (0, 0, 1.2 * h), 0.026, seg=10), 'base')
    zs = 1.16 * h
    # 갓: 위가 뚫려 빛이 새어 나오는 모습 (윗면 = 전구빛)
    m.add(cylinder((0, 0, zs), (0, 0, zs + 0.36), 0.3, 0.17, seg=32), lambda c, n: 'glow' if n.z > 0.9 else 'shade')
    m.add(annulus((0, 0, zs - 0.015), 0.27, 0.315, thick=0.04, seg=32), 'trim')
    m.add(ellipsoid((0, 0, zs - 0.02), (0.075, 0.075, 0.08), seg=16, rings=10), 'glow')


def b_plant_pot(M):
    m = M.part('pot')
    m.add(cylinder((0, 0, 0), (0, 0, 0.36), 0.18, 0.24, seg=24), 'pot')
    m.add(annulus((0, 0, 0.33), 0.225, 0.275, thick=0.09, seg=28), 'potDark')
    m.add(cylinder((0, 0, 0.3), (0, 0, 0.39), 0.23, seg=24), 'soil')
    plant = M.part('plant', pivot=(0, 0, 0.38))
    base = V((0, 0, 0.38))
    for k in range(7):
        a = TAU * k / 7 + 0.25
        d, up = V((math.cos(a), math.sin(a), 0)), V((0, 0, 1))
        L = 0.5 + 0.09 * ((k * 5) % 3)
        out = 0.55 + 0.18 * ((k * 3) % 4) / 3
        pts = bezier(base + d * 0.02, base + up * L * 0.55 + d * 0.04, base + up * L * 1.0 + d * L * out * 0.6, base + up * L * 0.82 + d * L * out, 12)
        radii = [0.012 if i < 5 else 0.012 + 0.1 * math.sin(math.pi * (i - 5) / 7) for i in range(13)]
        plant.add(rail(pts, radii, seg=10, flat=0.24, side=d.cross(up)), 'leaf' if k % 3 else 'leafLight')


def b_round_rug(M):
    m = M.part('rug')
    R = 1.3
    m.add(cylinder((0, 0, 0), (0, 0, 0.028), R, seg=64), 'rug')
    m.add(annulus((0, 0, 0.028), R * 0.68, R * 0.8, thick=0.004, seg=64), 'rugAccent')
    m.add(cylinder((0, 0, 0.026), (0, 0, 0.032), R * 0.3, seg=40), 'rugAccent')
    for k in range(8):   # 가운데 띠의 점무늬
        a = TAU * k / 8 + 0.2
        m.add(cylinder((math.cos(a) * R * 0.5, math.sin(a) * R * 0.5, 0.026), (math.cos(a) * R * 0.5, math.sin(a) * R * 0.5, 0.032), 0.07, seg=16), 'rugAccent')
    for k in range(26):   # 물결 테두리
        a = TAU * k / 26
        m.add(ellipsoid((math.cos(a) * R, math.sin(a) * R, 0.016), (0.1, 0.1, 0.017), seg=12, rings=6), 'rugDot')


# ================================================================ 작은 가구
def b_radio(M):
    m = M.part('table')
    side_table(m, top_z=0.5)
    r = M.part('radio')
    W, D, H, z0 = 0.5, 0.24, 0.3, 0.525
    fy = -D / 2
    r.add(box((0, 0, z0 + H / 2), (W, D, H), bevel=0.07), 'radio')
    r.add(box((-0.1, fy - 0.002, z0 + H / 2 - 0.01), (0.22, 0.02, 0.2), bevel=0.02), 'grille')
    for k in range(4):
        r.add(box((-0.1, fy - 0.013, z0 + 0.08 + k * 0.045), (0.17, 0.006, 0.012), bevel=0.003), 'grilleLine')
    r.add(box((0.12, fy - 0.004, z0 + 0.2), (0.15, 0.02, 0.07), bevel=0.012), 'dial')
    r.add(box((0.1, fy - 0.016, z0 + 0.2), (0.008, 0.006, 0.05), bevel=0.002), 'grilleLine')
    for x in (0.08, 0.16):
        r.add(cylinder((x, fy, z0 + 0.09), (x, fy - 0.03, z0 + 0.09), 0.026, seg=14), 'knob')
    top = z0 + H
    handle = bezier((-0.17, 0, top - 0.02), (-0.17, 0, top + 0.12), (0.17, 0, top + 0.12), (0.17, 0, top - 0.02), 12)
    r.add(rail(handle, [0.018] * len(handle), seg=8), 'knob')
    r.add(cylinder((0.2, 0.06, top - 0.02), (0.31, 0.1, top + 0.36), 0.008, seg=6), 'metal')
    r.add(ellipsoid((0.31, 0.1, top + 0.37), (0.018, 0.018, 0.018), seg=10, rings=6), 'metal')


def b_villager_photo(M):
    m = M.part('table')
    side_table(m, top_z=0.5, w=0.5, d=0.42)
    p = M.part('photo')
    T = rot_xyz(x=-0.2)   # 위가 살짝 뒤로 기운다
    base = V((0, 0.02, 0.525))
    at = lambda x, y, z: base + T @ V((x, y, z))
    p.add(box(at(0, 0, 0.22), (0.36, 0.04, 0.44), bevel=0.02, rot=T), 'frame')
    p.add(box(at(0, -0.018, 0.23), (0.28, 0.01, 0.34), bevel=0.004, rot=T), 'photoBg')
    p.add(ellipsoid(at(0, -0.026, 0.12), (0.11, 0.006, 0.04), rot=T, seg=16, rings=6), 'photoFace')   # 어깨
    p.add(ellipsoid(at(0, -0.027, 0.24), (0.09, 0.006, 0.08), rot=T, seg=20, rings=8), 'photoFace')
    for sx in (1, -1):
        p.add(ellipsoid(at(sx * 0.07, -0.026, 0.32), (0.034, 0.006, 0.042), rot=T @ rot_xyz(y=sx * 0.4), seg=12, rings=6), 'photoFace')
        p.add(ellipsoid(at(sx * 0.032, -0.032, 0.25), (0.012, 0.004, 0.014), rot=T, seg=10, rings=6), 'ink')
    p.add(ellipsoid(at(0, -0.032, 0.21), (0.022, 0.004, 0.007), rot=T, seg=10, rings=6), 'ink')
    p.add(box((0, 0.13, 0.66), (0.05, 0.02, 0.3), bevel=0.006, rot=rot_xyz(x=0.42)), 'frame')   # 뒤 받침


def b_festival_photo(M):
    """FU-34 축제 단체 사진 (5차 Z5): 협탁 위 가로 사진틀, 무대 앞에 줄 선 여덟 얼굴 (주민 색)"""
    m = M.part('table')
    side_table(m, top_z=0.46, w=0.8, d=0.44)
    p = M.part('photo')
    T = rot_xyz(x=-0.18)
    base = V((0, 0.02, 0.485))
    at = lambda x, y, z: base + T @ V((x, y, z))
    p.add(box(at(0, 0, 0.2), (0.7, 0.04, 0.4), bevel=0.02, rot=T), 'frame')
    p.add(box(at(0, -0.018, 0.23), (0.6, 0.01, 0.3), bevel=0.004, rot=T), 'photoBg')
    p.add(box(at(0, -0.02, 0.12), (0.6, 0.01, 0.08), bevel=0.003, rot=T), 'stage')
    faces = ('faceA', 'faceB', 'faceC', 'faceD', 'faceE', 'faceF', 'faceG', 'faceH')
    for k, mat in enumerate(faces):
        x = -0.245 + 0.07 * k
        p.add(ellipsoid(at(x, -0.026, 0.2), (0.028, 0.006, 0.03), rot=T, seg=12, rings=6), mat)
        for sx in (1, -1):
            p.add(ellipsoid(at(x + sx * 0.018, -0.026, 0.232), (0.009, 0.005, 0.013), rot=T, seg=8, rings=5), mat)
        p.add(ellipsoid(at(x, -0.031, 0.205), (0.012, 0.003, 0.004), rot=T, seg=8, rings=4), 'ink')
    for k in range(7):   # 위 깃발 줄
        x = -0.24 + 0.08 * k
        p.add(cone(at(x, -0.024, 0.36), at(x, -0.024, 0.33), 0.016, 0.0, seg=4), faces[k])
    p.add(box((0, 0.12, 0.6), (0.06, 0.02, 0.26), bevel=0.006, rot=rot_xyz(x=0.42)), 'frame')


def b_fish_tank(M):
    m = M.part('stand')
    m.add(box((0, 0, 0.24), (0.72, 0.46, 0.48), bevel=0.03), 'wood')
    for sx in (1, -1):
        m.add(box((sx * 0.17, -0.232, 0.24), (0.3, 0.02, 0.36), bevel=0.012), 'woodDark')
        m.add(ellipsoid((sx * 0.045, -0.248, 0.26), (0.018, 0.012, 0.018), seg=10, rings=6), 'wood')
    t = M.part('tank')
    W, D, z0, z1 = 0.66, 0.4, 0.48, 0.98
    t.add(box((0, 0.02, (z0 + z1) / 2 - 0.02), (W - 0.04, D - 0.06, z1 - z0 - 0.1), bevel=0.01), 'tankWater')
    t.add(box((0, 0, z0 + 0.05), (W - 0.03, D - 0.03, 0.06), bevel=0.01), 'gravel')
    glass_frame(t, W, D, z0, z1)
    t.add(box((0, 0, z1 + 0.012), (W + 0.04, D + 0.04, 0.025), bevel=0.008), 'frame')
    fy = -0.165
    for x, hgt, ph in ((-0.2, 0.28, 0.0), (-0.12, 0.2, 1.3), (0.22, 0.24, 2.1)):   # 물풀
        pts = [V((x + 0.025 * math.sin(ph + k * 1.4), fy, z0 + 0.07 + k * hgt / 6)) for k in range(7)]
        t.add(rail(pts, [0.016 * (1 - k / 7) + 0.004 for k in range(7)], seg=8, flat=0.5), 'seaweed')
    fc = V((0.05, fy - 0.005, 0.78))
    t.add(ellipsoid(fc, (0.07, 0.022, 0.045), seg=16, rings=10), 'fish')
    t.add(ellipsoid(fc + V((0.085, 0, 0)), (0.035, 0.012, 0.045), rot=rot_xyz(y=0.0), seg=12, rings=6), 'fish')
    t.add(ellipsoid(fc + V((-0.04, -0.02, 0.012)), (0.009, 0.004, 0.009), seg=8, rings=4), 'frame')
    for k, (x, z, r) in enumerate(((-0.06, 0.66, 0.016), (-0.05, 0.76, 0.012), (-0.07, 0.85, 0.018), (-0.04, 0.91, 0.01))):
        t.add(ellipsoid((x, fy - 0.01, z), (r, r, r), seg=10, rings=6), 'bubble')
    glints(t, -0.2, -D / 2 - 0.01, 0.74)


def b_bug_case(M):
    m = M.part('stand')
    m.add(box((0, 0, 0.25), (0.66, 0.44, 0.5), bevel=0.03), 'wood')
    m.add(box((0, -0.222, 0.25), (0.5, 0.02, 0.34), bevel=0.012), 'woodDark')
    m.add(ellipsoid((0, -0.238, 0.36), (0.02, 0.012, 0.02), seg=10, rings=6), 'wood')
    c = M.part('case')
    W, D, z0, z1 = 0.6, 0.38, 0.5, 0.92
    c.add(box((0, D / 2 - 0.02, (z0 + z1) / 2), (W - 0.02, 0.03, z1 - z0 - 0.02), bevel=0.008), 'caseBack')
    c.add(box((0, 0, z0 + 0.04), (W - 0.02, D - 0.02, 0.07), bevel=0.01), 'soil')
    glass_frame(c, W, D, z0, z1, mat='wood', t=0.036)   # 뚜껑도 유리: 위에서 내려다봐도 안이 보인다
    twig = bezier((-0.25, -0.04, z0 + 0.07), (-0.1, -0.06, z0 + 0.12), (0.05, -0.05, z0 + 0.24), (0.22, -0.03, z0 + 0.3), 10)
    c.add(rail(twig, [0.024 - 0.012 * i / 10 for i in range(11)], seg=8), 'twig')
    fork = bezier(twig[5], twig[5] + V((0.0, -0.01, 0.05)), twig[5] + V((-0.02, -0.01, 0.1)), twig[5] + V((-0.05, -0.01, 0.14)), 6)
    c.add(rail(fork, [0.014 - 0.008 * i / 6 for i in range(7)], seg=6), 'twig')
    for p, a in ((twig[8], 0.6), (fork[-1], -0.5), (twig[2], 2.4)):
        c.add(ellipsoid(V(p) + V((0.03 * math.cos(a), -0.02, 0.03)), (0.06, 0.012, 0.03), rot=rot_xyz(x=-0.3, y=-a), seg=12, rings=6), 'leaf')
    b = V((0.0, -0.06, z0 + 0.25))   # 장수풍뎅이 (나뭇가지 위)
    c.add(ellipsoid(b, (0.085, 0.06, 0.05), rot=rot_xyz(y=-0.45), seg=18, rings=10), 'bug')
    c.add(ellipsoid(b + V((0.075, 0, 0.045)), (0.038, 0.036, 0.03), rot=rot_xyz(y=-0.45), seg=14, rings=8), 'bug')
    horn = bezier(b + V((0.09, 0, 0.06)), b + V((0.125, 0, 0.08)), b + V((0.15, 0, 0.12)), b + V((0.135, 0, 0.16)), 6)
    c.add(rail(horn, [0.015 - 0.009 * i / 6 for i in range(7)], seg=8), 'bug')
    tilt = rot_xyz(y=-0.45)
    c.add(box(b + tilt @ V((-0.012, 0, 0.049)), (0.13, 0.006, 0.006), bevel=0.002, rot=tilt), 'bugShine')   # 겉날개 가운데 줄
    for sy in (1, -1):   # 등 반짝임 두 점
        c.add(ellipsoid(b + tilt @ V((-0.03, sy * 0.022, 0.044)), (0.022, 0.01, 0.006), rot=tilt, seg=10, rings=6), 'bugShine')
    for sy in (1, -1):
        for x in (-0.03, 0.035):
            c.add(capsule(b + V((x, sy * 0.045, -0.02)), b + V((x - 0.015, sy * 0.075, -0.06)), 0.009, seg=6, rings=4), 'bug')
    glints(c, -0.25, -D / 2 - 0.01, 0.74, h=0.16)


def slab(points, axis, thick=0.004):
    """평평한 다각형 판 (points 는 한 평면 위, axis 쪽으로 두께). 자른 과일 속살 면 등."""
    bm = bmesh.new()
    off = V(axis).normalized() * thick
    lo = [bm.verts.new(V(p)) for p in points]
    hi = [bm.verts.new(V(p) + off) for p in points]
    bm.faces.new(lo)
    bm.faces.new(list(reversed(hi)))
    n = len(points)
    for k in range(n):
        j = (k + 1) % n
        bm.faces.new([lo[k], lo[j], hi[j], hi[k]])
    return bm


def b_fruit_chair(M):
    """과일 하나의 앞-위 4분의 1을 잘라낸 의자: 잘린 두 면(앉는 면·등받이)이 속살"""
    m = M.part('chair')
    rx, rz, cz = 0.42, 0.45, 0.45
    zc = 0.5                                   # 앉는 면 높이 (등받이 면은 y = 0)
    bm = ellipsoid((0, 0, cz), (rx, rx, rz), seg=40, rings=24)
    cut = lambda co: co.y < 0 and co.z > zc
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(cut(v.co) for v in f.verts)], context='FACES')
    for v in bm.verts:   # 잘린 가장자리에 걸친 점은 가까운 자른 면 위로
        if cut(v.co):
            if v.co.z - zc < -v.co.y:
                v.co.z = zc
            else:
                v.co.y = 0.0
    m.add(bm, 'fruit')
    k = math.sqrt(1 - ((zc - cz) / rz) ** 2)
    a = rx * k * 0.99
    seat = [V((a * math.cos(t), -a * math.sin(t), zc)) for t in (math.pi * i / 32 for i in range(33))]
    m.add(slab(seat, (0, 0, 1), thick=0.006), 'flesh')
    s0 = math.asin((zc - cz) / rz)
    back = [V((rx * 0.99 * math.cos(t), 0, cz + rz * 0.99 * math.sin(t))) for t in (s0 + (math.pi - 2 * s0) * i / 32 for i in range(33))]
    back = [V((p.x, p.y, max(p.z, zc))) for p in back]
    m.add(slab(back, (0, -1, 0), thick=0.006), 'flesh')
    for i in range(5):   # 앉는 면 가운데 별 모양 씨
        a = TAU * i / 5 + math.pi / 2
        m.add(ellipsoid((math.cos(a) * 0.045, -0.12 + math.sin(a) * 0.045, zc + 0.007), (0.022, 0.011, 0.005), rot=rot_xyz(z=a), seg=10, rings=6), 'seed')
    m.add(cylinder((0, 0.1, cz + rz - 0.02), (0.03, 0.12, cz + rz + 0.12), 0.024, 0.018, seg=8), 'stem')
    m.add(ellipsoid((0.12, 0.13, cz + rz + 0.08), (0.11, 0.045, 0.015), rot=rot_xyz(y=-0.35, z=0.25), seg=14, rings=6), 'leaf')


def b_dino_model(M):
    m = M.part('pedestal')
    m.add(box((0, 0, 0.08), (1.74, 0.9, 0.16), bevel=0.03), 'pedestal')
    m.add(box((0, 0, 0.163), (1.66, 0.82, 0.012), bevel=0.004), 'pedestalTop')
    m.add(box((0, -0.452, 0.08), (0.42, 0.012, 0.09), bevel=0.004), 'plaque')
    for x, z in ((-0.12, 0.66), (0.34, 0.74)):   # 지지대
        m.add(cylinder((x, 0, 0.17), (x, 0, z), 0.014, seg=8), 'metal')
    b = M.part('bones')
    spine = bezier((-0.86, 0, 0.32), (-0.5, 0, 0.62), (-0.25, 0, 0.84), (0.05, 0, 0.84), 10)[:-1] \
        + bezier((0.05, 0, 0.84), (0.32, 0, 0.84), (0.46, 0, 1.05), (0.56, 0, 1.46), 10)
    radii = [0.012 + 0.03 * min(1, i / 9) for i in range(10)] + [0.042 - 0.022 * i / 10 for i in range(11)]
    b.add(rail(spine, radii, seg=10), 'bone')
    for i in range(2, len(spine) - 1, 2):   # 등뼈 마디
        p = V(spine[i])
        b.add(ellipsoid(p + V((0, 0, radii[i] * 0.8)), (radii[i] * 0.8, radii[i] * 0.9, radii[i] * 0.9), seg=10, rings=6), 'boneDark')
    for x in (-0.22, -0.13, -0.04, 0.05, 0.14, 0.23):   # 갈비뼈
        z = 0.84 if x > -0.25 else 0.8
        for sy in (1, -1):
            rib = bezier((x, 0, z), (x, sy * 0.2, z), (x + 0.02, sy * 0.22, z - 0.22), (x + 0.03, sy * 0.1, z - 0.32), 8)
            b.add(rail(rib, [0.016 - 0.007 * k / 8 for k in range(9)], seg=6), 'bone')
    for hx, top in ((-0.3, 0.8), (0.24, 0.82)):   # 엉덩이·어깨뼈 + 다리 넷
        b.add(ellipsoid((hx, 0, top + 0.01), (0.08, 0.16, 0.055), seg=14, rings=8), 'bone')
        for sy in (1, -1):
            leg = [V((hx, sy * 0.13, top)), V((hx - 0.03, sy * 0.17, 0.48)), V((hx + 0.01, sy * 0.17, 0.21))]
            b.add(capsule(leg[0], leg[1], 0.034, seg=10, rings=6), 'bone')
            b.add(capsule(leg[1], leg[2], 0.028, seg=10, rings=6), 'bone')
            b.add(ellipsoid(leg[1], (0.04, 0.04, 0.04), seg=10, rings=6), 'boneDark')
            b.add(ellipsoid(leg[2] + V((0.04, 0, -0.025)), (0.07, 0.045, 0.025), seg=12, rings=6), 'bone')
    head = V(spine[-1]) + V((0.07, 0, 0.04))
    b.add(ellipsoid(head, (0.13, 0.075, 0.065), rot=rot_xyz(y=0.2), seg=18, rings=10), 'bone')
    for sy in (1, -1):
        b.add(ellipsoid(head + V((0.02, sy * 0.06, 0.015)), (0.022, 0.016, 0.02), seg=10, rings=6), 'boneDark')


# ================================================================ 벽·창문 가구 (원점 = 벽면 바닥)
def b_wall_clock(M):
    m = M.part('clock')
    cz, R = 1.55, 0.3
    m.add(cylinder((0, 0, cz), (0, -0.08, cz), R, seg=40), 'wood')
    m.add(annulus((0, -0.08, cz), R * 0.83, R, axis=(0, -1, 0), thick=0.025, seg=40), 'wood')
    m.add(cylinder((0, -0.08, cz), (0, -0.09, cz), R * 0.84, seg=40), 'face')
    for k in range(12):
        a = TAU * k / 12
        big = k % 3 == 0
        m.add(box((math.sin(a) * 0.19, -0.093, cz + math.cos(a) * 0.19), (0.022 if big else 0.014, 0.006, 0.05 if big else 0.028), bevel=0.002, rot=rot_xyz(y=a)), 'tick')
    for sx in (1, -1):   # 위 잎 장식
        m.add(ellipsoid((sx * 0.07, -0.05, cz + R + 0.03), (0.08, 0.03, 0.018), rot=rot_xyz(y=-sx * 0.45), seg=12, rings=6), 'leaf')
    m.add(ellipsoid((0, -0.112, cz), (0.022, 0.01, 0.022), seg=10, rings=6), 'hand')
    # 바늘은 따로 둔다: 게임이 시각에 맞춰 돌린다 (12시 방향이 0, 앞에서 보아 시계 방향)
    hh = M.part('hourHand', pivot=(0, -0.1, cz))
    hh.add(box((0, -0.1, cz + 0.05), (0.032, 0.008, 0.13), bevel=0.004), 'hand')
    mh = M.part('minuteHand', pivot=(0, -0.106, cz))
    mh.add(box((0, -0.106, cz + 0.08), (0.02, 0.008, 0.19), bevel=0.003), 'hand')


def b_picture_frame(M):
    m = M.part('frame')
    cz, W, H, T = 1.5, 0.84, 0.64, 0.07
    for cx, z, sx, sz in ((0, cz + H / 2 - T / 2, W, T), (0, cz - H / 2 + T / 2, W, T), (-W / 2 + T / 2, cz, T, H), (W / 2 - T / 2, cz, T, H)):
        m.add(box((cx, -0.04, z), (sx, 0.06, sz), bevel=0.015), 'frame')
    m.add(box((0, -0.025, cz), (W - T * 1.2, 0.02, H - T * 1.2), bevel=0.003), 'canvasSky')
    m.add(ellipsoid((0.15, -0.037, cz - 0.19), (0.26, 0.004, 0.12), seg=24, rings=8), 'canvasHill2')
    m.add(ellipsoid((-0.12, -0.039, cz - 0.22), (0.28, 0.003, 0.1), seg=24, rings=8), 'canvasHill')
    m.add(ellipsoid((0.19, -0.037, cz + 0.11), (0.055, 0.003, 0.055), seg=18, rings=8), 'canvasSun')
    for x, z, r in ((-0.18, cz + 0.12, 0.05), (-0.12, cz + 0.13, 0.04), (-0.23, cz + 0.11, 0.035)):
        m.add(ellipsoid((x, -0.037, z), (r, 0.003, r * 0.7), seg=14, rings=6), 'canvasCloud')
    nail = V((0, -0.02, cz + H / 2 + 0.16))
    for sx in (1, -1):
        m.add(cylinder((sx * 0.3, -0.03, cz + H / 2 - 0.02), nail, 0.005, seg=6), 'string')
    m.add(ellipsoid(nail, (0.014, 0.014, 0.014), seg=8, rings=6), 'string')


def b_shell_curtain(M):
    m = M.part('curtain')
    top, y = 1.86, -0.07
    m.add(cylinder((-0.56, y, top), (0.56, y, top), 0.022, seg=12), 'rod')
    for sx in (1, -1):
        m.add(ellipsoid((sx * 0.58, y, top), (0.04, 0.04, 0.04), seg=12, rings=8), 'rod')
        m.add(box((sx * 0.5, y / 2, top), (0.03, -y, 0.03), bevel=0.006), 'rod')
    shells = ['shellA', 'shellB', 'shellC']
    for i in range(7):
        x = -0.42 + 0.14 * i
        length = 0.6 + 0.24 * abs(i - 3) / 3        # 가운데가 짧아 물결 모양
        m.add(cylinder((x, y, top), (x, y, top - length), 0.005, seg=6), 'string')
        n = 5 if abs(i - 3) > 1 else 4
        for k in range(n):
            z = top - 0.12 - k * (length - 0.08) / (n - 0.6)
            if k % 2 == 0:
                m.add(scallop((x, y - 0.006, z), 0.045, 0.04, rot=rot_xyz(y=0.15 * (k - 1))), shells[(i + k // 2) % 3])
            else:
                m.add(ellipsoid((x, y, z), (0.017, 0.017, 0.017), seg=10, rings=6), 'bead')


# ================================================================ 5차: 주민 테마 가구 (FU-21 ~ FU-33, 검수 보드 wave5)
def placed(bm, center, R):
    """원점 기준으로 만든 조각을 R 로 돌려 center 에 놓는다"""
    from mathutils import Matrix
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(center)) @ R.to_4x4(), verts=bm.verts)
    return bm


def ring(center, r, tube_r, seg=32, z_wave=None):
    """수평 고리 관 (둘레 줄·테). z_wave(각도) 를 주면 높이가 물결친다"""
    c = V(center)
    pts = [c + V((math.cos(TAU * k / seg) * r, math.sin(TAU * k / seg) * r, z_wave(TAU * k / seg) if z_wave else 0)) for k in range(seg)]
    return toonkit.tube(pts, [tube_r] * seg, seg=8, closed=True)


def wicker(m, r0, r1, H, ribs=12):
    """위가 넓은 등나무 바구니: 몸통 + 엮은 줄 + 세로 살 + 윗테 (윗면 = 속)"""
    m.add(cylinder((0, 0, 0), (0, 0, H), r0, r1, seg=32), lambda c, n: 'basketDark' if n.z > 0.9 else 'basket')
    rad = lambda z: r0 + (r1 - r0) * z / H
    for z in (H * 0.25, H * 0.5, H * 0.75):
        m.add(ring((0, 0, z), rad(z) + 0.004, 0.012), 'basketDark')
    for k in range(ribs):
        a = TAU * k / ribs + 0.13
        d = V((math.cos(a), math.sin(a), 0))
        m.add(cylinder(d * (r0 + 0.004) + V((0, 0, 0.02)), d * (r1 + 0.004) + V((0, 0, H - 0.03)), 0.01, seg=6), 'basketDark')
    m.add(ring((0, 0, H - 0.005), r1, 0.024), 'basketDark')


def petal_flower(m, c, r, petal, center, normal=(0, -0.45, 0.9), n=5, phase=0.0):
    """납작한 꽃 한 송이: 꽃잎 n 장이 normal 쪽을 본다"""
    R = align_z(normal)
    c = V(c)
    for k in range(n):
        a = TAU * k / n + phase
        p = c + R @ V((math.cos(a) * r * 0.75, math.sin(a) * r * 0.75, 0))
        m.add(ellipsoid(p, (r * 0.62, r * 0.42, r * 0.22), rot=R @ rot_xyz(z=a), seg=6, rings=4), petal)
    m.add(ellipsoid(c + R @ V((0, 0, r * 0.12)), (r * 0.4, r * 0.4, r * 0.25), rot=R, seg=6, rings=4), center)


def b_surfboard(M):
    """나무 받침에 비스듬히 기대 세운 보드 (뒤 +Y 쪽으로 기운다)"""
    L, hw = 1.62, 0.25
    R = rot_xyz(x=-0.26)
    base = V((0, -0.2, 0.04))
    at = lambda x, y, z: base + R @ V((x, y, z))
    b = M.part('board')
    bm = ellipsoid((0, 0, 0), (hw, 0.035, L / 2), seg=32, rings=24)
    for v in bm.verts:   # 앞코(위)는 뾰족하게, 꼬리(아래)는 뭉툭하게
        t = v.co.z / (L / 2)
        v.co.x *= (1 - 0.3 * t) if t > 0 else math.sqrt(1 + t * t)
    b.add(placed(bm, at(0, 0, L / 2), R), 'board')
    b.add(placed(ellipsoid((0, 0, 0), (0.055, 0.03, L / 2 * 0.9), seg=16, rings=20), at(0, -0.012, L / 2 - 0.02), R), 'stripe')
    b.add(placed(ellipsoid((0, 0, 0), (0.01, 0.07, 0.09), seg=10, rings=6), at(0, 0.07, 0.3), R), 'fin')
    m = M.part('stand')
    m.add(box((0, -0.18, 0.03), (0.6, 0.3, 0.06), bevel=0.02), 'wood')
    m.add(box((0, -0.31, 0.08), (0.6, 0.05, 0.1), bevel=0.015), 'wood')
    top = at(0, 0.04, 1.15)
    for sx in (1, -1):   # 이젤처럼 뒤로 뻗은 다리 둘 + 가로대
        m.add(cylinder((sx * 0.13, 0.4, 0), (sx * 0.1, top.y, top.z), 0.022, seg=8), 'wood')
    m.add(box((0, 0.33, 0.25), (0.3, 0.035, 0.04), bevel=0.01), 'wood')


def b_ball_basket(M):
    m = M.part('basket')
    H = 0.4
    wicker(m, 0.27, 0.36, H)
    b = M.part('balls')
    red, blue, yellow = V((-0.11, -0.06, H + 0.06)), V((0.13, 0.03, H + 0.05)), V((0.0, 0.15, H + 0.12))
    b.add(ellipsoid(red, (0.15, 0.15, 0.15), seg=24, rings=14), 'ballRed')
    for a in (0.55, -0.55):   # 비치볼 흰 줄 둘
        b.add(ellipsoid(red, (0.153, 0.03, 0.153), rot=rot_xyz(z=a), seg=24, rings=12), 'ballWhite')
    b.add(ellipsoid(blue, (0.14, 0.14, 0.14), seg=24, rings=14), 'ballBlue')
    b.add(ellipsoid(blue, (0.143, 0.143, 0.025), rot=rot_xyz(x=0.5), seg=24, rings=8), 'ballWhite')
    b.add(ellipsoid(yellow, (0.11, 0.11, 0.11), seg=20, rings=12), 'ballYellow')


def b_cushion_bed(M):
    m = M.part('bed')
    S, r = 1.9, 0.2
    m.add(box((0, 0, 0.12), (S, S, 0.24), bevel=0.1), 'cushion')
    m.add(box((0, 0, 0.12), (S + 0.012, S + 0.012, 0.035), bevel=0.012), 'piping')
    m.add(box((0, -0.06, 0.3), (S - 0.36, S - 0.42, 0.16), bevel=0.08), 'cushionTop')
    hy = S / 2 - r
    m.add(capsule((-(S / 2 - r), hy, 0.38), (S / 2 - r, hy, 0.38), r), 'cushion')   # 뒤·옆을 두른 둥근 테
    for sx in (1, -1):
        m.add(capsule((sx * (S / 2 - r), hy, 0.38), (sx * (S / 2 - r), -S / 2 + r + 0.08, 0.32), r * 0.9), 'cushion')
    for ix in (-1, 0, 1):   # 누빔 단추
        for iy in (-1, 0, 1):
            m.add(ellipsoid((ix * 0.4, -0.06 + iy * 0.38, 0.38), (0.035, 0.035, 0.012), seg=10, rings=6), 'button')
    m.add(ellipsoid((-0.36, 0.34, 0.45), (0.3, 0.17, 0.09), rot=rot_xyz(z=0.25), seg=20, rings=10), 'pillow')


def b_bone_cushion(M):
    m = M.part('cushion')
    R0 = 0.42
    m.add(cylinder((0, 0, 0), (0, 0, 0.1), R0, seg=40), 'cushion')
    m.add(ellipsoid((0, 0, 0.1), (R0, R0, 0.07), seg=40, rings=12), 'cushion')
    m.add(ring((0, 0, 0.1), R0 + 0.004, 0.024, seg=40), 'piping')
    dome = lambda x, y: 0.1 + 0.07 * math.sqrt(max(0.0, 1 - (x * x + y * y) / R0 ** 2))
    for x, y, rx in ((0, -0.24, 0.05), (-0.07, -0.31, 0.022), (0, -0.33, 0.022), (0.07, -0.31, 0.022)):   # 앞 발자국
        m.add(ellipsoid((x, y, dome(x, y) - 0.002), (rx, rx * 0.85, 0.01), seg=12, rings=6), 'paw')
    b = M.part('bone')
    T = rot_xyz(z=0.18)
    c = V((0, 0.08, 0.215))
    b.add(capsule(c + T @ V((-0.17, 0, 0)), c + T @ V((0.17, 0, 0)), 0.07, seg=16, rings=10), 'bone')
    for sx in (1, -1):
        for sy in (1, -1):
            b.add(ellipsoid(c + T @ V((sx * 0.21, sy * 0.055, 0)), (0.075, 0.075, 0.07), seg=16, rings=10), 'bone')


def b_flower_shelf(M):
    m = M.part('shelf')
    W, D, H = 1.86, 0.44, 1.2
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * (W / 2 - 0.04), sy * (D / 2 - 0.04)
            m.add(box((x, y, H / 2), (0.07, 0.07, H), bevel=0.015), 'woodDark')
            m.add(ellipsoid((x, y, H + 0.02), (0.045, 0.045, 0.035), seg=10, rings=6), 'woodDark')
    for z in (0.1, 0.64):
        m.add(box((0, 0, z), (W, D, 0.06), bevel=0.015), 'wood')
    for z in (0.42, 1.0):   # 뒤 가로대
        m.add(box((0, D / 2 - 0.04, z), (W - 0.08, 0.04, 0.07), bevel=0.01), 'woodDark')
    f = M.part('flowers')
    for x, z0, bloom in ((-0.43, 0.67, 'bloomA'), (0.02, 0.67, 'bloomB'), (-0.29, 0.13, 'bloomC'), (0.43, 0.13, 'bloomD')):
        f.add(cylinder((x, 0, z0), (x, 0, z0 + 0.2), 0.1, 0.13, seg=20), 'pot')
        f.add(ring((x, 0, z0 + 0.19), 0.135, 0.022, seg=20), 'potRim')
        f.add(cylinder((x, 0, z0 + 0.17), (x, 0, z0 + 0.205), 0.12, seg=20), 'soil')
        for a in (0.6, 2.6, 4.4):
            f.add(ellipsoid((x + math.cos(a) * 0.08, math.sin(a) * 0.06, z0 + 0.26), (0.07, 0.03, 0.014), rot=rot_xyz(y=-0.4, z=a), seg=12, rings=6), 'leaf')
        for k, (dx, dz) in enumerate(((-0.06, 0.3), (0.06, 0.31), (0.0, 0.38))):   # 꽃 세 송이
            f.add(cylinder((x + dx * 0.4, 0, z0 + 0.2), (x + dx, -0.03, z0 + dz), 0.008, seg=6), 'leaf')
            petal_flower(f, (x + dx, -0.04, z0 + dz), 0.055, bloom, 'bloomCenter', phase=k * 0.6)
    # 위 칸 오른쪽 끝의 작은 물뿌리개
    cx, cz = 0.55, 0.67
    f.add(cylinder((cx, 0, cz), (cx, 0, cz + 0.16), 0.085, 0.075, seg=18), 'can')
    f.add(cylinder((cx - 0.06, -0.02, cz + 0.05), (cx - 0.2, -0.04, cz + 0.17), 0.016, 0.012, seg=8), 'can')
    f.add(cylinder((cx - 0.2, -0.04, cz + 0.17), (cx - 0.22, -0.042, cz + 0.185), 0.025, 0.03, seg=10), 'can')
    handle = bezier((cx + 0.06, 0, cz + 0.15), (cx + 0.08, 0, cz + 0.26), (cx - 0.04, 0, cz + 0.26), (cx - 0.04, 0, cz + 0.16), 10)
    f.add(rail(handle, [0.012] * len(handle), seg=6), 'can')


def b_terrarium(M):
    m = M.part('base')
    m.add(box((0, 0, 0.07), (0.7, 0.7, 0.14), bevel=0.03), 'wood')
    m.add(box((0, 0, 0.15), (0.62, 0.62, 0.03), bevel=0.01), 'woodDark')
    R, z0, z1 = 0.29, 0.165, 0.44   # 둥근 벽 아래·위 (위는 반구)
    g = M.part('dome')
    # 유리는 뒤쪽 반만 (앞은 살만 두어 안의 화초가 보이게 — 곤충 상자와 같은 방식)
    wall = cylinder((0, 0, z0), (0, 0, z1), R - 0.008, seg=32)
    bmesh.ops.delete(wall, geom=[f for f in wall.faces if f.calc_center_median().y < 0.01 or abs(f.normal.z) > 0.9], context='FACES')
    g.add(wall, 'glass')
    cap = ellipsoid((0, 0, z1), (R - 0.008,) * 3, seg=32, rings=16)
    bmesh.ops.delete(cap, geom=[f for f in cap.faces if f.calc_center_median().y < 0.01 or f.calc_center_median().z < z1], context='FACES')
    g.add(cap, 'glass')
    for z in (z0 + 0.01, z1):
        g.add(ring((0, 0, z), R, 0.014), 'frame')
    for k in range(3):   # 머리 위로 넘어가는 살 셋
        a = math.pi * k / 3 + 0.3
        d = V((math.cos(a), math.sin(a), 0))
        pts = [d * R + V((0, 0, z0))] + [d * (R * math.cos(t)) + V((0, 0, z1 + R * math.sin(t))) for t in (math.pi * i / 16 for i in range(17))] + [-d * R + V((0, 0, z0))]
        g.add(rail(pts, [0.012] * len(pts), seg=8), 'frame')
    g.add(ellipsoid((0, 0, z1 + R + 0.02), (0.03, 0.03, 0.03), seg=12, rings=8), 'frame')
    p = M.part('plant')
    p.add(ellipsoid((0, 0, 0.165), (0.2, 0.2, 0.04), seg=24, rings=8), 'soil')
    stem = bezier((0, 0, 0.18), (0.02, 0, 0.27), (-0.02, -0.02, 0.34), (0, -0.03, 0.42), 8)
    p.add(rail(stem, [0.013] * len(stem), seg=6), 'stem')
    for sx, z in ((1, 0.25), (-1, 0.31), (1, 0.36)):
        p.add(ellipsoid((sx * 0.07, -0.01, z), (0.075, 0.03, 0.014), rot=rot_xyz(y=-sx * 0.45), seg=12, rings=6), 'leaf')
    petal_flower(p, (0, -0.035, 0.43), 0.07, 'bloom', 'bloomCenter', n=6)


def b_rod_rack(M):
    m = M.part('rack')
    cz = 1.45
    m.add(box((0, -0.035, cz), (0.92, 0.07, 0.24), bevel=0.025), 'plank')
    for x in (-0.38, 0.38):
        m.add(ellipsoid((x, -0.072, cz + 0.06), (0.016, 0.01, 0.016), seg=8, rings=6), 'peg')
    rods = []
    for x, tip_x, reel in ((-0.24, -0.08, True), (0.02, 0.16, False)):   # 손잡이가 위, 낚싯대 끝이 아래로
        m.add(cylinder((x, -0.07, cz + 0.02), (x, -0.15, cz + 0.03), 0.016, seg=8), 'peg')
        top, tip = V((x, -0.16, cz + 0.1)), V((tip_x, -0.12, 0.36))
        d = (tip - top).normalized()
        m.add(ellipsoid(top, (0.03, 0.03, 0.03), seg=10, rings=6), 'reel')
        m.add(cylinder(top, top + d * 0.24, 0.027, 0.024, seg=12), 'grip')
        m.add(cylinder(top + d * 0.24, tip, 0.014, 0.006, seg=8), 'rod')
        for t in (0.45, 0.65, 0.85):   # 줄 고리
            m.add(ring(top + (tip - top) * t + V((0, -0.012, 0)), 0.014, 0.004, seg=10), 'reel')
        if reel:
            c = top + d * 0.32 + V((0, -0.045, 0))
            m.add(cylinder(c - V((0.028, 0, 0)), c + V((0.028, 0, 0)), 0.045, seg=16), 'reel')
            m.add(capsule(c + V((0.03, 0, 0)), c + V((0.04, -0.02, -0.04)), 0.008, seg=6, rings=4), 'grip')
        rods.append(tip)
    # 낚싯줄은 끝에서 늘어졌다가 판자 오른쪽 못에 걸린 찌로 올라간다
    for tip, x, s in ((rods[0], 0.34, 1.0), (rods[1], 0.42, 0.8)):
        peg = V((x, -0.12, cz - 0.08))
        m.add(cylinder((x, -0.07, cz - 0.08), peg, 0.012, seg=6), 'peg')
        bob = peg + V((0, 0, -0.1 - 0.12 * (1 - s) / 0.2))
        line = bezier(tip, tip + V((0.04, -0.01, -0.12)), bob + V((0, 0, -0.42)), bob, 16)
        m.add(rail(line, [0.0035] * len(line), seg=5), 'line')
        m.add(cylinder(bob, peg, 0.0035, seg=5), 'line')
        r = 0.045 * s
        m.add(ellipsoid(bob - V((0, 0, r)), (r, r, r * 1.1), seg=14, rings=10), lambda c, n, z=bob.z - r: 'bobberTop' if c.z > z + 0.01 else 'bobber')


def b_wood_stove(M):
    m = M.part('stove')
    W, D, z0, H = 0.66, 0.52, 0.14, 0.56
    fy, wz = -D / 2, z0 + H * 0.48
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(cylinder((sx * 0.25, sy * 0.18, 0), (sx * 0.25, sy * 0.18, z0 + 0.03), 0.035, 0.045, seg=10), 'iron')
    m.add(box((0, 0, z0 + H / 2), (W, D, H), bevel=0.08), 'iron')
    m.add(box((0, 0, z0 + 0.03), (W + 0.04, D + 0.04, 0.05), bevel=0.02), 'ironLight')
    m.add(box((0, 0, z0 + H + 0.02), (W + 0.06, D + 0.06, 0.05), bevel=0.02), 'ironLight')
    m.add(box((0, fy - 0.01, wz), (0.42, 0.04, 0.3), bevel=0.04), 'ironLight')
    m.add(box((0, fy - 0.022, wz), (0.34, 0.03, 0.22), bevel=0.03), 'glow')   # 불 창: 밤에 빛난다
    m.add(box((0, fy - 0.008, z0 + 0.09), (0.3, 0.02, 0.05), bevel=0.01), 'ironLight')   # 재 서랍
    m.add(capsule((0.25, fy - 0.05, wz + 0.08), (0.25, fy - 0.05, wz - 0.08), 0.016, seg=8, rings=4), 'brass')
    for z in (wz + 0.08, wz - 0.08):
        m.add(cylinder((0.25, fy - 0.01, z), (0.25, fy - 0.05, z), 0.01, seg=6), 'brass')
    for sx in (1, -1):   # 장작 둘 (불꽃 아래)
        m.add(capsule((-0.12, fy - 0.045, wz - 0.085 + 0.01 * sx), (0.12, fy - 0.045, wz - 0.085 - 0.01 * sx), 0.022, seg=8, rings=4), 'bark')
    cx, cy = 0.17, 0.1   # 굴뚝
    m.add(cylinder((cx, cy, z0 + H + 0.04), (cx, cy, 1.6), 0.075, seg=16), 'iron')
    m.add(ring((cx, cy, z0 + H + 0.08), 0.08, 0.016, seg=16), 'ironLight')
    m.add(cylinder((cx, cy, 1.6), (cx, cy, 1.65), 0.1, seg=16), 'ironLight')
    k = V((-0.14, -0.04, z0 + H + 0.045))   # 주전자
    m.add(ellipsoid(k + V((0, 0, 0.08)), (0.11, 0.11, 0.085), seg=20, rings=10), 'kettle')
    m.add(cylinder(k, k + V((0, 0, 0.03)), 0.085, seg=16), 'kettle')
    m.add(cylinder(k + V((-0.08, 0, 0.08)), k + V((-0.17, 0, 0.15)), 0.02, 0.012, seg=8), 'kettle')
    m.add(ellipsoid(k + V((0, 0, 0.17)), (0.022, 0.022, 0.018), seg=10, rings=6), 'brass')
    handle = bezier(k + V((0.06, 0, 0.14)), k + V((0.06, 0, 0.26)), k + V((-0.06, 0, 0.26)), k + V((-0.06, 0, 0.14)), 10)
    m.add(rail(handle, [0.011] * len(handle), seg=6), 'brass')
    flame = M.part('flame', pivot=(0, fy - 0.04, wz - 0.1))
    for x, h, r in ((0, 0.17, 0.07), (-0.085, 0.11, 0.05), (0.085, 0.12, 0.05)):
        flame.add(cone((x, fy - 0.04, wz - 0.1), (x, fy - 0.04, wz - 0.1 + h), r, 0.0, squash=0.35, seg=10), 'flame')
    flame.add(cone((0, fy - 0.05, wz - 0.1), (0, fy - 0.05, wz - 0.01), 0.04, 0.0, squash=0.35, seg=10), 'flameCore')


def b_kitchen_counter(M):
    m = M.part('counter')
    W, D, H = 1.9, 0.72, 0.84
    m.add(box((0, 0.01, 0.06), (W - 0.1, D - 0.1, 0.12), bevel=0.02), 'plinth')
    m.add(box((0, 0, H / 2 + 0.03), (W - 0.04, D - 0.04, H - 0.1), bevel=0.04), 'body')
    m.add(box((0, 0, H), (W + 0.06, D + 0.06, 0.07), bevel=0.02), 'top')
    for sx in (1, -1):
        m.add(box((sx * 0.46, -D / 2 + 0.005, H * 0.47), (0.8, 0.03, 0.56), bevel=0.03), 'door')
        m.add(box((sx * 0.46, -D / 2 - 0.006, H * 0.47), (0.64, 0.012, 0.4), bevel=0.012), 'body')
        m.add(box((sx * 0.46, -D / 2 - 0.012, H * 0.47), (0.58, 0.012, 0.34), bevel=0.01), 'door')
        m.add(ellipsoid((sx * 0.12, -D / 2 - 0.035, H * 0.62), (0.025, 0.02, 0.025), seg=10, rings=6), 'knob')
    t = M.part('things')
    zt = H + 0.035
    px = -0.38
    t.add(cylinder((px, 0.04, zt), (px, 0.04, zt + 0.22), 0.2, seg=28), 'pot')
    t.add(ellipsoid((px, 0.04, zt + 0.22), (0.205, 0.205, 0.045), seg=28, rings=10), 'pot')
    t.add(ellipsoid((px, 0.04, zt + 0.275), (0.03, 0.03, 0.022), seg=10, rings=6), 'knob')
    for sx in (1, -1):
        t.add(capsule((px + sx * 0.19, 0.04, zt + 0.17), (px + sx * 0.25, 0.04, zt + 0.17), 0.022, seg=8, rings=4), 'pot')
    t.add(box((0.45, -0.04, zt + 0.012), (0.44, 0.3, 0.025), bevel=0.01), 'board')
    for x, y, r in ((0.4, -0.06, 0.1), (0.56, 0.02, 0.085)):
        c = V((x, y, zt + 0.025 + r * 0.9))
        t.add(ellipsoid(c, (r, r, r * 0.92), seg=20, rings=12), 'apple')
        t.add(cylinder(c + V((0, 0, r * 0.8)), c + V((0.012, 0, r * 1.25)), 0.01, seg=6), 'stem')
        t.add(ellipsoid(c + V((0.04, 0, r * 1.05)), (0.04, 0.018, 0.008), rot=rot_xyz(y=-0.4), seg=10, rings=6), 'leaf')


def b_fruit_basket(M):
    m = M.part('basket')
    r1, H = 0.33, 0.28
    wicker(m, 0.24, r1, H, ribs=10)
    handle = bezier((-r1 + 0.02, 0, H), (-r1 + 0.02, 0, H + 0.42), (r1 - 0.02, 0, H + 0.42), (r1 - 0.02, 0, H), 16)
    m.add(rail(handle, [0.022] * len(handle), seg=8), 'basketDark')
    m.add(ellipsoid((0, 0, H + 0.005), (r1 + 0.03, r1 + 0.03, 0.03), seg=28, rings=8), 'cloth')
    f = M.part('fruits')
    r = 0.11
    for i, (x, y, z) in enumerate(((-0.14, -0.09, 0.06), (0.13, -0.11, 0.06), (0.14, 0.12, 0.06), (-0.12, 0.13, 0.06), (0.0, -0.05, 0.16))):
        c = V((x, y, H + z))
        f.add(ellipsoid(c, (r, r, r * 0.92), seg=20, rings=12), 'fruit')
        f.add(cylinder(c + V((0, 0, r * 0.8)), c + V((0.012, 0, r * 1.2)), 0.009, seg=6), 'stem')
        if i == 4:
            f.add(ellipsoid(c + V((0.045, 0, r * 1.02)), (0.045, 0.02, 0.008), rot=rot_xyz(y=-0.4), seg=10, rings=6), 'leaf')


def b_umbrella_stand(M):
    m = M.part('stand')
    r, H = 0.22, 0.52
    m.add(cylinder((0, 0, 0), (0, 0, H), r, seg=28), lambda c, n: 'standDark' if n.z > 0.9 else 'stand')
    m.add(ring((0, 0, H - 0.005), r + 0.004, 0.02, seg=28), 'standDark')
    m.add(ring((0, 0, H * 0.7), r + 0.004, 0.01, seg=28), 'standDark')
    m.add(ring((0, 0, 0.02), r + 0.006, 0.022, seg=28), 'standDark')
    for a, z in ((-0.35, 0.22), (0.25, 0.14), (0.05, 0.27), (0.5, 0.25)):   # 앞면 물방울 무늬
        d = V((math.sin(a), -math.cos(a), 0))
        p = d * (r + 0.003) + V((0, 0, z))
        m.add(ellipsoid(p, (0.022, 0.006, 0.03), rot=rot_xyz(z=a), seg=12, rings=6), 'drop')
        m.add(cone(p + V((0, 0, 0.018)), p + V((0, 0, 0.055)) + d * 0.002, 0.016, 0.0, squash=0.3, seg=8), 'drop')
    u = M.part('umbrellas')
    # 손잡이가 위로 나온 빨강·노랑: 접힌 우산 몸이 통 안쪽으로 뾰족하다
    for (bx, by), lean, col, hook in (((-0.07, 0.03), V((-0.05, 0.0, 0)), 'umbRed', 1), ((0.08, -0.04), V((0.05, -0.02, 0)), 'umbYellow', -1)):
        b0 = V((bx, by, 0.06))
        top = b0 + lean + V((0, 0, 0.94))
        d = (top - b0).normalized()
        u.add(cone(b0 + d * 0.5, b0, 0.075, 0.0, seg=12), col)   # 가운데가 불룩한 접힌 몸
        u.add(cone(b0 + d * 0.5, b0 + d * 0.72, 0.075, 0.016, seg=12), col)
        u.add(cylinder(b0 + d * 0.58, b0 + d * 0.61, 0.06, seg=12), 'strap')
        u.add(cylinder(b0 + d * 0.66, top, 0.012, seg=8), 'shaft')
        j = bezier(top, top + V((0, 0, 0.09)), top + V((hook * 0.13, 0, 0.11)), top + V((hook * 0.13, 0, 0.02)), 10)
        u.add(rail(j, [0.02] * len(j), seg=8), col)
    # 접힌 끝이 위로 나온 파랑
    b0, top = V((0.0, 0.1, 0.1)), V((0.03, 0.12, 1.06))
    d = (top - b0).normalized()
    u.add(cylinder(b0, b0 + d * 0.5, 0.012, seg=8), 'shaft')
    u.add(cone(b0 + d * 0.62, b0 + d * 0.42, 0.075, 0.016, seg=12), 'umbBlue')
    u.add(cone(b0 + d * 0.62, top, 0.075, 0.0, seg=12), 'umbBlue')
    u.add(cylinder(b0 + d * 0.7, b0 + d * 0.73, 0.06, seg=12), 'strap')
    u.add(cylinder(top - d * 0.01, top + d * 0.05, 0.008, seg=6), 'tip')


def b_lotus_chair(M):
    m = M.part('chair')
    m.add(cylinder((0, 0, 0), (0, 0, 0.06), 0.26, 0.24, seg=24), 'stem')
    m.add(cylinder((0, 0, 0.05), (0, 0, 0.38), 0.12, 0.09, seg=16), 'stem')
    R0, cz = 0.45, 0.4
    leaf = ellipsoid((0, 0, cz), (R0, R0, 0.07), seg=40, rings=14)
    for v in leaf.verts:   # 가장자리가 살짝 말려 올라가고 물결친다
        d = math.hypot(v.co.x, v.co.y) / R0
        v.co.z += 0.06 * d * d + 0.012 * math.sin(6 * math.atan2(v.co.y, v.co.x)) * d ** 4
    m.add(leaf, 'leaf')
    top = lambda d: cz + 0.07 * math.sqrt(max(0.0, 1 - d * d)) + 0.06 * d * d + 0.004
    for k in range(7):   # 잎맥 (첫 줄은 연잎 홈)
        a = TAU * k / 7 - 0.2
        pts = [V((math.cos(a) * R0 * t, math.sin(a) * R0 * t, top(t))) for t in (0.04 + 0.86 * i / 8 for i in range(9))]
        m.add(rail(pts, [0.012 if k == 0 else 0.007] * len(pts), seg=6, flat=0.35, side=(-math.sin(a), math.cos(a), 0)), 'leafVein')
    m.add(ellipsoid((-0.16, -0.12, top(0.44) + 0.012), (0.035, 0.035, 0.022), seg=12, rings=8), 'dew')
    f = M.part('lotus')
    c = V((0.2, 0.22, top(0.66) + 0.01))
    for layer, (n, tilt, L, mat, ph) in enumerate(((7, 1.05, 0.11, 'lotus', 0.0), (5, 0.55, 0.09, 'lotusDeep', 0.4))):
        for k in range(n):
            a = TAU * k / n + ph
            Rp = rot_xyz(z=a) @ rot_xyz(y=tilt)
            f.add(ellipsoid(c + Rp @ V((0, 0, L * 0.85)), (0.055 - layer * 0.01, 0.028, L), rot=Rp, seg=12, rings=8), mat)
    f.add(ellipsoid(c + V((0, 0, 0.04)), (0.045, 0.045, 0.03), seg=12, rings=8), 'center')


def b_birthday_cake(M):
    m = M.part('cake')
    m.add(cylinder((0, 0, 0), (0, 0, 0.04), 0.2, 0.17, seg=24), 'stand')
    m.add(cylinder((0, 0, 0.04), (0, 0, 0.12), 0.07, 0.06, seg=16), 'stand')
    m.add(cylinder((0, 0, 0.12), (0, 0, 0.16), 0.43, 0.44, seg=40), 'plate')
    m.add(cylinder((0, 0, 0.16), (0, 0, 0.42), 0.36, seg=40), 'cream')
    m.add(ring((0, 0, 0.36), 0.364, 0.016, seg=48, z_wave=lambda a: 0.025 * math.sin(8 * a)), 'icing')
    m.add(cylinder((0, 0, 0.42), (0, 0, 0.62), 0.24, seg=36), 'pink')
    for k in range(16):   # 아래 단 윗가장자리 크림 방울
        a = TAU * k / 16
        m.add(ellipsoid((math.cos(a) * 0.33, math.sin(a) * 0.33, 0.425), (0.03, 0.03, 0.025), seg=10, rings=6), 'pink')
    for k in range(12):
        a = TAU * k / 12 + 0.2
        m.add(ellipsoid((math.cos(a) * 0.22, math.sin(a) * 0.22, 0.625), (0.026, 0.026, 0.022), seg=10, rings=6), 'cream')
    for a in (0.4, 2.0, 3.6, 5.1):   # 두 단 사이 딸기
        m.add(ellipsoid((math.cos(a) * 0.29, math.sin(a) * 0.29, 0.46), (0.035, 0.035, 0.04), seg=12, rings=8), 'berry')
    flame = M.part('flame', pivot=(0, 0, 0.8))
    for x, h in ((-0.1, 0.15), (0.0, 0.19), (0.1, 0.15)):
        top = 0.62 + h
        m.add(cylinder((x, 0, 0.6), (x, 0, top), 0.018, seg=10), 'candle')
        m.add(cylinder((x, 0, top), (x, 0, top + 0.02), 0.003, seg=4), 'wick')
        for mat, r, dz in (('flame', 0.024, 0.045), ('flameCore', 0.012, 0.035)):
            bm = ellipsoid((x, -0.004 if mat == 'flameCore' else 0, top + dz), (r, r, r * 1.9), seg=10, rings=8)
            for v in bm.verts:   # 물방울 모양: 위로 갈수록 가늘게
                t = (v.co.z - (top + dz)) / (r * 1.9)
                if t > 0:
                    v.co.x = x + (v.co.x - x) * (1 - 0.75 * t)
                    v.co.y *= 1 - 0.75 * t
            flame.add(bm, mat)


# ================================================================ 상점·박물관 붙박이 (실내 검수 보드 interiors, FU-35–42 · assets/furniture/fixtures)
# 게임이 자리를 정해 그 위에 물건을 올린다: 진열 받침 윗면 0.18 · 도구 받침 0.12 · 씨앗 진열대 0.6 · 화석 받침 0.55 (assets/interior/places/*.json)
def b_display_stand(M):
    """FU-35 진열 받침 (2×2): 낮은 나무 단 + 앞 널 무늬 + 값표. 윗면 0.18 에 오늘의 가구가 놓인다"""
    m = M.part('stand')
    W = 1.86
    m.add(box((0, 0, 0.03), (W - 0.1, W - 0.1, 0.06), bevel=0.012), 'woodDark')
    m.add(box((0, 0, 0.1), (W, W, 0.1), bevel=0.03), 'wood')
    m.add(box((0, 0, 0.165), (W + 0.04, W + 0.04, 0.03), bevel=0.012), 'top')
    for k in range(-3, 4):   # 앞 널 무늬
        m.add(box((k * 0.25, -W / 2 - 0.004, 0.1), (0.018, 0.01, 0.07), bevel=0.003), 'woodDark')
    t = M.part('tag')
    x, y = W / 2 - 0.16, -W / 2 + 0.12
    t.add(cylinder((x, y, 0.18), (x, y, 0.36), 0.012, seg=8), 'woodDark')
    t.add(box((x, y - 0.01, 0.42), (0.22, 0.02, 0.13), bevel=0.01), 'tag')
    t.add(ellipsoid((x - 0.05, y - 0.024, 0.41), (0.028, 0.01, 0.034), seg=10, rings=6), 'acorn')
    t.add(ellipsoid((x - 0.05, y - 0.024, 0.44), (0.032, 0.012, 0.016), seg=10, rings=6), 'acornCap')
    for k in range(2):
        t.add(box((x + 0.04, y - 0.022, 0.44 - k * 0.04), (0.08, 0.004, 0.012), bevel=0.002), 'woodDark')


def b_clothes_rack(M):
    """FU-54 옷 진열대 (2×1, 11차 D102-A): 낮은 나무 단(윗면 0.14 — 모자·신발) + 양쪽 기둥 + 가로대(1.12 — 윗옷 걸기) + 옷걸이 둘 + 값표"""
    m = M.part('rack')
    W, D = 1.86, 0.84
    m.add(box((0, 0, 0.03), (W - 0.08, D - 0.08, 0.06), bevel=0.012), 'woodDark')
    m.add(box((0, 0, 0.1), (W, D, 0.08), bevel=0.025), 'wood')
    for sx in (1, -1):
        m.add(box((sx * (W / 2 - 0.07), 0.12, 0.66), (0.07, 0.07, 1.04), bevel=0.012), 'wood')
        m.add(box((sx * (W / 2 - 0.07), 0.12, 1.2), (0.11, 0.11, 0.05), bevel=0.012), 'woodDark')
    m.add(cylinder((-W / 2 + 0.07, 0.12, 1.12), (W / 2 - 0.07, 0.12, 1.12), 0.022, seg=12), 'brass')
    for x in (-0.45, 0.45):   # 옷걸이 (윗옷이 여기 걸린다)
        m.add(cylinder((x, 0.12, 1.12), (x, 0.12, 1.06), 0.008, seg=6), 'brass')
        m.add(cylinder((x - 0.17, 0.12, 0.98), (x, 0.12, 1.06), 0.009, seg=6), 'hanger')
        m.add(cylinder((x + 0.17, 0.12, 0.98), (x, 0.12, 1.06), 0.009, seg=6), 'hanger')
        m.add(cylinder((x - 0.17, 0.12, 0.98), (x + 0.17, 0.12, 0.98), 0.008, seg=6), 'hanger')
    t = M.part('tag')
    x, y = W / 2 - 0.2, -D / 2 + 0.08
    t.add(cylinder((x, y, 0.14), (x, y, 0.3), 0.012, seg=8), 'woodDark')
    t.add(box((x, y - 0.01, 0.36), (0.22, 0.02, 0.13), bevel=0.01), 'tag')
    t.add(ellipsoid((x - 0.05, y - 0.024, 0.35), (0.028, 0.01, 0.034), seg=10, rings=6), 'acorn')
    t.add(ellipsoid((x - 0.05, y - 0.024, 0.38), (0.032, 0.012, 0.016), seg=10, rings=6), 'acornCap')


def counter_body(M, W, D, H, body, top, trim):
    """계산대·안내대 몸통: 아래 받침 · 몸통 · 상판 · 앞 널 두 장"""
    m = M.part('counter')
    m.add(box((0, 0.01, 0.05), (W - 0.08, D - 0.08, 0.1), bevel=0.02), trim)
    m.add(box((0, 0, H / 2 + 0.02), (W - 0.04, D - 0.04, H - 0.08), bevel=0.04), body)
    m.add(box((0, 0, H), (W + 0.08, D + 0.08, 0.06), bevel=0.02), top)
    for sx in (1, -1):
        m.add(box((sx * 0.5, -D / 2, H * 0.48), (0.78, 0.02, H * 0.62), bevel=0.02), trim)
        m.add(box((sx * 0.5, -D / 2 - 0.008, H * 0.48), (0.68, 0.012, H * 0.5), bevel=0.012), body)
    return m


def desk_bell(t, x, zt, base):
    t.add(cylinder((x, 0, zt), (x, 0, zt + 0.02), 0.06, seg=16), base)
    t.add(ellipsoid((x, 0, zt + 0.02), (0.05, 0.05, 0.05), seg=16, rings=8), 'brass')
    t.add(ellipsoid((x, 0, zt + 0.075), (0.012, 0.012, 0.012), seg=8, rings=4), 'brass')


def b_shop_counter(M):
    """FU-36 계산대 (2×1, 높이 0.6): 밤톨(키 0.8)이 뒤에서 보이게 낮다. 앞에 도토리 패, 위에 도토리 저울·장부·종"""
    W, D, H = 1.9, 0.7, 0.58
    m = counter_body(M, W, D, H, 'body', 'top', 'trim')
    m.add(ellipsoid((0, -D / 2 - 0.03, H * 0.5), (0.13, 0.03, 0.13), seg=20, rings=10), 'plaque')
    m.add(ellipsoid((0, -D / 2 - 0.05, H * 0.46), (0.06, 0.02, 0.07), seg=14, rings=8), 'acorn')
    m.add(ellipsoid((0, -D / 2 - 0.05, H * 0.53), (0.07, 0.022, 0.035), seg=14, rings=8), 'acornCap')
    t = M.part('things')
    zt = H + 0.03
    sx = -0.55   # 저울: 받침 · 기둥 · 가로대 · 접시 둘 (한쪽에 도토리)
    t.add(cylinder((sx, 0, zt), (sx, 0, zt + 0.03), 0.09, seg=16), 'brass')
    t.add(cylinder((sx, 0, zt + 0.03), (sx, 0, zt + 0.26), 0.012, seg=8), 'brass')
    t.add(box((sx, 0, zt + 0.26), (0.34, 0.02, 0.016), bevel=0.004), 'brass')
    for k in (1, -1):
        pz = zt + 0.12 + 0.02 * k
        t.add(cylinder((sx + k * 0.16, 0, pz), (sx + k * 0.16, 0, pz + 0.01), 0.07, seg=16), 'brass')
        for a in range(3):
            ang = a * TAU / 3
            t.add(cylinder((sx + k * 0.16, 0, zt + 0.26), (sx + k * 0.16 + 0.06 * math.cos(ang), 0.06 * math.sin(ang), pz), 0.003, seg=4), 'brass')
    t.add(ellipsoid((sx + 0.16, 0, zt + 0.17), (0.03, 0.03, 0.036), seg=10, rings=6), 'acorn')
    t.add(ellipsoid((sx + 0.16, 0, zt + 0.2), (0.034, 0.034, 0.016), seg=10, rings=6), 'acornCap')
    t.add(box((0.15, 0.02, zt + 0.02), (0.36, 0.26, 0.04), bevel=0.01, rot=rot_xyz(z=0.12)), 'book')   # 장부
    t.add(box((0.15, 0.02, zt + 0.042), (0.33, 0.23, 0.006), bevel=0.002, rot=rot_xyz(z=0.12)), 'paper')
    desk_bell(t, 0.62, zt, 'trim')


def b_museum_desk(M):
    """FU-37 안내대 (2×1, 높이 0.6): 돌빛 몸통 · 양 끝 기둥, 앞에 소용돌이 패(박물관 지붕 무늬), 위에 펼친 방명록·펜·종"""
    W, D, H = 1.9, 0.7, 0.6
    m = counter_body(M, W, D, H, 'stone', 'stoneTop', 'trim')
    for k in (-0.88, 0.88):
        m.add(box((k, -D / 2 + 0.01, H / 2), (0.1, 0.06, H - 0.04), bevel=0.02), 'stoneTop')
    m.add(cylinder((0, -D / 2 - 0.005, H * 0.5), (0, -D / 2 - 0.035, H * 0.5), 0.13, seg=24), 'plaque')
    for r0, r1 in ((0.03, 0.05), (0.075, 0.095)):
        m.add(annulus((0, -D / 2 - 0.036, H * 0.5), r0, r1, axis=(0, -1, 0), thick=0.006, seg=24), 'emblem')
    t = M.part('things')
    zt = H + 0.03
    t.add(box((-0.1, 0, zt + 0.006), (0.54, 0.33, 0.014), bevel=0.004), 'book')
    for k in (1, -1):   # 펼친 장 (가운데로 살짝 들림)
        t.add(box((-0.1 + k * 0.13, 0, zt + 0.022), (0.25, 0.3, 0.012), bevel=0.004, rot=rot_xyz(y=-k * 0.1)), 'paper')
    t.add(cylinder((0.05, -0.08, zt + 0.035), (0.13, 0.06, zt + 0.045), 0.008, seg=6), 'trim')   # 펜
    desk_bell(t, 0.6, zt, 'trim')


def b_fossil_pedestal(M):
    """FU-38 화석 받침 (1×1, 높이 0.55): 돌 받침 · 기둥(세로 홈) · 윗판 + 앞 놋쇠 이름판. 윗면 0.55 에 기증한 화석"""
    m = M.part('pedestal')
    m.add(box((0, 0, 0.04), (0.66, 0.66, 0.08), bevel=0.02), 'stoneDark')
    m.add(box((0, 0, 0.1), (0.58, 0.58, 0.04), bevel=0.012), 'stone')
    m.add(box((0, 0, 0.31), (0.46, 0.46, 0.38), bevel=0.03), 'stone')
    for k in (-1, 0, 1):
        m.add(box((k * 0.12, -0.232, 0.31), (0.03, 0.006, 0.3), bevel=0.003), 'stoneDark')
    m.add(box((0, 0, 0.525), (0.6, 0.6, 0.05), bevel=0.016), 'stoneTop')
    m.add(box((0, -0.305, 0.42), (0.22, 0.02, 0.07), bevel=0.008, rot=rot_xyz(x=0.35)), 'brass')


def b_tool_stand(M):
    """FU-39 도구 받침 (1×3): 낮은 판 (윗면 0.12) + 벽 쪽(+X) 기둥·가로대·못. 도구 다섯이 그 앞에 세워진다"""
    m = M.part('stand')
    W, D = 0.84, 2.86
    m.add(box((0, 0, 0.04), (W - 0.06, D - 0.06, 0.08), bevel=0.012), 'woodDark')
    m.add(box((0, 0, 0.1), (W, D, 0.04), bevel=0.012), 'wood')
    for y in (-D / 2 + 0.12, 0, D / 2 - 0.12):
        m.add(box((W / 2 - 0.08, y, 0.37), (0.06, 0.06, 0.5), bevel=0.01), 'wood')
    for z in (0.36, 0.58):
        m.add(box((W / 2 - 0.08, 0, z), (0.05, D - 0.14, 0.05), bevel=0.01), 'woodDark')
    for k in range(4):   # 도구 사이 못
        y = -1.1 + k * 0.55 + 0.27
        m.add(cylinder((W / 2 - 0.11, y, 0.58), (W / 2 - 0.2, y, 0.6), 0.012, seg=6), 'brass')


def b_seed_shelf(M):
    """FU-40 씨앗 진열대 (1×2): 작은 탁자 (윗면 0.6) + 아래 선반 꽃씨 봉투 상자 셋 + 앞 꽃 팻말"""
    m = M.part('shelf')
    W, D, H = 0.84, 1.86, 0.6
    m.add(box((0, 0, H - 0.025), (W, D, 0.05), bevel=0.015), 'top')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - 0.06), sy * (D / 2 - 0.06), (H - 0.05) / 2), (0.06, 0.06, H - 0.05), bevel=0.012), 'woodDark')
    m.add(box((0, 0, 0.18), (W - 0.1, D - 0.1, 0.03), bevel=0.01), 'wood')
    for k, c in enumerate(('packRed', 'packYellow', 'packPink')):
        y = -0.55 + k * 0.55
        m.add(box((0, y, 0.24), (0.5, 0.42, 0.09), bevel=0.012), 'wood')
        for j in range(3):
            m.add(box((-0.12 + j * 0.12, y, 0.33), (0.1, 0.02, 0.13), bevel=0.006, rot=rot_xyz(x=-0.25)), c)
    s = M.part('sign')
    s.add(cylinder((0, -D / 2 + 0.08, H), (0, -D / 2 + 0.08, H + 0.22), 0.012, seg=8), 'woodDark')
    s.add(box((0, -D / 2 + 0.07, H + 0.3), (0.26, 0.02, 0.16), bevel=0.012), 'tag')
    petal_flower(s, (0, -D / 2 + 0.055, H + 0.3), 0.05, 'packPink', 'packYellow', normal=(0, -1, 0.0), n=5)


def long_case(M, W, D, H, posts):
    """긴 유리 상자 틀: 받침 · 모서리·중간 기둥 · 위아래 테두리 · 위 가로 살 (뚜껑으로 덮지 않는다 — 위에서 보는 카메라에 안이 보이게) · 앞 이름판"""
    m = M.part('frame')
    m.add(box((0, 0, 0.05), (W, D, 0.1), bevel=0.02), 'frame')
    t = 0.04
    for sx in (1, -1):
        for y in posts:
            m.add(box((sx * W / 2, y, (H + 0.1) / 2), (t, t, H - 0.1), bevel=0.008), 'frame')
        for z in (0.1 + t / 2, H - t / 2):
            m.add(box((sx * W / 2, 0, z), (t, D + t, t), bevel=0.008), 'frame')
    for sy in (1, -1):
        for z in (0.1 + t / 2, H - t / 2):
            m.add(box((0, sy * D / 2, z), (W + t, t, t), bevel=0.008), 'frame')
    for y in posts[1:-1]:
        m.add(box((0, y, H - t / 2), (W, t * 0.8, t * 0.8), bevel=0.006), 'frame')
    m.add(box((0, -D / 2 - 0.03, 0.06), (0.3, 0.02, 0.06), bevel=0.006), 'brass')
    return m


def b_long_tank(M):
    """FU-41 긴 수조 (1.38×5.95, 높이 1.5): 틀 · 자갈 · 물(반투명) · 물풀 · 돌 · 거품. 물고기는 게임이 넣는다 (층 0.45 · 0.95)"""
    W, D, H = 1.38, 5.95, 1.5
    long_case(M, W, D, H, [-D / 2, -D / 6, D / 6, D / 2])
    w = M.part('water')
    w.add(box((0, 0, 0.13), (W - 0.06, D - 0.06, 0.05), bevel=0.01), 'gravel')
    w.add(box((0, 0, 0.15 + (H - 0.35) / 2), (W - 0.08, D - 0.08, H - 0.35), bevel=0.01), 'tankWater')
    d = M.part('deco')
    rnd = random.Random(7)
    for k in range(9):   # 물풀: 벽 쪽(-X)에 줄지어
        y = -D / 2 + 0.35 + k * (D - 0.7) / 8
        x = -W / 2 + 0.16 + rnd.uniform(-0.04, 0.06)
        hgt, ph = rnd.uniform(0.35, 0.6), rnd.uniform(0, TAU)
        pts = [V((x + 0.04 * math.sin(ph + i * 1.3), y, 0.15 + i * hgt / 6)) for i in range(7)]
        d.add(rail(pts, [0.022 * (1 - i / 7) + 0.006 for i in range(7)], seg=8, flat=0.5), 'seaweed')
    for k in range(6):
        y = -D / 2 + 0.6 + k * (D - 1.2) / 5
        d.add(ellipsoid((rnd.uniform(-0.3, 0.3), y, 0.17), (rnd.uniform(0.08, 0.13), rnd.uniform(0.07, 0.11), 0.06), seg=14, rings=8), 'rock')
    for k in range(5):
        d.add(ellipsoid((W / 2 - 0.25, -D / 2 + 0.5 + k * 0.14, 0.5 + k * 0.17), (0.018 + 0.004 * k,) * 3, seg=8, rings=5), 'bubble')


def b_long_terrarium(M):
    """FU-42 곤충 유리 상자 (1.38×5.95, 높이 1.5): 틀 · 흙 · 이끼 · 위층 유리 선반(0.8) · 잔가지 · 잎. 곤충은 게임이 넣는다 (층 0.16 · 0.86)"""
    W, D, H = 1.38, 5.95, 1.5
    long_case(M, W, D, H, [-D / 2, -D / 6, D / 6, D / 2])
    g = M.part('ground')
    g.add(box((0, 0, 0.115), (W - 0.06, D - 0.06, 0.03), bevel=0.008), 'soil')
    g.add(box((0, 0, 0.145), (W - 0.08, D - 0.08, 0.03), bevel=0.01), 'moss')
    g.add(box((0, 0, 0.8), (W - 0.06, D - 0.06, 0.025), bevel=0.006), 'caseGlass')
    d = M.part('deco')
    rnd = random.Random(11)
    for k in range(6):   # 벽 쪽(+X) 잔가지 + 잎
        y = -D / 2 + 0.45 + k * (D - 0.9) / 5
        a = V((W / 2 - 0.14, y, 0.16))
        b = a + V((-0.18, rnd.uniform(-0.15, 0.15), rnd.uniform(0.35, 0.55)))
        d.add(rail(bezier(a, a + V((0, 0, 0.2)), b + V((0.06, 0, -0.1)), b, 8), [0.026 - 0.016 * i / 8 for i in range(9)], seg=6), 'twig')
        d.add(ellipsoid(b + V((-0.04, 0, 0.02)), (0.07, 0.02, 0.035), rot=rot_xyz(y=0.5), seg=10, rings=6), 'leafDark')
    for k in range(8):   # 바닥 낙엽
        d.add(ellipsoid((rnd.uniform(-0.45, 0.35), -D / 2 + 0.3 + k * (D - 0.6) / 7, 0.165), (0.07, 0.05, 0.012), rot=rot_xyz(z=rnd.uniform(0, TAU)), seg=10, rings=4), 'leafDark')


def b_cherry_lamp(M):
    """FU-43 벚꽃 등 (8차 봄 꽃놀이 보상): 나무 받침·가는 기둥 위에 활짝 벌어진 꽃잎 다섯 장, 가운데 둥근 불빛이 보인다. 밤엔 불빛이 켜진다."""
    h = P.get('height', 1)
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.06), 0.18, 0.16, seg=20), 'base')
    m.add(cylinder((0, 0, 0.06), (0, 0, 0.6 * h), 0.025, seg=10), 'base')
    zc = 0.68 * h
    m.add(cone((0, 0, zc - 0.1), (0, 0, zc - 0.02), 0.03, 0.09, seg=16), 'base')   # 꽃받침
    for k in range(5):   # 바깥으로 벌어진 꽃잎 (끝이 위로)
        a = TAU * k / 5
        d = V((math.cos(a), math.sin(a), 0))
        m.add(ellipsoid(V((0, 0, zc + 0.05)) + d * 0.13, (0.15, 0.085, 0.022), rot=rot_xyz(y=-0.55, z=a), seg=18, rings=8), 'petal')
    m.add(ellipsoid((0, 0, zc + 0.09), (0.1, 0.1, 0.09), seg=20, rings=12), 'glow', outline=False)
    for k in range(5):   # 꽃술
        a = TAU * k / 5 + 0.6
        m.add(ellipsoid((math.cos(a) * 0.05, math.sin(a) * 0.05, zc + 0.19), (0.016, 0.016, 0.016), seg=8, rings=5), 'base', outline=False)


def b_wind_chime(M):
    """FU-44 여름밤 풍경 (8차 여름 불꽃놀이 보상): 벽에서 나온 작은 나무 팔에 매단 유리 종. 종에 붉은 금붕어 무늬, 아래로 소원 종이 한 장.
    종·추·종이는 'chime' 한 덩어리라 sway 로 함께 흔들린다."""
    m = M.part('bracket')
    zt = 1.72
    m.add(box((0, -0.03, zt + 0.02), (0.1, 0.06, 0.12), bevel=0.015), 'wood')
    m.add(box((0, -0.16, zt + 0.06), (0.04, 0.26, 0.035), bevel=0.008), 'wood')
    ch = M.part('chime', pivot=(0, -0.27, zt + 0.05))
    ch.add(cylinder((0, -0.27, zt + 0.05), (0, -0.27, zt - 0.02), 0.004, seg=6), 'string', outline=False)
    ch.add(ellipsoid((0, -0.27, zt - 0.1), (0.11, 0.11, 0.1), seg=24, rings=12), lambda c, n: 'glass' if c.z > zt - 0.105 else 'glassRim')
    for sx in (1, -1):   # 금붕어 무늬 둘
        ch.add(ellipsoid((sx * 0.05, -0.37, zt - 0.08), (0.03, 0.012, 0.018), rot=rot_xyz(y=sx * 0.3, z=sx * 0.4), seg=10, rings=6), 'mark', outline=False)
    ch.add(cylinder((0, -0.27, zt - 0.12), (0, -0.27, zt - 0.32), 0.003, seg=6), 'string', outline=False)
    ch.add(ellipsoid((0, -0.27, zt - 0.2), (0.022, 0.022, 0.018), seg=10, rings=6), 'glassRim')
    ch.add(box((0, -0.27, zt - 0.42), (0.08, 0.006, 0.2), bevel=0.003), 'paper')


def b_harvest_basket(M):
    """FU-45 수확 바구니 (8차 가을 수확 잔치 보상): 손잡이 달린 엮은 바구니에 호박·사과·버섯이 수북이. 앞에 단풍잎 하나."""
    m = M.part('basket')
    m.add(cylinder((0, 0, 0), (0, 0, 0.3), 0.26, 0.34, seg=28), 'weave')
    for z in (0.06, 0.15, 0.24):
        m.add(cylinder((0, 0, z), (0, 0, z + 0.025), 0.27 + z * 0.27, seg=28), 'weaveDark')
    m.add(tube([V((math.cos(TAU * i / 28) * 0.345, math.sin(TAU * i / 28) * 0.345, 0.3)) for i in range(28)], [0.03] * 28, seg=8, closed=True), 'weaveDark')
    m.add(cylinder((0, 0, 0.26), (0, 0, 0.28), 0.33, seg=28), 'weaveDark')   # 담긴 것 밑 (바구니 속)
    m.add(tube([V((-0.3, 0, 0.3)), V((-0.22, 0, 0.62)), V((0.22, 0, 0.62)), V((0.3, 0, 0.3))], [0.025] * 4, seg=8), 'weaveDark')
    m.add(ellipsoid((-0.08, 0.04, 0.38), (0.17, 0.17, 0.13), seg=20, rings=12), 'pumpkin')
    for k in range(6):
        a = TAU * k / 6
        m.add(ellipsoid((-0.08 + math.cos(a) * 0.1, 0.04 + math.sin(a) * 0.1, 0.38), (0.1, 0.1, 0.12), rot=rot_xyz(z=a), seg=12, rings=8), 'pumpkin')
    m.add(cylinder((-0.08, 0.04, 0.5), (-0.06, 0.04, 0.57), 0.02, seg=8), 'stem')
    m.add(ellipsoid((0.15, -0.1, 0.38), (0.09, 0.09, 0.085), seg=16, rings=10), 'apple')
    m.add(cylinder((0.16, 0.13, 0.33), (0.16, 0.13, 0.4), 0.025, seg=8), 'shroomStem')
    m.add(ellipsoid((0.16, 0.13, 0.42), (0.08, 0.08, 0.045), seg=14, rings=8), 'shroomCap')
    m.add(ellipsoid((0.05, -0.3, 0.2), (0.07, 0.012, 0.06), rot=rot_xyz(y=0.3), seg=10, rings=5), 'leaf', outline=False)


def b_snowman_lamp(M):
    """FU-46 눈사람 등 (8차 겨울 눈사람 날 보상): 눈사람 셋을 만든 날 두부가 주는 작은 등. 반투명 눈 몸 안에 불빛, 털모자·목도리. 밤엔 몸이 빛난다."""
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.05), 0.2, 0.19, seg=24), 'base')
    m.add(ellipsoid((0, 0, 0.22), (0.19, 0.19, 0.18), seg=24, rings=14), 'glow', outline=False)
    m.add(ellipsoid((0, 0, 0.47), (0.13, 0.13, 0.12), seg=22, rings=12), 'snow')
    for sx in (1, -1):
        m.add(ellipsoid((sx * 0.045, -0.115, 0.5), (0.016, 0.01, 0.018), seg=8, rings=5), 'coal', outline=False)
    m.add(cone(V((0, -0.12, 0.47)), V((0.01, -0.22, 0.46)), 0.018, 0.002, seg=8), 'carrot')
    ring = [V((math.cos(TAU * i / 20) * 0.13, math.sin(TAU * i / 20) * 0.13, 0.37)) for i in range(20)]
    m.add(tube(ring, [0.03] * 20, seg=8, closed=True), 'scarf')
    m.add(cylinder((0, 0, 0.55), (0, 0, 0.62), 0.12, 0.1, seg=20), 'cap')
    m.add(ellipsoid((0, 0, 0.64), (0.1, 0.1, 0.06), seg=16, rings=8), 'cap')
    m.add(ellipsoid((0, 0, 0.7), (0.04, 0.04, 0.04), seg=10, rings=6), 'pompom')


# ================================================================ 9차 M9-P3 야외 가구 (보드 wave9 D86-A): 섬에 놓는다 (스펙 outdoor: true, 충돌은 world.collider)
def b_outdoor_bench(M):
    """FU-47 야외 벤치 (2×1): 나무 널빤지 앉는 판 셋 + 등받이 둘, 검은 철 다리 둘."""
    m = M.part('bench')
    for y in (-0.13, 0.0, 0.13):
        m.add(box((0, y, 0.43), (1.7, 0.12, 0.05), bevel=0.02), 'wood')
    for z in (0.63, 0.8):
        m.add(box((0, 0.22, z), (1.7, 0.05, 0.12), bevel=0.02, rot=rot_xyz(x=-0.2)), 'wood')
    for sx in (1, -1):
        x = sx * 0.72
        m.add(box((x, -0.15, 0.21), (0.06, 0.06, 0.42), bevel=0.015), 'metal')
        m.add(box((x, 0.19, 0.42), (0.06, 0.06, 0.86), bevel=0.015, rot=rot_xyz(x=-0.2)), 'metal')
        m.add(box((x, 0.0, 0.4), (0.07, 0.42, 0.05), bevel=0.015), 'metal')
        m.add(box((x, -0.02, 0.6), (0.06, 0.36, 0.04), bevel=0.015), 'metal')   # 팔걸이
    m.add(box((0, 0.0, 0.38), (1.4, 0.05, 0.04), bevel=0.01), 'woodDark')


def b_garden_lamp(M):
    """FU-48 정원 등: 가는 철 기둥 + 네모 등갓 속 불빛 (밤에 켜짐 — 재질 glow)."""
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.08), 0.13, 0.11, seg=16), 'metal')
    m.add(cylinder((0, 0, 0.08), (0, 0, 1.05), 0.03, seg=10), 'metal')
    m.add(box((0, 0, 1.17), (0.2, 0.2, 0.22), bevel=0.02), 'glow', outline=False)
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        m.add(box((sx * 0.1, sy * 0.1, 1.17), (0.03, 0.03, 0.24), bevel=0.008), 'metal')
    m.add(box((0, 0, 1.05), (0.24, 0.24, 0.04), bevel=0.012), 'metal')
    m.add(cone((0, 0, 1.28), (0, 0, 1.42), 0.2, 0.02, seg=4), 'cap', smooth=False)
    m.add(ellipsoid((0, 0, 1.44), (0.03, 0.03, 0.03), seg=8, rings=5), 'cap')


def b_flower_pots(M):
    """FU-49 화분 셋: 크기 다른 토분 셋에 동그란 꽃 무더기 (꽃 색 = 변형)."""
    m = M.part('pots')
    for i, (x, y, s) in enumerate(((-0.17, 0.08, 1.0), (0.17, 0.12, 0.8), (0.0, -0.17, 0.65))):
        h, r = 0.3 * s, 0.14 * s
        m.add(cylinder((x, y, 0), (x, y, h), r * 0.75, r, seg=20), 'pot')
        m.add(cylinder((x, y, h - 0.03 * s), (x, y, h + 0.01), r * 1.08, seg=20), 'potRim')
        m.add(cylinder((x, y, h - 0.005), (x, y, h + 0.012), r * 0.95, seg=20), 'soil', outline=False)
        rnd = random.Random(i)
        for k in range(7):
            a = TAU * k / 7 + rnd.uniform(0, 0.5)
            d = r * 0.55 if k else 0
            c = V((x + math.cos(a) * d, y + math.sin(a) * d, h + 0.08 * s + (0.05 * s if not k else 0)))
            m.add(ellipsoid(c + V((0, 0, -0.03 * s)), (0.05 * s, 0.05 * s, 0.035 * s), seg=10, rings=6), 'leaf')
            m.add(ellipsoid(c, (0.04 * s, 0.04 * s, 0.025 * s), seg=10, rings=6), 'flower')
            m.add(ellipsoid(c + V((0, 0, 0.02 * s)), (0.013 * s, 0.013 * s, 0.01 * s), seg=6, rings=4), 'center', outline=False)


def b_picnic_table(M):
    """FU-50 피크닉 탁자 (2×2): 탁자 판 + 양옆에 붙은 긴 의자 둘, 엑스자 다리, 가운데 체크 천."""
    m = M.part('table')
    for k in range(4):
        m.add(box((0, -0.27 + k * 0.18, 0.74), (1.6, 0.16, 0.05), bevel=0.02), 'wood')
    for sy in (1, -1):
        for k in range(2):
            m.add(box((0, sy * (0.6 + k * 0.13), 0.44), (1.6, 0.12, 0.05), bevel=0.02), 'wood')
    for sx in (1, -1):
        x = sx * 0.62
        for a in (0.62, -0.62):
            m.add(box((x, 0, 0.38), (0.07, 0.07, 0.95), bevel=0.015, rot=rot_xyz(x=a)), 'woodDark')
        m.add(box((x, 0, 0.4), (0.07, 1.5, 0.06), bevel=0.015), 'woodDark')
        m.add(box((x, 0, 0.69), (0.07, 0.7, 0.06), bevel=0.015), 'woodDark')
    m.add(box((0, 0, 0.775), (0.7, 0.5, 0.012), bevel=0.004), 'cloth')
    for i in range(4):
        for j in range(3):
            if (i + j) % 2:
                m.add(box((-0.2625 + i * 0.175, -0.167 + j * 0.167, 0.783), (0.17, 0.16, 0.006), bevel=0.002), 'clothLight', outline=False)


# ================================================================ 10차 M10-P5 좋아하는 가구 (보드 wave10 D98-A): 새 주민 셋이 좋아하는 것
def b_paint_easel(M):
    """FU-51 그림 이젤 (구름이 좋아함): 앞다리 둘 + 가운데 기둥 + 뒷다리, 받침 턱 위에 그리다 만 바다 그림 · 팔레트 · 붓."""
    m = M.part('easel')
    tilt = -0.1                                 # 캔버스가 다리를 따라 뒤로 눕는 각 (x 축)
    R = rot_xyz(x=tilt)
    for sx in (1, -1):                          # 앞다리 (아래가 벌어짐)
        m.add(cylinder((sx * 0.3, -0.15, 0), (sx * 0.07, 0.0, 1.42), 0.026, 0.02, seg=10), 'wood')
    m.add(cylinder((0, 0.36, 0), (0, 0.02, 1.32), 0.022, seg=10), 'wood')                    # 뒷다리
    m.add(box((0, -0.1, 0.32), (0.56, 0.04, 0.04), bevel=0.012), 'wood')                    # 아래 가로대
    m.add(cylinder((0, -0.08, 0.32), (0, 0.3, 0.3), 0.012, seg=8), 'woodDark')              # 뒷다리 잇는 막대
    m.add(box((0, -0.03, 0.97), (0.05, 0.035, 1.0), bevel=0.012, rot=R), 'woodDark')         # 가운데 기둥
    # 받침 턱 (캔버스를 올려 두는 선반)
    ledge_z, ledge_y = 0.66, -0.13
    m.add(box((0, ledge_y, ledge_z), (0.7, 0.13, 0.03), bevel=0.01), 'wood')
    m.add(box((0, ledge_y - 0.06, ledge_z + 0.025), (0.7, 0.02, 0.04), bevel=0.008), 'wood')
    # 캔버스: 받침 턱 위에 서서 뒤로 살짝 눕는다. c(u, v, d) = 캔버스 가운데 기준 가로 u · 세로 v · 앞(-Y)으로 d
    W, H = 0.66, 0.52
    c0 = V((0, ledge_y + 0.02 + math.sin(-tilt) * H / 2, ledge_z + 0.02 + H / 2 * math.cos(tilt)))
    c = lambda u, v, d=0.0: c0 + R @ V((u, -d, v))
    m.add(box(c(0, 0), (W, 0.03, H), bevel=0.008, rot=R), 'canvas')
    m.add(box(c(0, H / 2 + 0.04, 0.0), (0.18, 0.05, 0.05), bevel=0.012, rot=R), 'woodDark')   # 위 고정 집게
    # 그리다 만 바다 그림: 왼쪽 2/3 만 칠해졌고 오른쪽은 흰 캔버스 + 붓 자국 몇 개
    pw = W * 0.64
    pu = -W / 2 + pw / 2 + 0.02
    m.add(box(c(pu, H * 0.14, 0.016), (pw, 0.004, H * 0.6), bevel=0.0, rot=R), 'paintSky')
    m.add(box(c(pu, -H * 0.27, 0.017), (pw, 0.004, H * 0.38), bevel=0.0, rot=R), 'paintSea')
    for u, v, w in ((-0.2, -0.16, 0.12), (-0.04, -0.24, 0.1), (-0.17, -0.33, 0.09), (0.02, -0.12, 0.07)):
        m.add(box(c(u, v, 0.02), (w, 0.004, 0.014), bevel=0.0, rot=R), 'paintWave')
    m.add(ellipsoid(c(-0.17, 0.15, 0.02), (0.055, 0.004, 0.055), rot=R, seg=18, rings=8), 'paintSun')
    for u, v, w, mat in ((0.17, -0.05, 0.08, 'paintSea'), (0.2, -0.13, 0.05, 'paintSea'), (0.15, 0.12, 0.06, 'paintSky')):
        m.add(box(c(u, v, 0.018), (w, 0.004, 0.03), bevel=0.0, rot=R), mat)
    # 팔레트 · 붓 (받침 턱 위 오른쪽, 캔버스 앞)
    pc = V((0.25, ledge_y - 0.03, ledge_z + 0.03))
    m.add(ellipsoid(pc, (0.1, 0.05, 0.012), seg=20, rings=6), 'palette')
    for (dx, dy), mat in (((-0.05, 0.0), 'dab'), ((-0.01, -0.025), 'dab2'), ((0.03, 0.01), 'paintSea'), ((0.06, -0.015), 'paintSun')):
        m.add(ellipsoid(pc + V((dx, dy, 0.012)), (0.016, 0.013, 0.007), seg=10, rings=5), mat)
    m.add(cylinder((-0.3, ledge_y - 0.04, ledge_z + 0.03), (-0.1, ledge_y - 0.02, ledge_z + 0.03), 0.008, seg=8), 'woodDark')
    m.add(cone((-0.1, ledge_y - 0.02, ledge_z + 0.03), (-0.06, ledge_y - 0.02, ledge_z + 0.03), 0.011, 0.002, seg=8), 'brush')


def b_sea_chart_frame(M):
    """FU-52 바다 지도 액자 (파도가 좋아함, 벽걸이): 나무 테 + 누런 종이에 바다 · 섬 둘 · 점선 뱃길 · X 표 · 나침반 별."""
    m = M.part('chart')
    cz, W, H, T = 1.5, 0.92, 0.64, 0.06
    for cx, z, sx, sz in ((0, cz + H / 2 - T / 2, W, T), (0, cz - H / 2 + T / 2, W, T), (-W / 2 + T / 2, cz, T, H), (W / 2 - T / 2, cz, T, H)):
        m.add(box((cx, -0.04, z), (sx, 0.06, sz), bevel=0.014), 'frame')
    m.add(box((0, -0.025, cz), (W - T * 1.2, 0.02, H - T * 1.2), bevel=0.003), 'paper')
    m.add(box((0.01, -0.0355, cz - 0.01), (W - T * 4.2, 0.002, H - T * 4.4), bevel=0.0), 'sea')
    for x, z, rx, rz in ((-0.36, cz + 0.21, 0.06, 0.04), (0.37, cz - 0.22, 0.07, 0.035), (0.33, cz + 0.2, 0.04, 0.03)):   # 종이 얼룩
        m.add(ellipsoid((x, -0.0365, z), (rx, 0.002, rz), seg=14, rings=6), 'paperEdge')
    # 섬: 큰 섬(둥근 덩이 셋) + 작은 섬
    for x, z, rx, rz in ((-0.14, cz + 0.02, 0.13, 0.09), (-0.06, cz + 0.07, 0.09, 0.07), (-0.2, cz - 0.05, 0.07, 0.05), (0.2, cz + 0.1, 0.05, 0.035)):
        m.add(ellipsoid((x, -0.038, z), (rx, 0.003, rz), seg=20, rings=8), 'land')
    # 점선 뱃길: 큰 섬 오른쪽에서 곡선으로 아래 오른쪽 X 표까지
    p0, p1, p2, p3 = V((0.0, 0, cz - 0.02)), V((0.1, 0, cz - 0.12)), V((0.2, 0, cz + 0.0)), V((0.27, 0, cz - 0.13))
    pts = bezier(p0, p1, p2, p3, 14)
    for i in range(0, len(pts) - 1, 2):
        a, b = pts[i], pts[i + 1]
        mid, d = (a + b) / 2, b - a
        m.add(box((mid.x, -0.04, mid.z), (d.length * 0.9, 0.003, 0.012), bevel=0.0, rot=rot_xyz(y=-math.atan2(d.z, d.x))), 'route')
    for s in (1, -1):
        m.add(box((0.3, -0.04, cz - 0.15), (0.05, 0.003, 0.012), bevel=0.0, rot=rot_xyz(y=s * 0.785)), 'route')
    # 나침반 별 (왼쪽 아래): 긴 마름모 넷
    cc = V((-0.3, -0.04, cz - 0.17))
    for k in range(4):
        a = k * math.pi / 4
        m.add(box(cc, (0.012 if k % 2 else 0.016, 0.003, 0.09 if k % 2 == 0 else 0.06), bevel=0.0, rot=rot_xyz(y=a)), 'compass')
    m.add(ellipsoid(cc + V((0, -0.002, 0)), (0.012, 0.002, 0.012), seg=10, rings=5), 'route')
    nail = V((0, -0.02, cz + H / 2 + 0.14))
    for sx in (1, -1):
        m.add(cylinder((sx * 0.32, -0.03, cz + H / 2 - 0.02), nail, 0.005, seg=6), 'string')
    m.add(ellipsoid(nail, (0.014, 0.014, 0.014), seg=8, rings=6), 'string')


def b_star_telescope(M):
    """FU-53 별 망원경 (달무리가 좋아함, 밖에도): 세 다리 받침 + 보라 통이 하늘(뒤 위쪽)을 겨눔, 놋쇠 테 · 렌즈 · 접안 · 작은 파인더."""
    m = M.part('telescope')
    apex = V((0, 0, 0.82))
    for k in range(3):                               # 세 다리: 앞 둘 · 뒤 하나
        a = math.radians(-90 + 120 * k + 60)
        foot = V((math.cos(a) * 0.36, math.sin(a) * 0.36, 0))
        m.add(cylinder(foot, apex + (foot - apex) * 0.04, 0.022, 0.018, seg=10), 'leg')
        m.add(ellipsoid(foot + V((0, 0, 0.015)), (0.03, 0.03, 0.018), seg=10, rings=5), 'metal')
    mid = apex * 0.45
    m.add(cylinder(mid + V((0, 0, -0.01)), mid + V((0, 0, 0.02)), 0.12, seg=3), 'metal')     # 다리 잇는 받침판(세모)
    m.add(cylinder(apex + V((0, 0, -0.04)), apex + V((0, 0, 0.05)), 0.07, 0.06, seg=16), 'metal')
    m.add(box(apex + V((0, 0, 0.1)), (0.09, 0.06, 0.1), bevel=0.02), 'metal')                # 고개 (통 거는 곳)
    d = V((-0.5, 0.3, 0.62)).normalized()              # 겨누는 쪽: 왼쪽 뒤 위 하늘 (45도쯤)
    c = apex + V((0, 0, 0.16))
    back, front = c - d * 0.28, c + d * 0.34
    m.add(cylinder(back, front, 0.07, 0.085, seg=24), 'tube')
    for t, r in ((0.08, 0.077), (0.55, 0.083)):         # 통 띠
        p = back + (front - back) * t
        m.add(cylinder(p - d * 0.025, p + d * 0.025, r, seg=24), 'tubeDark')
    m.add(cylinder(front - d * 0.03, front + d * 0.05, 0.1, 0.1, seg=24), 'brass')            # 앞 놋쇠 테
    m.add(cylinder(front + d * 0.045, front + d * 0.055, 0.08, seg=24), 'lens', outline=False)
    m.add(cylinder(back - d * 0.015, back + d * 0.02, 0.075, seg=20), 'brass')
    m.add(cylinder(back, back - d * 0.12, 0.028, 0.024, seg=12), 'metal')                     # 접안
    m.add(cylinder(back - d * 0.12, back - d * 0.15, 0.036, seg=12), 'brass')
    side = d.cross(V((0, 0, 1))).normalized()
    fp = c + side * 0.1 + V((0, 0, 0.06))               # 작은 파인더
    m.add(cylinder(fp - d * 0.12, fp + d * 0.1, 0.022, seg=12), 'tubeDark')
    m.add(cylinder(fp + d * 0.1, fp + d * 0.12, 0.026, seg=12), 'brass')
    m.add(cylinder(c + side * 0.02, fp, 0.01, seg=6), 'metal')
    for s in (1, -1):                                   # 통을 잡는 고리 둘
        p = c + d * (0.08 * s)
        m.add(annulus(p, 0.075, 0.09, axis=tuple(d), thick=0.025, seg=24), 'metal')


# ================================================================ 12차 밤·새벽 가구 (FU-55–59, 달빛 가게 · 새벽 천막)
def star_shape(c, r, thick, rot=None, points=5, inner=0.48, puff=0.3):
    """통통한 별: 끝 다섯 개, 가운데가 앞뒤로 볼록 (기본은 면이 -Y 를 보고 서 있다)"""
    from mathutils import Matrix
    bm = bmesh.new()
    ring_f, ring_b = [], []
    for k in range(points * 2):
        a = math.pi / 2 + math.pi * k / points
        rr = r if k % 2 == 0 else r * inner
        ring_f.append(bm.verts.new(V((math.cos(a) * rr, -thick / 2, math.sin(a) * rr))))
        ring_b.append(bm.verts.new(V((math.cos(a) * rr, thick / 2, math.sin(a) * rr))))
    cf, cb = bm.verts.new(V((0, -thick / 2 - r * puff, 0))), bm.verts.new(V((0, thick / 2 + r * puff, 0)))
    n = len(ring_f)
    for k in range(n):
        j = (k + 1) % n
        bm.faces.new([cf, ring_f[j], ring_f[k]])
        bm.faces.new([cb, ring_b[k], ring_b[j]])
        bm.faces.new([ring_f[k], ring_f[j], ring_b[j], ring_b[k]])
    M4 = Matrix.Translation(V(c)) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4))
    bmesh.ops.transform(bm, matrix=M4, verts=bm.verts)
    return bm


def b_glow_star_lamp(M):
    """FU-55 야광 별 등: 둥근 받침 + 짧은 기둥 위 통통한 별 (별 전체가 glow — 밤에 켜짐), 받침 앞 작은 별 둘"""
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.08), 0.24, 0.22, seg=28), 'base')
    m.add(annulus((0, 0, 0.08), 0.18, 0.225, thick=0.012, seg=28), 'trim')
    m.add(cylinder((0, 0, 0.08), (0, 0, 0.42), 0.035, seg=10), 'trim')
    m.add(star_shape((0, 0, 0.5), 0.27, 0.08, puff=0.28), 'glow')
    for k, x in enumerate((-0.13, 0.12)):
        m.add(star_shape((x, -0.17, 0.115), 0.035 + 0.008 * k, 0.012, rot=rot_xyz(x=-1.2), puff=0.2), 'trim')


def b_moon_lamp(M):
    """FU-56 초승달 램프: 둥근 받침 · 가는 기둥 · 위에서 앞으로 휜 팔 끝에 매단 초승달 (안쪽 glow), 달 끝에 작은 별"""
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.06), 0.2, 0.18, seg=24), 'base')
    m.add(cylinder((0, 0, 0.06), (0, 0, 1.25), 0.025, seg=10), 'base')
    arm = bezier(V((0, 0, 1.25)), V((0, 0, 1.4)), V((0.08, 0, 1.45)), V((0.16, 0, 1.4)), 10)
    m.add(tube(arm, [0.02] * len(arm), seg=8), 'metal')
    m.add(cylinder((0.16, 0, 1.4), (0.16, 0, 1.27), 0.006, seg=6), 'metal')
    # 초승달: 원호를 따라 가운데가 굵은 띠 (앞 = glow 빛, 뒤 = 껍데기). 면이 -Y 를 본다
    C, R = V((0.08, 0, 1.0)), 0.27   # 기둥 오른쪽에 달, 오목한 쪽이 기둥을 본다 (위 끝을 끈에 매닮)
    outer = [C + V((math.cos(a) * R, 0, math.sin(a) * R)) for a in (math.radians(-75 + 150 * t / 20) for t in range(21))]
    radii = [0.012 + 0.07 * math.sin(math.pi * t / 20) for t in range(21)]
    m.add(tube(outer, radii, seg=14, flat=0.55), 'glow')
    back = [p + V((0, 0.03, 0)) for p in outer]
    m.add(tube(back, [r * 0.9 for r in radii], seg=12, flat=0.5), 'moonShell')
    tip = outer[0]
    m.add(cylinder(tip, tip - V((0, 0, 0.12)), 0.004, seg=6), 'metal')
    m.add(star_shape(tip - V((0, 0, 0.16)), 0.045, 0.014), 'metal')
    m.add(annulus((0, 0, 0.06), 0.15, 0.185, thick=0.01, seg=24), 'metal')


def b_firefly_jar(M):
    """FU-57 반딧불 병: 둥근 유리병 · 나무 뚜껑 · 끈 손잡이 · 병 속 풀잎, 반딧불 빛 점 (앞에서 보이게 겉면 가까이)"""
    m = M.part('jar')
    m.add(ellipsoid((0, 0, 0.21), (0.19, 0.19, 0.21), seg=28, rings=16), 'jar')
    m.add(cylinder((0, 0, 0.38), (0, 0, 0.45), 0.11, seg=20), 'jar')
    m.add(cylinder((0, 0, 0.44), (0, 0, 0.5), 0.125, 0.12, seg=20), 'lid')
    hp = bezier(V((-0.11, 0, 0.48)), V((-0.11, 0, 0.66)), V((0.11, 0, 0.66)), V((0.11, 0, 0.48)), 10)
    m.add(tube(hp, [0.012] * len(hp), seg=6), 'string')
    for k in range(3):   # 병 바닥 풀잎 (앞쪽으로 비쳐 보이게 겉면에)
        a = -math.pi / 2 + (k - 1) * 0.5
        p = V((math.cos(a) * 0.16, math.sin(a) * 0.16, 0.12))
        m.add(ellipsoid(p, (0.025, 0.01, 0.055), rot=rot_xyz(y=(k - 1) * 0.4, z=a + math.pi / 2), seg=10, rings=6), 'grass', outline=False)
    for k, (da, zt) in enumerate(((-0.9, 0.35), (-0.4, -0.3), (0.1, 0.5), (0.5, -0.1), (0.95, 0.3), (-0.15, 0.05), (0.7, -0.5), (-0.75, -0.45), (0.3, 0.75))):   # 빛 점: 겉면 앞쪽에 고루
        a = -math.pi / 2 + da
        cz = math.sqrt(1 - zt * zt)
        p = V((math.cos(a) * 0.19 * cz, math.sin(a) * 0.19 * cz, 0.21 + zt * 0.21))
        m.add(ellipsoid(p, (0.024, 0.024, 0.024), seg=10, rings=6), 'glow')


def b_star_rug(M):
    """FU-58 별자리 깔개 (2×2): 남색 네모 깔개 · 보라 테두리 · 금빛 별 · 별을 잇는 별자리 선"""
    m = M.part('rug')
    S = 1.9
    m.add(box((0, 0, 0.012), (S, S, 0.024), bevel=0.01), 'rugEdge')
    m.add(box((0, 0, 0.016), (S - 0.16, S - 0.16, 0.024), bevel=0.008), 'rug')
    groups = [
        [(-0.6, -0.45), (-0.35, -0.6), (-0.1, -0.42), (0.05, -0.62), (0.32, -0.5)],
        [(0.25, 0.15), (0.5, 0.35), (0.62, 0.05), (0.38, -0.12)],
        [(-0.55, 0.25), (-0.4, 0.55), (-0.15, 0.4), (-0.25, 0.12)],
    ]
    for g in groups:
        for (x0, y0), (x1, y1) in zip(g, g[1:]):
            a, b = V((x0, y0, 0.03)), V((x1, y1, 0.03))
            m.add(box((a + b) / 2, ((b - a).length, 0.018, 0.006), bevel=0.0, rot=rot_xyz(z=math.atan2(y1 - y0, x1 - x0))), 'line')
        for k, (x, y) in enumerate(g):
            m.add(star_shape((x, y, 0.034), 0.05 + 0.02 * (k % 2), 0.008, rot=rot_xyz(x=math.pi / 2), puff=0.15), 'star')
    for x, y in ((0.7, 0.7), (-0.72, -0.05), (0.05, 0.72), (0.72, -0.62), (-0.7, 0.72), (0.0, 0.0)):
        m.add(cylinder((x, y, 0.028), (x, y, 0.032), 0.018, seg=10), 'star')


def b_crystal_ball(M):
    """FU-59 수정 구슬 (새벽 천막): 천을 덮은 낮은 받침 · 금빛 세 발 · 연보라 구슬 · 구슬 앞면에 비친 작은 별(glow)과 반짝임"""
    m = M.part('ball')
    m.add(cylinder((0, 0, 0), (0, 0, 0.16), 0.3, 0.27, seg=28), 'stand')
    m.add(cylinder((0, 0, 0.16), (0, 0, 0.19), 0.31, 0.3, seg=28), 'cloth')
    for k in range(10):   # 받침 천 늘어진 자락
        a = TAU * k / 10
        m.add(ellipsoid((math.cos(a) * 0.29, math.sin(a) * 0.29, 0.15), (0.06, 0.03, 0.06), rot=rot_xyz(z=a + math.pi / 2), seg=10, rings=6), 'cloth')
    for k in range(3):   # 금빛 세 발 (구슬을 받친다)
        a = TAU * k / 3 + math.pi / 2
        foot = V((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.19))
        top = V((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.3))
        m.add(tube(bezier(foot, foot + V((0, 0, 0.06)), top + V((math.cos(a) * 0.05, math.sin(a) * 0.05, -0.02)), top, 8), [0.018] * 9, seg=8), 'metal')
    m.add(annulus((0, 0, 0.27), 0.1, 0.135, thick=0.03, seg=24), 'metal')
    C = V((0, 0, 0.43))
    m.add(ellipsoid(C, (0.19, 0.19, 0.19), seg=32, rings=20), 'ball')
    m.add(star_shape(C + V((0.0, -0.185, 0.02)), 0.06, 0.01, puff=0.25), 'glow', outline=False)
    for x, z, r in ((0.07, 0.06, 0.016), (-0.06, -0.05, 0.012), (0.1, -0.04, 0.01)):
        p = C + V((x, 0, z))
        p.y = C.y - math.sqrt(max(0.0, 0.19 ** 2 - x * x - z * z)) - 0.002
        m.add(ellipsoid(p, (r, r * 0.4, r), seg=8, rings=5), 'glow', outline=False)
    m.add(ellipsoid(C + V((-0.08, -0.15, 0.09)), (0.04, 0.015, 0.025), rot=rot_xyz(y=0.6), seg=10, rings=6), 'glow', outline=False)


# ================================================================ 새벽 천막 붙박이 (P44 — assets/furniture/fixtures)
def b_tarot_table(M):
    """FU-60 타로 탁자 (2×1, 높이 0.42): 여명(키 0.8)이 뒤에서 보이게 낮다. 보라 천을 덮고 앞에 술 장식,
    위에 카드 셋(뒤집힌 둘 · 펼친 하나) · 카드 더미 · 작은 초(flame, 깜빡임)"""
    W, D, H = 1.9, 0.72, 0.42
    m = M.part('table')
    m.add(box((0, 0.02, 0.04), (W - 0.12, D - 0.12, 0.08), bevel=0.02), 'wood')
    m.add(box((0, 0, H / 2), (W - 0.1, D - 0.1, H - 0.06), bevel=0.04), 'wood')
    m.add(box((0, 0, H), (W + 0.06, D + 0.06, 0.05), bevel=0.02), 'cloth')
    m.add(box((0, -D / 2 - 0.02, H - 0.14), (W + 0.06, 0.03, 0.3), bevel=0.012), 'cloth')   # 앞으로 늘어진 천
    for sx in (1, -1):
        m.add(box((sx * (W / 2 + 0.02), 0, H - 0.14), (0.03, D + 0.06, 0.3), bevel=0.012), 'cloth')
    n = 13
    for k in range(n):   # 앞 술 장식
        x = -W / 2 + (k + 0.5) * W / n
        m.add(ellipsoid((x, -D / 2 - 0.04, H - 0.3), (0.035, 0.02, 0.045), seg=10, rings=6), 'fringe')
    m.add(box((0, -D / 2 - 0.036, H - 0.1), (W * 0.62, 0.01, 0.05), bevel=0.004), 'trim')
    for k, x in enumerate((-0.42, 0.0, 0.42)):   # 앞 띠의 작은 별 셋
        m.add(star_shape(V((x, -D / 2 - 0.045, H - 0.1)), 0.035, 0.008, puff=0.2), 'trim')
    t = M.part('cards')
    zt = H + 0.03
    for i, (x, rz) in enumerate(((-0.32, 0.12), (0.0, 0.0), (0.32, -0.12))):
        t.add(box((x, -0.05, zt), (0.16, 0.26, 0.008), bevel=0.003, rot=rot_xyz(z=rz)), 'card' if i != 1 else 'cardFace')
        if i == 1:
            t.add(star_shape(V((x, -0.05, zt + 0.006)), 0.045, 0.004, rot=rot_xyz(x=-math.pi / 2), puff=0.1), 'glow', outline=False)
        else:
            t.add(box((x, -0.05, zt + 0.005), (0.11, 0.2, 0.003), bevel=0.001, rot=rot_xyz(z=rz)), 'cardMark', outline=False)
    for k in range(5):   # 카드 더미
        t.add(box((-0.7, 0.08, zt + 0.006 * k), (0.15, 0.24, 0.006), bevel=0.002, rot=rot_xyz(z=0.05 * k)), 'card')
    cx = 0.72   # 작은 초
    t.add(cylinder((cx, 0.1, zt - 0.01), (cx, 0.1, zt + 0.01), 0.07, seg=16), 'brass')
    t.add(cylinder((cx, 0.1, zt + 0.01), (cx, 0.1, zt + 0.16), 0.03, seg=14), 'wax')
    f = M.part('flame', pivot=(cx, 0.1, zt + 0.16))
    f.add(cone((cx, 0.1, zt + 0.16), (cx, 0.1, zt + 0.25), 0.022, 0.0, seg=10), 'flame')


def b_candle_stand(M):
    """FU-61 촛대 (1×1): 금빛 세 갈래 촛대 · 초 셋 · 불꽃(flame, 깜빡임) · 바닥 받침"""
    m = M.part('stand')
    m.add(cylinder((0, 0, 0), (0, 0, 0.04), 0.2, 0.18, seg=24), 'metal')
    m.add(cylinder((0, 0, 0.04), (0, 0, 0.95), 0.025, seg=10), 'metal')
    m.add(ellipsoid((0, 0, 0.5), (0.05, 0.05, 0.04), seg=12, rings=6), 'metal')
    tops = []
    for k, (dx, h) in enumerate(((-0.2, 0.95), (0.0, 1.08), (0.2, 0.95))):
        if dx:
            m.add(tube(bezier(V((0, 0, 0.82)), V((dx * 0.4, 0, 0.8)), V((dx, 0, 0.84)), V((dx, 0, h - 0.04)), 8), [0.016] * 9, seg=8), 'metal')
        m.add(cylinder((dx, 0, h - 0.04), (dx, 0, h), 0.05, 0.06, seg=14), 'metal')
        m.add(cylinder((dx, 0, h), (dx, 0, h + 0.16), 0.028, seg=12), 'wax')
        tops.append((dx, h + 0.16))
    f = M.part('flame', pivot=(0, 0, 1.24))
    for dx, z in tops:
        f.add(cone((dx, 0, z), (dx, 0, z + 0.1), 0.022, 0.0, seg=10), 'flame')
        f.add(ellipsoid((dx, -0.002, z + 0.03), (0.01, 0.01, 0.02), seg=8, rings=5), 'flameCore', outline=False)


def b_star_drape(M):
    """FU-62 별 휘장 (벽): 금빛 막대에 남보라 천 · 세로 주름 · 금빛 별·달 · 아래 술. 원점 = 벽면 바닥"""
    m = M.part('drape')
    top, y, W, H = 1.95, -0.06, 0.74, 1.3
    m.add(cylinder((-W / 2 - 0.08, y, top), (W / 2 + 0.08, y, top), 0.02, seg=12), 'metal')
    for sx in (1, -1):
        m.add(ellipsoid((sx * (W / 2 + 0.1), y, top), (0.035, 0.035, 0.035), seg=10, rings=6), 'metal')
    m.add(box((0, -0.035, top - H / 2 - 0.02), (W, 0.02, H), bevel=0.006), 'drape')
    for k in range(6):   # 세로 주름
        x = -W / 2 + (k + 0.5) * W / 6
        m.add(ellipsoid((x, -0.05, top - H / 2 - 0.02), (0.07, 0.014, H * 0.5), seg=12, rings=8), 'drape')
    for k in range(9):   # 아래 술
        x = -W / 2 + (k + 0.5) * W / 9
        m.add(cone((x, -0.05, top - H - 0.02), (x, -0.05, top - H - 0.12), 0.02, 0.006, seg=8), 'fringe')
    s = M.part('stars')
    rnd = random.Random(62)
    for x, z, r in ((-0.22, 1.55, 0.055), (0.2, 1.65, 0.045), (0.04, 1.3, 0.065), (-0.15, 1.05, 0.04), (0.24, 1.0, 0.045)):
        s.add(star_shape(V((x, -0.07, z)), r, 0.008, rot=rot_xyz(y=rnd.uniform(-0.3, 0.3)), puff=0.2), 'glow', outline=False)
    s.add(ellipsoid((-0.25, -0.07, 1.25), (0.07, 0.008, 0.07), seg=16, rings=8), 'moon', outline=False)
    s.add(ellipsoid((-0.225, -0.075, 1.27), (0.06, 0.008, 0.06), seg=16, rings=8), 'drape')


# ================================================================ 실내 전수 (interiors-all) — 도토리상점 낮/밤 매장 붙박이 FU-79–84
def b_display_cover(M):
    """FU-79 진열 덮개 천 (2×2): 밤에 1층 진열 받침(FU-35)을 덮은 천 — 받침 모양 그대로 · 모서리로 흘러내린 자락 · 앞 「밤엔 쉬어요」 달 팻말"""
    m = M.part('stand')
    W = 1.86
    m.add(box((0, 0, 0.03), (W - 0.1, W - 0.1, 0.06), bevel=0.012), 'woodDark')
    c = M.part('cloth')
    c.add(box((0, 0, 0.16), (W + 0.06, W + 0.06, 0.2), bevel=0.04), 'cloth')
    c.add(ellipsoid((-0.32, 0.1, 0.26), (0.5, 0.55, 0.42), seg=24, rings=12), 'cloth')   # 덮인 가구 둔덕 둘 (큰 것 · 작은 것)
    c.add(ellipsoid((0.45, -0.2, 0.26), (0.36, 0.36, 0.3), seg=20, rings=10), 'cloth')
    c.add(box((-0.32, 0.1, 0.5), (0.5, 0.012, 0.3), bevel=0.004, rot=rot_xyz(z=0.4)), 'clothDark')   # 천 접힌 줄
    for sx in (1, -1):
        for sy in (1, -1):   # 모서리로 흘러내린 자락
            c.add(cone((sx * (W / 2 - 0.02), sy * (W / 2 - 0.02), 0.24), (sx * (W / 2 + 0.03), sy * (W / 2 + 0.03), 0.03), 0.1, 0.05, seg=10), 'cloth')
    for k in range(-3, 4):   # 앞 주름
        c.add(box((k * 0.25, -W / 2 - 0.035, 0.14), (0.06, 0.02, 0.16), bevel=0.01), 'clothDark')
    c.add(box((0, -W / 2 - 0.04, 0.245), (W * 0.9, 0.012, 0.025), bevel=0.004), 'trim')
    t = M.part('tag')
    x, y = W / 2 - 0.2, -W / 2 + 0.05
    t.add(cylinder((x, y, 0.26), (x, y, 0.5), 0.012, seg=8), 'woodDark')
    t.add(box((x, y - 0.01, 0.56), (0.26, 0.02, 0.15), bevel=0.01), 'tag')
    t.add(ellipsoid((x - 0.06, y - 0.024, 0.56), (0.04, 0.01, 0.04), seg=12, rings=6), 'moon', outline=False)
    t.add(ellipsoid((x - 0.045, y - 0.03, 0.57), (0.034, 0.01, 0.034), seg=12, rings=6), 'tag', outline=False)
    for k in range(2):
        t.add(box((x + 0.05, y - 0.022, 0.58 - k * 0.04), (0.09, 0.004, 0.012), bevel=0.002), 'woodDark')


def wall_door(M, W, H, frame, leaf, trim):
    """벽 문 (원점 = 벽면 바닥, 앞 -Y): 문틀 · 문짝(판 두 칸) · 문고리"""
    m = M.part('door')
    y = -0.03
    for sx in (1, -1):
        m.add(box((sx * (W / 2 + 0.04), y, H / 2), (0.08, 0.07, H + 0.04), bevel=0.012), frame)
    m.add(box((0, y, H + 0.06), (W + 0.2, 0.08, 0.12), bevel=0.02), frame)
    m.add(box((0, y + 0.01, 0.02), (W + 0.16, 0.08, 0.04), bevel=0.01), frame)   # 문지방
    m.add(box((0, -0.02, H / 2), (W, 0.035, H), bevel=0.012), leaf)
    for z0, z1 in ((0.12, H * 0.45), (H * 0.52, H - 0.1)):
        m.add(box((0, -0.04, (z0 + z1) / 2), (W - 0.18, 0.012, z1 - z0), bevel=0.01), trim)
        m.add(box((0, -0.044, (z0 + z1) / 2), (W - 0.26, 0.012, z1 - z0 - 0.08), bevel=0.008), leaf)
    m.add(ellipsoid((W / 2 - 0.12, -0.07, H * 0.48), (0.035, 0.035, 0.035), seg=12, rings=6), 'brass')
    m.add(cylinder((W / 2 - 0.12, -0.04, H * 0.48), (W / 2 - 0.12, -0.07, H * 0.48), 0.02, seg=8), 'brass')
    return m


def b_cellar_door(M):
    """FU-80 지하 계단 문 (벽): 도토리상점 1층 → 밤 코너 RM-21 (밤에만 열림). 짙은 나무 문 · 문 위 달 팻말과 계단 무늬 · 옆 작은 등불(glow)"""
    W, H = 0.72, 1.72
    wall_door(M, W, H, 'frame', 'leaf', 'trim')
    s = M.part('sign')
    s.add(box((-0.06, -0.07, H + 0.26), (0.44, 0.03, 0.2), bevel=0.02), 'sign')
    s.add(ellipsoid((-0.12, -0.09, H + 0.26), (0.06, 0.012, 0.06), seg=14, rings=6), 'moon', outline=False)
    s.add(ellipsoid((-0.095, -0.095, H + 0.27), (0.05, 0.012, 0.05), seg=14, rings=6), 'sign', outline=False)
    for k in range(3):   # 계단 무늬 (아래로)
        s.add(box((0.06 + k * 0.05, -0.088, H + 0.3 - k * 0.04), (0.05, 0.006, 0.014), bevel=0.002), 'trim')
    l = M.part('lamp')   # 문 위 오른쪽에 매단 작은 등불 (한 칸 안에 들게)
    lx, lz = W / 2 - 0.02, H + 0.5
    l.add(box((lx, -0.03, lz + 0.08), (0.04, 0.06, 0.04), bevel=0.006), 'brass')
    l.add(cylinder((lx, -0.07, lz + 0.08), (lx, -0.07, lz), 0.008, seg=6), 'brass')
    l.add(cylinder((lx, -0.07, lz), (lx, -0.07, lz - 0.18), 0.06, 0.07, seg=12), 'lamp')
    l.add(ellipsoid((lx, -0.07, lz - 0.1), (0.045, 0.045, 0.06), seg=12, rings=6), 'glow', outline=False)
    l.add(cone((lx, -0.07, lz), (lx, -0.07, lz + 0.06), 0.075, 0.02, seg=12), 'brass')


def b_garden_door(M):
    """FU-81 정원 코너 문 (벽): 도토리상점 1층 → 정원 용품·도구 코너 RM-22 (낮에만 열림). 연두 문 · 창살 유리 · 문틀을 감는 덩굴 잎 · 위 화분 팻말"""
    W, H = 0.72, 1.72
    wall_door(M, W, H, 'frame', 'leaf', 'trim')
    g = M.part('glass')
    g.add(box((0, -0.05, H * 0.76), (0.42, 0.012, 0.34), bevel=0.01), 'window', outline=False)
    g.add(box((0, -0.058, H * 0.76), (0.025, 0.012, 0.34), bevel=0.003), 'trim')
    g.add(box((0, -0.058, H * 0.76), (0.42, 0.012, 0.025), bevel=0.003), 'trim')
    v = M.part('vine')
    rnd = random.Random(81)
    pts = [V((-W / 2 - 0.04, -0.08, 0.2)), V((-W / 2 - 0.06, -0.08, 1.0)), V((-W / 2 + 0.05, -0.09, H + 0.16)), V((W / 2 + 0.04, -0.08, H + 0.12))]
    path = bezier(*pts, 16)
    v.add(tube(path, [0.014] * len(path), seg=6), 'stem')
    for i in range(1, 16):   # 잎
        p = path[i]
        v.add(ellipsoid((max(-0.44, min(0.44, p.x + rnd.uniform(-0.04, 0.04))), p.y - 0.02, p.z + rnd.uniform(-0.03, 0.03)), (0.05, 0.012, 0.03), rot=rot_xyz(y=rnd.uniform(-1, 1)), seg=10, rings=5), 'leafDark' if i % 3 == 0 else 'leaf2')
    s = M.part('sign')
    s.add(box((0, -0.07, H + 0.3), (0.46, 0.03, 0.18), bevel=0.02), 'sign')
    s.add(cylinder((0.12, -0.09, H + 0.24), (0.12, -0.09, H + 0.3), 0.04, 0.05, seg=12), 'pot')
    s.add(ellipsoid((0.12, -0.09, H + 0.34), (0.04, 0.012, 0.04), seg=10, rings=5), 'leaf2')
    petal_flower(s, (-0.1, -0.09, H + 0.3), 0.045, 'flower', 'center', normal=(0, -1, 0.0), n=5)


def b_plant_shelf(M):
    """FU-82 화분 선반 (2×1): 정원 코너 북쪽 벽의 세 단 계단 선반 · 작은 화분 아홉 (새싹·꽃·다육)"""
    m = M.part('shelf')
    W, D = 1.86, 0.8
    for sx in (1, -1):
        m.add(box((sx * (W / 2 - 0.04), 0, 0.5), (0.06, D - 0.04, 1.0), bevel=0.012), 'woodDark')
    steps = ((-0.24, 0.32), (0.0, 0.62), (0.24, 0.92))   # (y, 윗면 z) — 앞이 낮다
    for y, z in steps:
        m.add(box((0, y, z - 0.02), (W - 0.1, 0.26, 0.04), bevel=0.01), 'wood')
    p = M.part('pots')
    rnd = random.Random(82)
    for j, (y, z) in enumerate(steps):
        for k in range(3):
            x = -0.6 + k * 0.6 + rnd.uniform(-0.05, 0.05)
            r = 0.08 + 0.02 * ((j + k) % 2)
            p.add(cylinder((x, y, z), (x, y, z + 0.14), r * 0.8, r, seg=14), 'pot' if (j + k) % 2 else 'potLight')
            p.add(cylinder((x, y, z + 0.12), (x, y, z + 0.135), r * 0.92, seg=14), 'soil')
            kind = (j * 3 + k) % 3
            if kind == 0:   # 새싹 두 잎
                p.add(cylinder((x, y, z + 0.13), (x, y, z + 0.22), 0.008, seg=6), 'stem')
                for s in (1, -1):
                    p.add(ellipsoid((x + s * 0.04, y, z + 0.23), (0.045, 0.015, 0.022), rot=rot_xyz(y=s * 0.4), seg=10, rings=5), 'leaf2')
            elif kind == 1:   # 꽃
                p.add(cylinder((x, y, z + 0.13), (x, y, z + 0.26), 0.008, seg=6), 'stem')
                petal_flower(p, (x, y - 0.01, z + 0.28), 0.04, 'flower' if j % 2 else 'flower2', 'center', normal=(0, -0.5, 0.85), n=5, phase=k)
            else:   # 다육
                for a in range(5):
                    ang = a * TAU / 5
                    p.add(ellipsoid((x + 0.035 * math.cos(ang), y + 0.035 * math.sin(ang), z + 0.17), (0.035, 0.035, 0.05), rot=rot_xyz(x=0.5 * math.sin(ang), y=-0.5 * math.cos(ang)), seg=8, rings=5), 'leafDark')


def b_honesty_box(M):
    """FU-83 무인 계산함 (1×1): 밤 코너 RM-21 — 밤톨이 1층 계산대에 있는 동안 지하에서 고른 물건 값을 넣는 나무 상자. 돈 넣는 틈 · 도토리 패 · 위 작은 초롱(glow) · 쪽지"""
    m = M.part('box')
    m.add(box((0, 0, 0.04), (0.6, 0.6, 0.08), bevel=0.02), 'woodDark')
    m.add(box((0, 0, 0.3), (0.42, 0.42, 0.44), bevel=0.03), 'wood')
    m.add(box((0, 0, 0.27), (0.44, 0.44, 0.04), bevel=0.01), 'woodDark')   # 띠
    m.add(box((0, 0, 0.54), (0.5, 0.5, 0.05), bevel=0.016), 'top')
    m.add(box((0, -0.05, 0.568), (0.2, 0.03, 0.01), bevel=0.003), 'slot', outline=False)
    m.add(ellipsoid((0, -0.216, 0.36), (0.09, 0.02, 0.09), seg=18, rings=8), 'plaque')
    m.add(ellipsoid((0, -0.23, 0.345), (0.04, 0.012, 0.05), seg=12, rings=6), 'acorn')
    m.add(ellipsoid((0, -0.23, 0.39), (0.05, 0.014, 0.024), seg=12, rings=6), 'acornCap')
    m.add(box((0.12, -0.215, 0.16), (0.16, 0.006, 0.1), bevel=0.003, rot=rot_xyz(y=0.12)), 'paper', outline=False)
    l = M.part('lamp')
    l.add(cylinder((0.14, 0.12, 0.565), (0.14, 0.12, 0.6), 0.05, seg=12), 'brass')
    l.add(ellipsoid((0.14, 0.12, 0.68), (0.06, 0.06, 0.08), seg=14, rings=8), 'lamp')
    l.add(ellipsoid((0.14, 0.12, 0.68), (0.035, 0.035, 0.05), seg=10, rings=6), 'glow', outline=False)
    l.add(cylinder((0.14, 0.12, 0.76), (0.14, 0.12, 0.79), 0.03, seg=10), 'brass')


def b_lantern_shelf(M):
    """FU-84 등불 진열장 (2×1): 밤 코너 RM-21 의 두 단 진열장 (윗면 0.78 — 밤 간식이 놓인다) · 윗단 위에 매단 종이 등불 셋(glow) · 아랫단 바구니"""
    m = M.part('shelf')
    W, D, H = 1.86, 0.72, 0.78
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), H / 2), (0.07, 0.07, H), bevel=0.012), 'woodDark')
    m.add(box((0, 0, H - 0.02), (W, D, 0.05), bevel=0.016), 'top')
    m.add(box((0, 0, 0.32), (W - 0.1, D - 0.1, 0.04), bevel=0.01), 'wood')
    m.add(box((0, D / 2 - 0.03, 0.55), (W - 0.1, 0.02, 0.44), bevel=0.006), 'wood')   # 뒤 판
    for x in (-0.55, 0.0, 0.55):   # 아랫단 바구니
        m.add(cylinder((x, 0, 0.34), (x, 0, 0.46), 0.17, 0.2, seg=14), 'basket')
    b = M.part('lanterns')
    yb = D / 2 - 0.04   # 뒤쪽 위에 걸어 둔다 (윗면 앞쪽은 물건 자리)
    for sx in (1, -1):
        b.add(cylinder((sx * (W / 2 - 0.05), yb, H), (sx * (W / 2 - 0.05), yb, H + 0.62), 0.014, seg=6), 'woodDark')
    b.add(cylinder((-W / 2 + 0.05, yb, H + 0.6), (W / 2 - 0.05, yb, H + 0.6), 0.008, seg=6), 'string')
    for k, x in enumerate((-0.6, 0.0, 0.6)):
        b.add(cylinder((x, yb, H + 0.6), (x, yb, H + 0.52), 0.004, seg=4), 'string')
        b.add(ellipsoid((x, yb, H + 0.42), (0.085, 0.085, 0.1), seg=14, rings=8), 'lamp' if k != 1 else 'lamp2')
        b.add(ellipsoid((x, yb - 0.01, H + 0.42), (0.05, 0.05, 0.065), seg=10, rings=6), 'glow', outline=False)
        for dz in (0.1, -0.1):
            b.add(cylinder((x, yb, H + 0.42 + dz), (x, yb, H + 0.42 + dz * 1.15), 0.045, seg=10), 'woodDark')
# ================================================================ M14 내 집 계단 (assets/furniture/fixtures — 가구 목록·아이템 표 밖, 증축한 방에 붙박이)
def _rail_line(m, a, b, h=0.78, posts=3, mat='wood'):
    """a→b 를 따라 기둥 + 손잡이 (바닥 높이 a.z·b.z 에서 h 위)"""
    a, b = V(a), V(b)
    for k in range(posts):
        t = k / max(1, posts - 1)
        p = a.lerp(b, t)
        m.add(box((p.x, p.y, p.z + h / 2), (0.07, 0.07, h), bevel=0.015), mat)
    m.add(cylinder(a + V((0, 0, h + 0.02)), b + V((0, 0, h + 0.02)), 0.035, seg=10), 'woodLight')


def b_home_stairs(M):
    """FU-67 나무 계단 (2×3, 1층 → 2층): 남쪽(-Y)에서 올라 북쪽 벽 쪽 1.7 높이에서 끝난다. 서쪽에 난간. 원점 = 발자국 가운데 바닥"""
    m = M.part('stairs')
    n, top, L, W = 6, 1.7, 2.92, 1.8
    run = L / n
    for i in range(n):
        y0 = -L / 2 + i * run
        z = (i + 1) * top / n
        m.add(box((0.05, y0 + run / 2, z / 2), (W - 0.1, run, z), bevel=0.02), 'woodDark')            # 계단 몸 (속이 찬 단)
        m.add(box((0.05, y0 + run / 2 - 0.02, z + 0.02), (W - 0.04, run + 0.06, 0.05), bevel=0.012), 'wood' if i % 2 else 'woodLight')   # 디딤판
    m.add(box((-W / 2 - 0.02, 0, top / 2 + 0.05), (0.08, L, 0.1), bevel=0.02, rot=rot_xyz(x=math.atan2(top, L))), 'woodDark')   # 옆판
    for k in range(4):
        t = k / 3
        y = -L / 2 + 0.2 + t * (L - 0.4)
        z = (y + L / 2) / L * top
        m.add(box((-W / 2, y, z + 0.42), (0.07, 0.07, 0.84), bevel=0.015), 'wood')
    m.add(cylinder((-W / 2, -L / 2 + 0.2, 0.9), (-W / 2, L / 2 - 0.2, top + 0.75), 0.035, seg=10), 'woodLight')


def b_attic_stairs(M):
    """FU-68 다락 계단 (1×2, 2층 → 다락): 가파른 나무 계단, 양옆 손잡이. 남쪽에서 올라 북쪽 1.6 높이. 원점 = 발자국 가운데 바닥"""
    m = M.part('stairs')
    n, top, L, W = 5, 1.6, 2.0, 0.84
    run = L / n
    for i in range(n):
        y0 = -L / 2 + i * run
        z = (i + 1) * top / n
        m.add(box((0, y0 + run / 2, z), (W - 0.12, run * 0.8, 0.05), bevel=0.012), 'woodLight')
    ang = math.atan2(top, L)
    for sx in (-1, 1):
        m.add(box((sx * W / 2, 0, top / 2 + 0.04), (0.07, math.hypot(L, top) * 0.98, 0.16), bevel=0.02, rot=rot_xyz(x=ang)), 'woodDark')
        m.add(cylinder((sx * W / 2, -L / 2 + 0.1, 0.75), (sx * W / 2, L / 2 - 0.05, top + 0.7), 0.03, seg=8), 'wood')
        for y in (-L / 2 + 0.12, L / 2 - 0.12):
            z = (y + L / 2) / L * top
            m.add(box((sx * W / 2, y, z + 0.38), (0.06, 0.06, 0.76), bevel=0.012), 'wood')


def _hole(m, w, d, steps, top=1.7):
    """바닥에 뚫린 아래층 계단 구멍: 어두운 바닥 + 내려가는 디딤판 몇 개 (북쪽이 높다)"""
    m.add(box((0, 0, 0.004), (w, d, 0.008), bevel=0.0), 'hole', outline=False)
    for k in range(steps):
        y = d / 2 - 0.25 - k * (d / (steps + 1))
        m.add(box((0, y, 0.012 - 0.002 * k), (w - 0.18, 0.16, 0.006), bevel=0.0), 'holeStep', outline=False)
    for sx in (-1, 1):   # 구멍 테두리 턱
        m.add(box((sx * (w / 2 + 0.02), 0, 0.02), (0.06, d + 0.06, 0.04), bevel=0.01), 'woodDark')
    for sy in (-1, 1):
        m.add(box((0, sy * (d / 2 + 0.02), 0.02), (w + 0.1, 0.06, 0.04), bevel=0.01), 'woodDark')


def b_stair_rail(M):
    """FU-69 계단 난간 (2×3, 2층의 내려가는 곳): 아래층 계단 구멍 + 남쪽·서쪽 난간. 서쪽 북쪽 끝(1칸)은 열려 있어 그쪽으로 걸어 내려간다"""
    m = M.part('rail')
    w, d = 1.8, 2.86
    _hole(m, w, d, 4)
    _rail_line(m, (-w / 2 - 0.02, -d / 2, 0), (w / 2, -d / 2, 0), posts=3)
    _rail_line(m, (-w / 2 - 0.02, -d / 2, 0), (-w / 2 - 0.02, d / 2 - 1.15, 0), posts=3)


def b_attic_hatch(M):
    """FU-70 다락 문 난간 (1×2, 다락의 내려가는 곳): 2층 계단 구멍 + 남쪽·동쪽 난간. 동쪽 북쪽 끝은 열려 있다"""
    m = M.part('rail')
    w, d = 0.84, 1.88
    _hole(m, w, d, 3)
    _rail_line(m, (-w / 2, -d / 2, 0), (w / 2 + 0.02, -d / 2, 0), posts=2)
    _rail_line(m, (w / 2 + 0.02, -d / 2, 0), (w / 2 + 0.02, d / 2 - 0.95, 0), posts=2)


def b_album_frame(M):
    """FU-71 추억 액자 (M15, 탁상): 작은 협탁 위 가로 사진틀. 'photo' 칸에 게임이 앨범 사진을 입힌다 (ui/album.js dress) — 사진 칸 위에는 아무것도 얹지 않는다."""
    m = M.part('table')
    side_table(m, top_z=0.5, w=0.52, d=0.42)
    p = M.part('frame')
    T = rot_xyz(x=-0.2)   # 위가 살짝 뒤로 기운다
    base = V((0, 0.02, 0.525))
    at = lambda x, y, z: base + T @ V((x, y, z))
    p.add(box(at(0, 0, 0.17), (0.48, 0.04, 0.34), bevel=0.02, rot=T), 'frame')
    p.add(box(at(0, -0.016, 0.17), (0.42, 0.01, 0.28), bevel=0.004, rot=T), 'mat')
    for sx, sz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):   # 모서리 사진 꽂이
        p.add(box(at(sx * 0.17, -0.024, 0.17 + sz * 0.105), (0.05, 0.004, 0.05), bevel=0.0, rot=T @ rot_xyz(y=sx * sz * 0.785)), 'corner')
    p.add(box((0, 0.14, 0.66), (0.05, 0.02, 0.26), bevel=0.006, rot=rot_xyz(x=0.42)), 'frame')   # 뒤 받침
    ph = M.part('photo')
    ph.add(box(at(0, -0.023, 0.17), (0.37, 0.004, 0.231), bevel=0.0, rot=T), 'photo')


def b_album_frame_wall(M):
    """FU-72 추억 벽 액자 (M15, 벽걸이): 나무 테 + 흰 바탕 + 'photo' 칸 (게임이 앨범 사진을 입힌다) + 테 위 작은 하트 핀."""
    m = M.part('frame')
    cz, W, H, Tk = 1.5, 0.84, 0.6, 0.06
    for cx, z, sx, sz in ((0, cz + H / 2 - Tk / 2, W, Tk), (0, cz - H / 2 + Tk / 2, W, Tk), (-W / 2 + Tk / 2, cz, Tk, H), (W / 2 - Tk / 2, cz, Tk, H)):
        m.add(box((cx, -0.04, z), (sx, 0.06, sz), bevel=0.014), 'frame')
    m.add(box((0, -0.025, cz), (W - Tk * 1.2, 0.02, H - Tk * 1.2), bevel=0.003), 'mat')
    m.add(ellipsoid((W / 2 - 0.07, -0.08, cz + H / 2 - 0.03), (0.03, 0.012, 0.026), seg=12, rings=6), 'pin')
    m.add(ellipsoid((W / 2 - 0.09, -0.08, cz + H / 2 - 0.015), (0.022, 0.012, 0.02), seg=10, rings=6), 'pin')
    m.add(ellipsoid((W / 2 - 0.05, -0.08, cz + H / 2 - 0.015), (0.022, 0.012, 0.02), seg=10, rings=6), 'pin')
    nail = V((0, -0.02, cz + H / 2 + 0.14))
    for sx in (1, -1):
        m.add(cylinder((sx * 0.3, -0.03, cz + H / 2 - 0.02), nail, 0.005, seg=6), 'string')
    m.add(ellipsoid(nail, (0.014, 0.014, 0.014), seg=8, rings=6), 'string')
    ph = M.part('photo')
    ph.add(box((0, -0.037, cz), (0.6, 0.004, 0.375), bevel=0.0), 'photo')



# ================================================================ 요청 9 박물관 관 붙박이 (FU-85–88, assets/furniture/fixtures)
def b_glass_case(M):
    """FU-85 유리 진열장 (1×1): 나무 받침장 위 유리 상자 (뚜껑 없이 위 테만 — 위에서 보는 카메라에 안이 보이게) · 놋쇠 이름판.
    화석·바다 생물·작은 전시물은 게임이 윗면(0.74)에 놓는다."""
    W, H0, H1 = 0.84, 0.72, 0.5
    m = M.part('case')
    m.add(box((0, 0, H0 / 2), (W, W, H0), bevel=0.03), 'wood')
    m.add(box((0, 0, H0 + 0.015), (W + 0.04, W + 0.04, 0.03), bevel=0.01), 'woodDark')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - 0.02), sy * (W / 2 - 0.02), H0 + H1 / 2), (0.03, 0.03, H1), bevel=0.006), 'brass')
    for sy in (1, -1):
        m.add(box((0, sy * (W / 2 - 0.02), H0 + H1), (W, 0.03, 0.03), bevel=0.006), 'brass')
        m.add(box((sy * (W / 2 - 0.02), 0, H0 + H1), (0.03, W, 0.03), bevel=0.006), 'brass')
    g = M.part('glass')
    for sy in (1, -1):
        g.add(box((0, sy * (W / 2 - 0.02), H0 + H1 / 2), (W - 0.05, 0.012, H1 - 0.03), bevel=0.002), 'caseGlass', outline=False)
        g.add(box((sy * (W / 2 - 0.02), 0, H0 + H1 / 2), (0.012, W - 0.05, H1 - 0.03), bevel=0.002), 'caseGlass', outline=False)
    m.add(box((0, -W / 2 - 0.012, H0 - 0.14), (0.3, 0.02, 0.08), bevel=0.006), 'brass')
    m.add(box((0, 0, H0 + 0.035), (W - 0.12, W - 0.12, 0.02), bevel=0.004), 'cloth')


def b_wall_tank(M):
    """FU-86 대형 수조 (3×1, 벽에 붙여 놓는 바닥 붙박이): 나무 받침장 · 큰 물 상자(뚜껑 없이 테두리) · 자갈 · 물풀 · 돌 · 거품.
    물고기·바다 생물은 게임이 넣는다 (층 0.8 · 1.25)."""
    W, D, B, H = 2.9, 0.86, 0.5, 1.15
    m = M.part('frame')
    m.add(box((0, 0, B / 2), (W, D, B), bevel=0.03), 'frame')
    m.add(box((0, 0, B + 0.02), (W + 0.04, D + 0.04, 0.04), bevel=0.01), 'brass')
    t = 0.045
    for sx in (1, -1, 0.333, -0.333):
        for sy in (1, -1):
            m.add(box((sx * (W / 2 - t / 2), sy * (D / 2 - t / 2), B + H / 2), (t, t, H), bevel=0.008), 'frame')
    for sy in (1, -1):
        m.add(box((0, sy * (D / 2 - t / 2), B + H), (W, t, t), bevel=0.008), 'frame')
    for sx in (1, -1):
        m.add(box((sx * (W / 2 - t / 2), 0, B + H), (t, D, t), bevel=0.008), 'frame')
    m.add(box((0, -D / 2 - 0.012, B - 0.15), (0.42, 0.02, 0.1), bevel=0.006), 'brass')
    w = M.part('water')
    w.add(box((0, 0, B + 0.06), (W - 0.06, D - 0.06, 0.06), bevel=0.01), 'gravel')
    w.add(box((0, 0, B + 0.09 + (H - 0.2) / 2), (W - 0.08, D - 0.08, H - 0.2), bevel=0.01), 'tankWater', outline=False)
    d = M.part('deco')
    rnd = random.Random(86)
    for k in range(10):
        x = -W / 2 + 0.2 + k * (W - 0.4) / 9
        y = D / 2 - 0.14 + rnd.uniform(-0.04, 0.03)
        hgt, ph = rnd.uniform(0.35, 0.75), rnd.uniform(0, TAU)
        pts = [V((x + 0.04 * math.sin(ph + i * 1.3), y, B + 0.09 + i * hgt / 6)) for i in range(7)]
        d.add(rail(pts, [0.024 * (1 - i / 7) + 0.006 for i in range(7)], seg=8, flat=0.5), 'seaweed')
    for k in range(5):
        d.add(ellipsoid((-W / 2 + 0.35 + k * (W - 0.7) / 4, rnd.uniform(0.0, 0.2), B + 0.11), (rnd.uniform(0.09, 0.14), rnd.uniform(0.07, 0.11), 0.07), seg=14, rings=8), 'rock')
    for k in range(6):
        d.add(ellipsoid((W / 2 - 0.3, -0.05, B + 0.35 + k * 0.13), (0.018 + 0.004 * k,) * 3, seg=8, rings=5), 'bubble')


def b_art_frame(M):
    """FU-87 미술관 그림 액자 (벽, 1칸): 금빛 테 · 빈 캔버스(게임이 그림을 얹는다) · 위 작은 그림 등(밤에 켜짐) · 놋쇠 이름판.
    원점 = 벽면 바닥, 앞 -Y. 그림 가운데 높이 1.5."""
    W, H, cz = 0.86, 0.68, 1.5
    m = M.part('frame')
    m.add(box((0, -0.03, cz), (W + 0.12, 0.05, H + 0.12), bevel=0.02), 'gold')
    m.add(box((0, -0.058, cz), (W, 0.012, H), bevel=0.003), 'canvas', outline=False)
    for sx in (1, -1):
        for sz in (1, -1):
            m.add(ellipsoid((sx * (W / 2 + 0.04), -0.06, cz + sz * (H / 2 + 0.04)), (0.035, 0.02, 0.035), seg=10, rings=6), 'gold')
    m.add(box((0, -0.03, cz - H / 2 - 0.2), (0.24, 0.02, 0.07), bevel=0.006), 'brass')
    arm0, arm1 = V((0, -0.02, cz + H / 2 + 0.12)), V((0, -0.2, cz + H / 2 + 0.2))
    m.add(cylinder(arm0, arm1, 0.012, seg=8), 'brass')
    m.add(cone(arm1 + V((0, 0, 0.03)), arm1 + V((0, -0.05, -0.05)), 0.06, 0.035, seg=14), 'brass')
    m.add(ellipsoid(arm1 + V((0, -0.035, -0.035)), (0.03, 0.03, 0.02), seg=10, rings=6), 'glow', outline=False)


def b_star_projector(M):
    """FU-88 천체 투영기 (2×2, 별자리관 가운데): 둥근 받침 · 기둥 · 양쪽 별 공(작은 구멍 점이 밤처럼 빛남) · 놋쇠 고리."""
    m = M.part('base')
    m.add(cylinder((0, 0, 0), (0, 0, 0.12), 0.78, 0.74, seg=32), 'metal')
    m.add(cylinder((0, 0, 0.12), (0, 0, 0.16), 0.6, seg=32), 'brass')
    m.add(cylinder((0, 0, 0.16), (0, 0, 0.82), 0.12, 0.09, seg=16), 'metal')
    m.add(box((0, 0, 0.88), (0.22, 0.22, 0.14), bevel=0.03), 'metal')
    p = M.part('globes')
    rnd = random.Random(88)
    for sy in (1, -1):
        c = V((0, sy * 0.36, 1.02 + sy * 0.06))
        p.add(cylinder(V((0, 0, 0.92)), c, 0.07, seg=12), 'metal')
        p.add(ellipsoid(c, (0.24, 0.24, 0.24), seg=24, rings=14), 'projector')
        p.add(annulus(c, 0.24, 0.27, axis=(0, 1, 0), thick=0.03, seg=28), 'brass')
        for k in range(16):
            th, ph = rnd.uniform(0, TAU), rnd.uniform(-1.2, 1.3)
            n = V((math.cos(th) * math.cos(ph), math.sin(th) * math.cos(ph), math.sin(ph)))
            p.add(ellipsoid(c + n * 0.242, (0.018,) * 3, seg=6, rings=4), 'glow', outline=False)
    m.add(box((0, -0.62, 0.2), (0.34, 0.03, 0.1), bevel=0.006), 'brass')


# ================================================================ M13 별 조각 가구 FU-63–66 (13차 보드 wave13 D146-A, 별 조각 레시피로만)
def b_star_lamp(M):
    """FU-63 별 조각 램프: 하얀 둥근 받침 · 가는 기둥 · 별 셋을 모은 등갓 (가운데 큰 별이 glow — 밤에 켜짐)"""
    m = M.part('lamp')
    m.add(cylinder((0, 0, 0), (0, 0, 0.06), 0.2, 0.19, seg=24), 'base')
    m.add(cylinder((0, 0, 0.06), (0, 0, 0.78), 0.025, seg=10), 'metal')
    m.add(annulus((0, 0, 0.06), 0.13, 0.17, thick=0.01, seg=24), 'metal')
    m.add(star_shape((0, 0, 0.95), 0.2, 0.07, puff=0.3), 'glow')
    for k, (x, z, r, col) in enumerate(((-0.17, 0.82, 0.08, 'starPink'), (0.18, 0.84, 0.075, 'starBlue'))):
        m.add(star_shape((x, 0.02, z), r, 0.035, rot=rot_xyz(y=0.4 - 0.8 * k), puff=0.25), col)
        m.add(cylinder((0, 0, 0.78), (x * 0.8, 0.015, z - 0.02), 0.008, seg=6), 'metal')


def b_star_clock(M):
    """FU-64 별빛 벽시계 (벽): 남색 둥근 판 · 금빛 테 · 12시 자리에 큰 별, 시각 자리에 작은 별 · 바늘 둘 (게임이 시각에 맞춰 돌림)"""
    m = M.part('clock')
    cz, R = 1.55, 0.28
    m.add(cylinder((0, 0, cz), (0, -0.07, cz), R, seg=40), 'rim')
    m.add(cylinder((0, -0.07, cz), (0, -0.08, cz), R * 0.86, seg=40), 'face')
    for k in range(12):
        a = TAU * k / 12
        if k == 0:
            continue
        r = 0.018 if k % 3 == 0 else 0.011
        m.add(star_shape((math.sin(a) * 0.19, -0.086, cz + math.cos(a) * 0.19), r, 0.008, puff=0.2), 'tick')
    m.add(star_shape((0, -0.06, cz + R + 0.04), 0.09, 0.04, puff=0.25), 'glow')
    for sx in (1, -1):
        m.add(star_shape((sx * 0.12, -0.05, cz + R - 0.01), 0.04, 0.025, rot=rot_xyz(y=sx * 0.5), puff=0.2), 'tick')
    m.add(ellipsoid((0, -0.1, cz), (0.02, 0.01, 0.02), seg=10, rings=6), 'hand')
    hh = M.part('hourHand', pivot=(0, -0.092, cz))
    hh.add(box((0, -0.092, cz + 0.05), (0.03, 0.008, 0.12), bevel=0.004), 'hand')
    mh = M.part('minuteHand', pivot=(0, -0.098, cz))
    mh.add(box((0, -0.098, cz + 0.075), (0.018, 0.008, 0.18), bevel=0.003), 'hand')


def b_star_chair(M):
    """FU-65 별 의자: 다리 넷 위 둥근 방석 · 등받이가 커다란 별 모양 (별 끝 셋이 위로)"""
    m = M.part('chair')
    sh = 0.44
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(cylinder((sx * 0.17, sy * 0.15, 0), (sx * 0.15, sy * 0.13, sh - 0.04), 0.03, 0.025, seg=10), 'wood')
    m.add(cylinder((0, 0, sh - 0.06), (0, 0, sh - 0.02), 0.25, seg=28), 'wood')
    m.add(ellipsoid((0, 0, sh), (0.24, 0.23, 0.05), seg=28, rings=10), 'cushion')
    m.add(star_shape((0, 0.2, sh + 0.33), 0.3, 0.07, rot=rot_xyz(x=-0.12), puff=0.18), 'star')
    m.add(star_shape((0, 0.16, sh + 0.33), 0.1, 0.03, rot=rot_xyz(x=-0.12), puff=0.25), 'starLight')
    for sx in (1, -1):
        m.add(cylinder((sx * 0.12, 0.17, sh - 0.02), (sx * 0.1, 0.2, sh + 0.12), 0.022, seg=8), 'wood')


def b_star_mobile(M):
    """FU-66 별 모빌: 둥근 받침 · 휜 기둥 · 끝에서 늘어진 나무 막대 둘에 별 조각 다섯이 줄에 매달림 (가운데 별 glow)"""
    m = M.part('stand')
    m.add(cylinder((0, 0, 0), (0, 0, 0.05), 0.18, 0.17, seg=24), 'base')
    arm = bezier(V((0, 0.05, 0.05)), V((0, 0.05, 1.1)), V((0, 0.0, 1.5)), V((0, -0.32, 1.5)), 14)
    m.add(tube(arm, [0.022] * len(arm), seg=8), 'wood')
    top = V((0, -0.32, 1.47))
    m.add(cylinder(top, top - V((0, 0, 0.12)), 0.004, seg=6), 'string', outline=False)
    for rot, L in ((0.0, 0.36), (math.pi / 2, 0.26)):
        c = top - V((0, 0, 0.12 + (0.0 if rot == 0 else 0.22)))
        d = V((math.cos(rot), math.sin(rot), 0))
        m.add(cylinder(c - d * L / 2, c + d * L / 2, 0.009, seg=6), 'wood')
        for k, sgn in enumerate((1, -1)):
            p = c + d * sgn * L / 2
            drop = 0.14 + 0.06 * k + (0.1 if rot else 0)
            m.add(cylinder(p, p - V((0, 0, drop)), 0.003, seg=4), 'string', outline=False)
            col = ('starPink', 'starBlue', 'star', 'starPink')[k + (2 if rot else 0)]
            m.add(star_shape(p - V((0, 0, drop + 0.05)), 0.06, 0.025, rot=rot_xyz(z=rot), puff=0.25), col)
    c = top - V((0, 0, 0.12))
    m.add(cylinder(c, c - V((0, 0, 0.42)), 0.003, seg=4), 'string', outline=False)
    m.add(star_shape(c - V((0, 0, 0.5)), 0.09, 0.035, puff=0.3), 'glow')


BUILDERS = {
    'home-stairs': b_home_stairs, 'attic-stairs': b_attic_stairs, 'stair-rail': b_stair_rail, 'attic-hatch': b_attic_hatch,   # M14 내 집 계단 FU-67–70
    'album-frame': b_album_frame, 'album-frame-wall': b_album_frame_wall,   # M15 추억 액자 FU-71–72
    'star-lamp': b_star_lamp, 'star-clock': b_star_clock, 'star-chair': b_star_chair, 'star-mobile': b_star_mobile,
    'glow-star-lamp': b_glow_star_lamp, 'moon-lamp': b_moon_lamp, 'firefly-jar': b_firefly_jar, 'star-rug': b_star_rug, 'crystal-ball': b_crystal_ball,
    'paint-easel': b_paint_easel, 'sea-chart-frame': b_sea_chart_frame, 'star-telescope': b_star_telescope,
    'outdoor-bench': b_outdoor_bench, 'garden-lamp': b_garden_lamp, 'flower-pots': b_flower_pots, 'picnic-table': b_picnic_table,
    'log-chair': b_log_chair, 'log-table': b_log_table, 'wood-bed': b_wood_bed, 'campfire': b_campfire, 'woodpile': b_woodpile,
    'snowman-lamp': b_snowman_lamp,
    'harvest-basket': b_harvest_basket,
    'wind-chime': b_wind_chime,
    'cherry-lamp': b_cherry_lamp,
    'floor-lamp': b_floor_lamp, 'plant-pot': b_plant_pot, 'round-rug': b_round_rug, 'bookshelf': b_bookshelf, 'radio': b_radio,
    'sofa': b_sofa, 'wardrobe': b_wardrobe, 'wall-clock': b_wall_clock, 'fish-tank': b_fish_tank, 'bug-case': b_bug_case,
    'picture-frame': b_picture_frame, 'villager-photo': b_villager_photo, 'festival-photo': b_festival_photo, 'shell-curtain': b_shell_curtain,
    'fruit-chair': b_fruit_chair, 'dino-model': b_dino_model,
    'surfboard': b_surfboard, 'ball-basket': b_ball_basket, 'cushion-bed': b_cushion_bed, 'bone-cushion': b_bone_cushion,
    'flower-shelf': b_flower_shelf, 'terrarium': b_terrarium, 'rod-rack': b_rod_rack, 'wood-stove': b_wood_stove,
    'kitchen-counter': b_kitchen_counter, 'fruit-basket': b_fruit_basket, 'umbrella-stand': b_umbrella_stand,
    'lotus-chair': b_lotus_chair, 'birthday-cake': b_birthday_cake,
    # 상점·박물관 붙박이 (assets/furniture/fixtures, --out)
    'display-stand': b_display_stand, 'shop-counter': b_shop_counter, 'museum-desk': b_museum_desk, 'fossil-pedestal': b_fossil_pedestal,
    'tool-stand': b_tool_stand, 'seed-shelf': b_seed_shelf, 'long-tank': b_long_tank, 'long-terrarium': b_long_terrarium,
    'clothes-rack': b_clothes_rack,   # 11차 D102-A 도토리상점 옷 진열대 FU-54
    'tarot-table': b_tarot_table, 'candle-stand': b_candle_stand, 'star-drape': b_star_drape,   # P44 새벽 천막 붙박이 FU-60–62
    'display-cover': b_display_cover, 'cellar-door': b_cellar_door, 'garden-door': b_garden_door,   # 실내 전수 — 도토리상점 낮/밤 매장 붙박이 FU-79–84
    'plant-shelf': b_plant_shelf, 'honesty-box': b_honesty_box, 'lantern-shelf': b_lantern_shelf,
    'glass-case': b_glass_case, 'wall-tank': b_wall_tank, 'art-frame': b_art_frame, 'star-projector': b_star_projector,   # 요청 9 박물관 관 붙박이 FU-85–88
}
import night_special_furniture; BUILDERS.update(night_special_furniture.builders(globals()))   # P54 밤 특별 상점 가구 FU-73·75·76·78 + 붙박이 FU-74·77
import contest_furniture; BUILDERS.update(contest_furniture.builders(globals()))   # M18-P3 대회 트로피 FU-89–91
import seasonal_furniture; BUILDERS.update(seasonal_furniture.builders(globals()))   # M18-P4 계절 가구 FU-92–104 (D196-A)
import story_furniture; BUILDERS.update(story_furniture.builders(globals()))   # M19-P2 사연 답례 가구 FU-105–108 (D201-A)
import visit_furniture; BUILDERS.update(visit_furniture.builders(globals()))   # M21-P1 친구 섬 구경 기념 가구 FU-109–112 (D287-A)
import farm_furniture; BUILDERS.update(farm_furniture.builders(globals()))   # M22-P2 조리대 · 채소 바구니 · 레시피 책장 FU-125–127 (D291-A)
import keepsake_furniture; BUILDERS.update(keepsake_furniture.builders(globals()))   # 주민만의 선물 절친 기념 가구 FU-113–124 (fest-bond-gifts)


def build(palette, suffix='', offset=(0, 0, 0)):
    M = Model(SLUG, palette, suffix, offset)
    BUILDERS[KIND](M)
    M.finish(scene)
    M.root.scale = (P.get('scale', 1.0),) * 3
    return M


# ================================================================ 만들기 · 동작 · 내보내기
scene = reset_scene()
main = build(PAL)
objects = list(main.objects.values())

ANIMS = {
    'sway': (48, lambda t: ((0.09 * math.sin(TAU * t), 0.05 * math.sin(TAU * t + 1.3), 0), None)),   # 8차 풍경 (FU-44)
    'flicker': (24, lambda t: ((0, 0, 0.1 * math.sin(TAU * t)), (1 + 0.08 * math.sin(TAU * 2 * t), 1 + 0.08 * math.sin(TAU * 2 * t), 1 + 0.15 * math.sin(TAU * 3 * t + 1)))),
}
ANIM_TARGET = {'flicker': ('flame',), 'sway': ('chime',)}
anim_names = []
for name in spec.get('animations', []):
    target = next((main.objects[t] for t in ANIM_TARGET.get(name, ()) if t in main.objects), None)
    if target is None:
        continue
    frames, fn = ANIMS[name]
    target.rotation_mode = 'XYZ'
    target.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    target.animation_data.action = act
    try:
        if act.slots and target.animation_data.action_slot is None:
            target.animation_data.action_slot = act.slots[0]
    except AttributeError:
        pass
    for f in range(frames + 1):
        rot, scl = fn(f / frames)
        target.rotation_euler = rot
        target.keyframe_insert('rotation_euler', frame=f)
        if scl:
            target.scale = scl
            target.keyframe_insert('scale', frame=f)
    track = target.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, act)
    track.mute = True
    target.animation_data.action = None
    target.rotation_euler = (0, 0, 0)
    target.scale = (1, 1, 1)
    anim_names.append((name, frames))

glb_path = os.path.join(OUT['models'], SLUG + '.glb')
for o in scene.objects:
    o.select_set(o in objects or o is main.root)
bpy.context.view_layer.objects.active = main.root
try:
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=bool(anim_names), export_animation_mode='ACTIONS', export_yup=True)
except TypeError as e:
    print('[build] 일부 내보내기 옵션을 지원하지 않아 기본값으로 다시 시도:', e)
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format='GLB', use_selection=True)

bpy.context.view_layer.update()
lo, hi = world_bounds(objects)
size = hi - lo
tris = 0
for o in objects:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
stats = {
    'id': spec['id'], 'slug': SLUG, 'item': spec.get('item'), 'name': spec['name'], 'category': spec['category'], 'kind': KIND,
    'version': spec.get('version'), 'place': spec.get('place', 'floor'),
    'triangles': tris, 'parts': len(objects), 'materials': sorted({m.name for o in objects for m in o.data.materials}),
    'objects': sorted(main.objects.keys()),
    'animations': {n: {'frames': f, 'seconds': round(f / 24, 2)} for n, f in anim_names},
    'size': [round(size.x, 2), round(size.y, 2), round(hi.z, 2)],
    'bounds': [[round(lo.x, 3), round(lo.y, 3), round(lo.z, 3)], [round(hi.x, 3), round(hi.y, 3), round(hi.z, 3)]],
    'footprint': spec.get('footprint') or [max(1, math.ceil(size.x - 0.05)), max(1, math.ceil(size.y - 0.05))],
    'glbBytes': os.path.getsize(glb_path), 'blender': bpy.app.version_string,
}
fw, fd = stats['footprint']
if spec.get('place', 'floor') == 'floor' and (size.x > fw + 0.02 or size.y > fd + 0.02):
    print(f'[build] 경고: 모델({size.x:.2f}×{size.y:.2f})이 발자국 {fw}×{fd} 보다 크다')

# ================================================================ 렌더
if DO_RENDER:
    R = lambda name: os.path.join(OUT['renders'], f'{SLUG}_{name}.png')
    FLAT = set(spec.get('style', {}).get('flat', []))
    width = spec.get('style', {}).get('outlineWidth', 0.01)
    for m in list(bpy.data.materials):
        if 'hex' in m:
            toonify(m, flat=m.name.split('@')[0] in FLAT)
    add_outlines(scene, objects, width)
    cam, target = setup_render(scene)
    center = (lo + hi) / 2
    radius = max(size.length / 2, 0.25)

    aim(cam, target, center, 35, 30, ortho_scale=radius * 2.1)
    shot(scene, R('main'), 640, 640)
    thumbnail(R('main'), R('thumb'))
    aim(cam, target, center, 0, 6, ortho_scale=max(size.x, size.z) * 1.25 + 0.1)
    shot(scene, R('front'), 640, 640)
    aim(cam, target, center, 0, 89.5, ortho_scale=max(size.x, size.y) * 1.25 + 0.1)
    shot(scene, R('top'), 640, 640)

    variants = [(k, v) for k, v in spec.get('variants', {}).items()]
    if variants:   # 같은 모양에 색만 바꾼 변형을 옆으로 나란히
        gap = max(size.x, size.y) * 1.2 + 0.2
        start = -gap * (len(variants) - 1) / 2
        main.root.location = (10000, 0, 0)
        extras = []
        for i, (key, var) in enumerate(variants):
            extras.append(build({**PAL, **var.get('palette', {})}, suffix='@' + key, offset=(start + i * gap, 0, 0)))
        for m in bpy.data.materials:
            if '@' in m.name and 'hex' in m:
                toonify(m, flat=m.name.split('@')[0] in FLAT)
        for vm in extras:
            add_outlines(scene, list(vm.objects.values()), width)
        span = gap * (len(variants) - 1) + max(size.x, size.y)
        aim(cam, target, V((0, center.y, center.z)), 30, 22, ortho_scale=max(span * 1.05, radius * 2.2))
        shot(scene, R('variants'), 1280, 560)
        for vm in extras:
            for o in list(vm.root.children_recursive) + [vm.root]:
                bpy.data.objects.remove(o, do_unlink=True)
        main.root.location = (0, 0, 0)

blend_path = os.path.join(OUT['blender'], SLUG + '.blend')
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
stats['renders'] = sorted(f for f in os.listdir(OUT['renders']) if f.startswith(SLUG + '_'))
json.dump(stats, open(os.path.join(OUT['models'], SLUG + '.stats.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('[build] 완료:', json.dumps({k: stats[k] for k in ('slug', 'triangles', 'size', 'footprint')}, ensure_ascii=False))
