"""M22-P2 텃밭과 부엌 가구 빌더 (FU-125–127, 18차 검수 보드 wave18 D291-A · D292-A)

build_furniture.py 가 BUILDERS 를 만든 뒤 한 줄로 부른다:
    import farm_furniture; BUILDERS.update(farm_furniture.builders(globals()))

가구 (assets/furniture, 아이템 furn.*, 표 assets/data/furniture-sets.json farm):
  조리대 FU-125 (바닥 2×1 — 화구 둘 · 냄비 · 도마, 집 안·밖, Space → 요리 창 UI-47)
  채소 바구니 FU-126 (바닥 1×1 — 거둔 채소 장식) · 레시피 책장 FU-127 (바닥 1×1 — 요리 열둘을 모으면 기념)
좌표: Blender Z-up, 정면 = -Y, 1.0 = 한 칸, 원점 = 발자국 가운데 바닥.
"""
import math

HELPERS = ('V', 'box', 'cylinder', 'cone', 'ellipsoid', 'tube', 'jitter', 'rot_xyz', 'P', 'TAU')


def b_kitchen_stove(M):
    """FU-125 조리대 (2×1): 나무 몸통 + 타일 윗판, 왼쪽 화구 둘(냄비 · 프라이팬), 오른쪽 도마와 칼·당근, 뒤 작은 양념 선반."""
    m = M.part('body')
    H = 0.78 * P.get('height', 1)
    m.add(box((0, 0, H / 2 - 0.02), (1.84, 0.74, H - 0.04), bevel=0.03), 'wood')
    m.add(box((0, 0, H - 0.01), (1.9, 0.8, 0.06), bevel=0.02), 'top')
    for sx in (-0.46, 0.46):   # 문짝 둘
        m.add(box((sx, -0.375, H * 0.45), (0.78, 0.02, H * 0.62), bevel=0.02), 'woodLight')
        m.add(ellipsoid((sx + (0.3 if sx < 0 else -0.3), -0.395, H * 0.55), (0.025, 0.015, 0.025), seg=10, rings=5), 'brass')
    m.add(box((0, -0.38, 0.04), (1.8, 0.02, 0.06), bevel=0.01), 'woodDark')
    # 화구 둘 (왼쪽)
    fire = M.part('fire')
    for k, x in enumerate((-0.68, -0.28)):
        fire.add(cylinder((x, 0, H + 0.02), (x, 0, H + 0.035), 0.15, seg=20), 'iron')
        for a in range(4):
            ang = TAU * a / 4
            fire.add(box((x + math.cos(ang) * 0.1, math.sin(ang) * 0.1, H + 0.045), (0.12, 0.025, 0.015), bevel=0.004, rot=rot_xyz(z=ang)), 'ironDark', outline=False)
        fire.add(ellipsoid((x, 0, H + 0.04), (0.05, 0.05, 0.01), seg=12, rings=4), 'glow', outline=False)
    # 냄비 (첫 화구)
    pot = M.part('pot')
    x = -0.68
    pot.add(cylinder((x, 0, H + 0.05), (x, 0, H + 0.24), 0.13, 0.14, seg=20), 'pot')
    pot.add(cylinder((x, 0, H + 0.24), (x, 0, H + 0.255), 0.145, seg=20), 'potDark')
    pot.add(ellipsoid((x, 0, H + 0.24), (0.12, 0.12, 0.012), seg=18, rings=4), 'soup', outline=False)
    for sx in (-1, 1):
        pot.add(box((x + sx * 0.16, 0, H + 0.2), (0.06, 0.03, 0.025), bevel=0.008), 'potDark')
    pot.add(tube([V((x + 0.03, 0.02, H + 0.22)), V((x + 0.06, 0.04, H + 0.36))], [0.01, 0.008], seg=6), 'woodLight')   # 국자
    for k in range(3):   # 김
        pot.add(ellipsoid((x - 0.03 + k * 0.03, -0.02, H + 0.34 + k * 0.07), (0.04 - k * 0.008, 0.03, 0.03), seg=10, rings=5), 'steam', outline=False)
    # 프라이팬 (둘째 화구)
    pan = M.part('pan')
    x = -0.28
    pan.add(cylinder((x, 0, H + 0.05), (x, 0, H + 0.09), 0.12, 0.13, seg=20), 'iron')
    pan.add(ellipsoid((x, 0, H + 0.085), (0.11, 0.11, 0.01), seg=18, rings=4), 'ironDark', outline=False)
    pan.add(tube([V((x + 0.12, -0.04, H + 0.08)), V((x + 0.32, -0.16, H + 0.1))], [0.018, 0.016], seg=8), 'woodDark')
    pan.add(ellipsoid((x - 0.02, 0.02, H + 0.1), (0.04, 0.035, 0.015), seg=10, rings=5), 'egg', outline=False)
    pan.add(ellipsoid((x - 0.02, 0.02, H + 0.112), (0.016, 0.016, 0.01), seg=8, rings=4), 'yolk', outline=False)
    # 도마 · 칼 · 당근 (오른쪽)
    cb = M.part('board')
    bx = 0.42
    cb.add(box((bx, -0.02, H + 0.035), (0.5, 0.32, 0.03), bevel=0.012), 'board')
    cb.add(box((bx + 0.1, -0.06, H + 0.055), (0.22, 0.04, 0.008), bevel=0.003, rot=rot_xyz(z=0.25)), 'blade', outline=False)
    cb.add(box((bx - 0.04, -0.1, H + 0.06), (0.09, 0.03, 0.02), bevel=0.006, rot=rot_xyz(z=0.25)), 'woodDark')
    cb.add(cone((bx - 0.08, 0.06, H + 0.07), (bx + 0.1, 0.08, H + 0.065), 0.03, 0.006, seg=10), 'carrot')
    for k in range(3):
        cb.add(cylinder((bx + 0.15 + k * 0.035, 0.07, H + 0.05), (bx + 0.15 + k * 0.035, 0.07, H + 0.058), 0.025, seg=10), 'carrot', outline=False)
    cb.add(ellipsoid((bx - 0.17, 0.07, H + 0.09), (0.05, 0.03, 0.04), rot=rot_xyz(z=0.4), seg=8, rings=4), 'leaf')
    # 뒤 양념 선반
    sh = M.part('shelf')
    sh.add(box((0.55, 0.36, H + 0.24), (0.72, 0.06, 0.03), bevel=0.01), 'woodDark')
    for k, mat in enumerate(('jarA', 'jarB', 'jarC', 'jarA')):
        jx = 0.3 + k * 0.17
        sh.add(cylinder((jx, 0.36, H + 0.255), (jx, 0.36, H + 0.36), 0.04, seg=12), mat)
        sh.add(cylinder((jx, 0.36, H + 0.36), (jx, 0.36, H + 0.38), 0.043, seg=12), 'woodLight')
    for sx in (0.22, 0.88):
        sh.add(box((sx, 0.37, H + 0.12), (0.03, 0.03, 0.24), bevel=0.006), 'woodDark')


def b_veg_basket(M):
    """FU-126 채소 바구니 (1×1): 엮은 둥근 바구니에 당근 · 토마토 · 감자 · 밀 다발, 옆에 작은 호박 하나."""
    m = M.part('basket')
    r, h = 0.3, 0.26
    m.add(cylinder((0, 0, 0), (0, 0, h), r * 0.85, r, seg=24), 'basket')
    for k in range(4):   # 엮은 띠
        z = 0.05 + k * 0.055
        pts = [V((math.cos(a) * (r * 0.86 + z * 0.55), math.sin(a) * (r * 0.86 + z * 0.55), z)) for a in (TAU * i / 24 for i in range(24))]
        m.add(tube(pts, [0.012] * 24, seg=6, closed=True), 'basketDark', outline=False)
    rim = [V((math.cos(a) * r, math.sin(a) * r, h)) for a in (TAU * i / 28 for i in range(28))]
    m.add(tube(rim, [0.025] * 28, seg=8, closed=True), 'basketDark')
    m.add(tube([V((-r * 0.9, 0, h)), V((-0.15, 0, h + 0.32)), V((0.15, 0, h + 0.32)), V((r * 0.9, 0, h))], [0.02] * 4, seg=8), 'basketDark')
    v = M.part('veg')
    for (x, y, rr, mat) in ((-0.1, -0.06, 0.08, 'tomato'), (0.08, -0.1, 0.075, 'potato'), (0.12, 0.06, 0.07, 'tomato'), (-0.06, 0.1, 0.07, 'potato')):
        v.add(jitter(ellipsoid((x, y, h + 0.02), (rr, rr, rr * 0.85), seg=12, rings=8), 0.003, 3), mat)
    for k in range(3):
        a = 0.6 + k * 0.25
        v.add(cone((0.0 + k * 0.04, -0.02, h - 0.02), (0.0 + k * 0.04 + math.cos(a) * 0.04, -0.02, h + 0.28), 0.028, 0.008, seg=10), 'carrot')
        v.add(ellipsoid((0.0 + k * 0.04 + math.cos(a) * 0.04, -0.02, h + 0.32), (0.03, 0.02, 0.05), seg=8, rings=4), 'leaf')
    for k in range(5):
        x = -0.2 + k * 0.025
        v.add(cylinder((x, 0.05, h - 0.05), (x - 0.06, 0.08, h + 0.3), 0.006, seg=5), 'wheat', outline=False)
        v.add(ellipsoid((x - 0.065, 0.082, h + 0.34), (0.018, 0.018, 0.05), seg=8, rings=5), 'wheat')
    pk = M.part('pumpkin')
    c = V((0.3, -0.28, 0.1))
    body = ellipsoid(c, (0.13, 0.13, 0.1), seg=18, rings=10)
    for vv in body.verts:
        d = vv.co - c
        a = math.atan2(d.y, d.x)
        k = 1 - 0.07 * (0.5 + 0.5 * math.cos(a * 8))
        vv.co.x, vv.co.y = c.x + d.x * k, c.y + d.y * k
    pk.add(body, 'pumpkin')
    pk.add(cylinder(c + V((0, 0, 0.09)), c + V((0.01, 0, 0.14)), 0.018, 0.012, seg=8), 'basketDark')


def b_recipe_shelf(M):
    """FU-127 레시피 책장 (1×1): 낮은 두 칸 책장 — 아래 칸 요리 책 여럿, 위 칸 펼친 레시피 책 받침 + 작은 냄비 장식, 위에 걸린 국자 셋."""
    m = M.part('shelf')
    W, D, H = 0.86, 0.36, 1.0 * P.get('height', 1)
    m.add(box((-W / 2 + 0.03, 0, H / 2), (0.05, D, H), bevel=0.012), 'wood')
    m.add(box((W / 2 - 0.03, 0, H / 2), (0.05, D, H), bevel=0.012), 'wood')
    m.add(box((0, D / 2 - 0.015, H / 2), (W, 0.03, H), bevel=0.01), 'woodDark')
    for z in (0.03, H * 0.48, H - 0.02):
        m.add(box((0, 0, z), (W, D, 0.04), bevel=0.01), 'wood')
    bk = M.part('books')
    x = -W / 2 + 0.09
    cols = ('bookA', 'bookB', 'bookC', 'bookD', 'bookA', 'bookC', 'bookB')
    for k, mat in enumerate(cols):
        w, h = 0.07 + (k % 3) * 0.015, H * 0.36 + (k % 2) * 0.04
        bk.add(box((x + w / 2, -0.01, 0.05 + h / 2), (w, D * 0.75, h), bevel=0.008), mat)
        bk.add(box((x + w / 2, -D * 0.38, 0.05 + h * 0.6), (w * 0.6, 0.005, 0.02), bevel=0.0), 'paper', outline=False)
        x += w + 0.008
    # 위 칸: 비스듬한 받침 + 펼친 레시피 책 (그림 = 접시)
    up = M.part('stand')
    z0 = H * 0.48 + 0.02
    up.add(box((-0.12, 0.0, z0 + 0.1), (0.34, 0.04, 0.2), bevel=0.01, rot=rot_xyz(x=-0.35)), 'woodDark')
    up.add(box((-0.12, -0.04, z0 + 0.13), (0.4, 0.015, 0.26), bevel=0.006, rot=rot_xyz(x=-0.35)), 'cover')
    for sx in (-1, 1):
        up.add(box((-0.12 + sx * 0.095, -0.05, z0 + 0.13), (0.18, 0.01, 0.24), bevel=0.004, rot=rot_xyz(x=-0.35)), 'paper')
    up.add(cylinder((-0.03, -0.075, z0 + 0.14), (-0.03, -0.08, z0 + 0.14), 0.05, seg=16), 'plate', outline=False)
    up.add(ellipsoid((-0.03, -0.085, z0 + 0.14), (0.03, 0.004, 0.025), seg=10, rings=4), 'carrot', outline=False)
    up.add(cylinder((0.24, 0, z0), (0.24, 0, z0 + 0.12), 0.08, 0.085, seg=16), 'pot')
    up.add(cylinder((0.24, 0, z0 + 0.12), (0.24, 0, z0 + 0.135), 0.09, seg=16), 'potDark')
    up.add(ellipsoid((0.24, 0, z0 + 0.16), (0.025, 0.025, 0.02), seg=8, rings=4), 'potDark')
    # 위에 걸린 국자 셋
    hk = M.part('hooks')
    hk.add(box((0, D / 2 - 0.04, H - 0.06), (W * 0.7, 0.02, 0.02), bevel=0.005), 'brass')
    for k in range(3):
        x = -0.2 + k * 0.2
        hk.add(tube([V((x, D / 2 - 0.06, H - 0.07)), V((x, D / 2 - 0.07, H - 0.3))], [0.01, 0.01], seg=6), 'woodLight' if k != 1 else 'brass')
        hk.add(ellipsoid((x, D / 2 - 0.07, H - 0.33), (0.04, 0.03, 0.03), seg=10, rings=5), 'woodLight' if k != 1 else 'brass')


def builders(g):
    """build_furniture.py 의 globals 를 받아 도우미를 이 모듈에 묶고, 새 빌더 표를 돌려준다."""
    globals().update({k: g[k] for k in HELPERS if k in g})
    return {'kitchen-stove': b_kitchen_stove, 'veg-basket': b_veg_basket, 'recipe-shelf': b_recipe_shelf}
