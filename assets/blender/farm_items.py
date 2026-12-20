"""M22 텃밭 — 채소 아이템 빌더 (IC-VG-01–06, 18차 검수 보드 wave18 D289-A)

build_item.py 가 BUILDERS 를 만든 뒤 한 줄로 부른다:
    import farm_items; BUILDERS.update(farm_items.builders(globals()))
kind 'veg' 하나 — params.shape 로 감자 · 당근 · 토마토 · 호박 · 밀 · 딸기를 고른다. 재질 이름 = 팔레트 키
(veg 몸 · vegDark 무늬·골 · leaf 잎 · stem 꼭지 · shine 빛).
채소 씨앗 IC-SD-06–11 은 새 빌더 없이 seed-bag 스펙(seed-veg-bag)의 색 변형으로 만든다.
원점 = 바닥 가운데 (hold: false). 좌표 Z-up · 정면 -Y · 1.0 = 타일 1칸.
"""
import math

HELPERS = ('V', 'box', 'cylinder', 'cone', 'ellipsoid', 'tube', 'rail', 'slab', 'rot_xyz', 'align_z', 'bezier',
           'oval2d', 'leaf_on', 'jitter', 'P', 'TAU')


def _leafy(m, top, n=3, size=0.06, up=0.6):
    for k in range(n):
        a = TAU * k / n + 0.4
        leaf_on(m, top, a, size)


def b_veg(M):
    m = M.part('veg')
    shape = P.get('shape', 'potato')
    if shape == 'potato':
        for (x, y, r) in ((0.0, 0.0, 1.0), (0.14, 0.05, 0.75)):
            c = V((x, y, 0.09 * r))
            body = jitter(ellipsoid(c, (0.13 * r, 0.1 * r, 0.09 * r), seg=18, rings=10), 0.006, 3)
            m.add(body, 'veg')
            for k in range(4):
                a = TAU * k / 4 + x * 10
                n = V((math.cos(a), math.sin(a) * 0.4 - 0.6, 0.3)).normalized()
                m.add(ellipsoid(c + V((n.x * 0.12 * r, n.y * 0.09 * r, n.z * 0.08 * r)), (0.008, 0.008, 0.004), rot=align_z(n), seg=6, rings=4), 'vegDark', outline=False)
        return
    if shape == 'carrot':
        m.add(cone((0, 0, 0.05), (0.32, 0, 0.03), 0.06, 0.008, seg=16), 'veg')
        m.add(ellipsoid((0, 0, 0.05), (0.03, 0.06, 0.06), seg=14, rings=8), 'veg')
        for k in range(5):
            x = 0.05 + k * 0.05
            m.add(rail([V((x, -0.06 + k * 0.008, 0.05)), V((x, -0.065 + k * 0.008, 0.06))], [0.003, 0.003], seg=4), 'vegDark', outline=False)
        for a in (-0.5, 0.0, 0.5):
            pts = bezier(V((-0.02, 0, 0.06)), V((-0.08, a * 0.05, 0.1)), V((-0.14, a * 0.12, 0.16)), V((-0.17, a * 0.16, 0.2)), 6)
            m.add(rail(pts, [0.008, 0.007, 0.006, 0.005, 0.004, 0.003, 0.002], seg=5), 'leaf')
            leaf_on(m, pts[-1], a, 0.035)
        return
    if shape == 'tomato':
        c = V((0, 0, 0.11))
        body = ellipsoid(c, (0.13, 0.13, 0.11), seg=22, rings=12)
        for v in body.verts:
            d = v.co - c
            a = math.atan2(d.y, d.x)
            v.co.x += d.x * 0.04 * math.cos(a * 6)
            v.co.y += d.y * 0.04 * math.cos(a * 6)
        m.add(body, 'veg')
        m.add(ellipsoid(c + V((-0.05, -0.08, 0.05)), (0.025, 0.012, 0.03), rot=rot_xyz(y=-0.5), seg=8, rings=6), 'shine', outline=False)
        top = V((0, 0, 0.215))
        for k in range(5):
            a = TAU * k / 5
            m.add(ellipsoid(top + V((math.cos(a) * 0.03, math.sin(a) * 0.03, 0)), (0.035, 0.012, 0.006), rot=rot_xyz(z=a), seg=8, rings=4), 'leaf')
        m.add(cylinder((0, 0, 0.21), (0.01, 0, 0.25), 0.008, 0.006, seg=6), 'stem')
        return
    if shape == 'pumpkin':
        c = V((0, 0, 0.13))
        for k in range(8):
            a = TAU * k / 8
            m.add(ellipsoid(c + V((math.cos(a) * 0.1, math.sin(a) * 0.1, 0)), (0.11, 0.11, 0.13), rot=rot_xyz(z=a), seg=16, rings=10), 'veg')
        m.add(ellipsoid(c, (0.15, 0.15, 0.13), seg=18, rings=10), 'vegDark')
        m.add(cylinder((0, 0, 0.24), (0.02, 0.01, 0.31), 0.022, 0.014, seg=8), 'stem')
        leaf_on(m, V((0.02, 0, 0.28)), 0.6, 0.08)
        return
    if shape == 'wheat':
        for k, a in enumerate((-0.22, -0.08, 0.06, 0.2)):
            base, tip = V((math.sin(a) * 0.02, 0, 0.0)), V((math.sin(a) * 0.12, (k % 2) * 0.02, 0.42))
            m.add(rail([base, (base + tip) / 2, tip], [0.006, 0.005, 0.004], seg=5), 'stem')
            for j in range(6):
                t = 0.62 + j * 0.065
                p = base.lerp(tip, t)
                for s in (-1, 1):
                    m.add(ellipsoid(p + V((s * 0.012, 0, 0)), (0.009, 0.008, 0.02), rot=rot_xyz(y=s * 0.4), seg=8, rings=5), 'veg')
        m.add(tube([V((math.cos(TAU * k / 16) * 0.03, math.sin(TAU * k / 16) * 0.03, 0.14)) for k in range(16)], [0.008] * 16, seg=6, closed=True), 'vegDark')
        return
    if shape == 'strawberry':
        c = V((0, 0, 0.1))
        body = ellipsoid(c, (0.09, 0.09, 0.1), seg=20, rings=12)
        for v in body.verts:
            d = v.co - c
            if d.z < 0:
                k = 1 + d.z / 0.1 * 0.55
                v.co.x = c.x + d.x * k
                v.co.y = c.y + d.y * k
        m.add(body, 'veg')
        for j in range(3):
            for k in range(7):
                a = TAU * k / 7 + j * 0.45
                z = 0.13 - j * 0.04
                r = 0.088 * (1 - j * 0.12)
                n = V((math.cos(a), math.sin(a), 0.1)).normalized()
                m.add(ellipsoid(V((math.cos(a) * r, math.sin(a) * r, z)), (0.006, 0.004, 0.008), rot=align_z(n), seg=6, rings=4), 'vegDark', outline=False)
        top = V((0, 0, 0.19))
        for k in range(6):
            a = TAU * k / 6
            m.add(ellipsoid(top + V((math.cos(a) * 0.035, math.sin(a) * 0.035, 0)), (0.04, 0.014, 0.006), rot=rot_xyz(z=a), seg=8, rings=4), 'leaf')
        m.add(cylinder((0, 0, 0.19), (0, 0, 0.23), 0.007, 0.005, seg=6), 'stem')
        return
    raise ValueError(f'모르는 채소 모양: {shape}')



def b_dish(M):
    """M22-P2 요리 IC-CK-01–12 (D292-A): params.shape — bowl (수프·주스 그릇) · plate (접시 요리) · bake (구운 것·잼).
    재질: plate 접시 · plateRim 테 · food 요리 · foodB 둘째 색 · garnish 얹은 것 · shine 빛. 요리마다 색 변형(variants)."""
    m = M.part('dish')
    shape = P.get('shape', 'plate')
    if shape == 'bowl':
        m.add(cylinder((0, 0, 0.0), (0, 0, 0.03), 0.07, 0.08, seg=20), 'plateRim')
        m.add(cylinder((0, 0, 0.03), (0, 0, 0.13), 0.11, 0.17, seg=24), 'plate')
        m.add(tube([V((math.cos(a) * 0.17, math.sin(a) * 0.17, 0.13)) for a in (TAU * i / 28 for i in range(28))], [0.012] * 28, seg=6, closed=True), 'plateRim')
        m.add(ellipsoid((0, 0, 0.125), (0.155, 0.155, 0.02), seg=24, rings=6), 'food', outline=False)
        for k in range(4):
            a = TAU * k / 4 + 0.4
            m.add(ellipsoid((math.cos(a) * 0.07, math.sin(a) * 0.07, 0.14), (0.025, 0.025, 0.012), seg=10, rings=5), 'foodB', outline=False)
        leaf_on(m, V((0.0, 0.0, 0.14)), 0.3, 0.035)
        m.add(ellipsoid((-0.05, -0.08, 0.14), (0.03, 0.01, 0.004), seg=8, rings=4), 'shine', outline=False)
        return
    # 접시 (plate · bake 공통)
    m.add(cylinder((0, 0, 0.0), (0, 0, 0.02), 0.2, 0.24, seg=28), 'plate')
    m.add(tube([V((math.cos(a) * 0.23, math.sin(a) * 0.23, 0.022)) for a in (TAU * i / 32 for i in range(32))], [0.01] * 32, seg=6, closed=True), 'plateRim', outline=False)
    if shape == 'plate':
        m.add(jitter(ellipsoid((0, 0, 0.05), (0.15, 0.13, 0.06), seg=20, rings=10), 0.008, 11), 'food')
        for k in range(5):
            a = TAU * k / 5
            m.add(ellipsoid((math.cos(a) * 0.08, math.sin(a) * 0.07, 0.09), (0.03, 0.025, 0.02), seg=10, rings=5), 'foodB')
        leaf_on(m, V((0.0, 0.0, 0.11)), 0.8, 0.04)
        leaf_on(m, V((0.0, 0.0, 0.11)), 2.6, 0.035)
        return
    if shape == 'bake':
        m.add(cylinder((0, 0, 0.02), (0, 0, 0.1), 0.15, 0.14, seg=24), 'food')
        m.add(cylinder((0, 0, 0.1), (0, 0, 0.12), 0.14, 0.13, seg=24), 'foodB')
        for k in range(8):   # 가장자리 주름
            a = TAU * k / 8
            m.add(ellipsoid((math.cos(a) * 0.135, math.sin(a) * 0.135, 0.11), (0.03, 0.03, 0.02), seg=8, rings=4), 'food', outline=False)
        for k in range(3):
            a = TAU * k / 3 + 0.5
            m.add(ellipsoid((math.cos(a) * 0.05, math.sin(a) * 0.05, 0.13), (0.025, 0.025, 0.018), seg=10, rings=5), 'garnish')
        m.add(ellipsoid((-0.06, -0.09, 0.08), (0.03, 0.008, 0.012), seg=8, rings=4), 'shine', outline=False)
        return
    raise ValueError(f'모르는 요리 모양: {shape}')


def builders(g):
    """build_item.py 의 globals 를 받아 도우미를 이 모듈에 묶고, 새 빌더 표를 돌려준다."""
    globals().update({k: g[k] for k in HELPERS if k in g})
    if 'RENDER' in g:
        g['RENDER']['veg'] = (-25, 22)
        g['RENDER']['dish'] = (-35, 25)
    return {'veg': b_veg, 'dish': b_dish}
