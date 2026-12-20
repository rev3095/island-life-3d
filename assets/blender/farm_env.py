"""M22-P2 텃밭 배경 빌더 (18차 검수 보드 wave18 D288-A · D289-A · D290-A) — 텃밭 흙 TI-15 · 작물 EN-14–19.

build_env.py 가 BUILDERS 를 만든 뒤 한 줄로 부른다:
    import farm_env; BUILDERS.update(farm_env.builders(globals()))

- farm-soil (TI-15): 한 칸 이랑 흙. 부품 'dry' (마른 흙, 원점 x −0.6) · 'wet' (물 준 흙, 원점 x +0.6) · 'sign' (텃밭 팻말, 원점 y +0.9).
  게임(src/gameplay/farm/look.js)은 부품 하나만 꺼내 위치를 0 으로 돌려 칸마다 놓는다 — 렌더에는 셋이 나란히 보인다.
- farm-crop (EN-14–19): params.shape 로 감자 · 당근 · 토마토 · 호박 · 밀 · 딸기. 부품 'stage0' 새싹 (x −0.9) · 'stage1' 자라는 중 (x 0)
  · 'stage2' 다 자람 (x +0.9) · 다시 열리는 작물(토마토 · 딸기)은 'picked' 딴 뒤 (x +1.8) 도 둔다.
좌표: Blender Z-up · 정면 -Y · 1.0 = 한 칸 · 원점 = 부품 바닥 가운데. 재질 이름 = 스펙 팔레트 키.
"""
import math

HELPERS = ('V', 'box', 'cylinder', 'cone', 'ellipsoid', 'tube', 'jitter', 'rot_xyz', 'P', 'TAU')


# ---------- 흙 ----------
def _soil(m, x0, wet):
    body, ridge = ('soilWet', 'ridgeWet') if wet else ('soil', 'ridge')
    m.add(box((x0, 0, 0.035), (0.94, 0.94, 0.07), bevel=0.025), body)
    for k in (-1, 0, 1):   # 이랑 셋 (가로줄)
        y = k * 0.28
        m.add(jitter(ellipsoid((x0, y, 0.075), (0.42, 0.09, 0.04), seg=16, rings=6), 0.004, 7 + k), ridge)
    for k in range(5):     # 흙 알갱이
        a = TAU * k / 5 + 0.3
        m.add(ellipsoid((x0 + math.cos(a) * 0.33, math.sin(a) * 0.36, 0.08), (0.025, 0.02, 0.015), seg=8, rings=4), ridge, outline=False)
    if wet:                # 물방울 반짝임 둘
        for (dx, dy) in ((-0.2, -0.15), (0.18, 0.12)):
            m.add(ellipsoid((x0 + dx, dy, 0.1), (0.04, 0.025, 0.008), seg=10, rings=4), 'shine', outline=False)


def _sign(m, y0):
    m.add(cylinder((0, y0, 0), (0, y0, 0.55), 0.03, seg=8), 'post')
    m.add(box((0, y0, 0.55), (0.46, 0.05, 0.26), bevel=0.03), 'board')
    m.add(ellipsoid((-0.1, y0 - 0.03, 0.56), (0.06, 0.01, 0.035), rot=rot_xyz(y=0.4), seg=10, rings=4), 'leaf', outline=False)
    m.add(cone((0.1, y0 - 0.03, 0.5), (0.1, y0 - 0.03, 0.62), 0.03, 0.008, seg=8), 'carrot', outline=False)


def b_farm_soil(M):
    _soil(M.part('dry', pivot=(-0.6, 0, 0)), -0.6, False)
    _soil(M.part('wet', pivot=(0.6, 0, 0)), 0.6, True)
    _sign(M.part('sign', pivot=(0, 0.9, 0)), 0.9)


# ---------- 작물 ----------
def _leaf(m, base, ang, length, lift=0.5, w=0.35, mat='leaf'):
    """잎 하나: base 에서 ang 방향으로 길이 length, 들림 lift"""
    d = V((math.cos(ang), math.sin(ang), lift)).normalized()
    c = V(base) + d * (length / 2)
    m.add(ellipsoid(c, (length / 2, length * w / 2, 0.01), rot=rot_xyz(y=-math.asin(min(0.95, d.z)), z=ang), seg=10, rings=4), mat)


def _sprout(m, x0, s=1.0):
    m.add(cylinder((x0, 0, 0.0), (x0, 0, 0.12 * s), 0.012 * s, 0.009 * s, seg=6), 'stem')
    _leaf(m, (x0, 0, 0.12 * s), 0.2, 0.11 * s, 0.4)
    _leaf(m, (x0, 0, 0.12 * s), math.pi + 0.2, 0.11 * s, 0.4)


def _bush(m, x0, r, h, mat='leaf', dark='leafDark'):
    m.add(jitter(ellipsoid((x0, 0, h + r * 0.6), (r, r, r * 0.75), seg=14, rings=8), r * 0.06, 3), mat)
    m.add(ellipsoid((x0 + r * 0.45, -r * 0.3, h + r * 0.45), (r * 0.6, r * 0.6, r * 0.45), seg=12, rings=6), dark)


def _fan(m, x0, n, length, lift=0.9, mat='leaf', z=0.02):
    for k in range(n):
        _leaf(m, (x0, 0, z), TAU * k / n + 0.3, length, lift, 0.3, mat)


def _crop_stage(m, shape, x0, stage):
    if stage == 0:
        _sprout(m, x0, 1.0)
        return
    if shape == 'potato':
        if stage == 1:
            _bush(m, x0, 0.14, 0.03)
        else:
            _bush(m, x0, 0.22, 0.05)
            for (dx, dy) in ((0.17, -0.16), (-0.15, -0.18), (0.02, -0.24)):   # 흙 위로 보이는 감자
                m.add(jitter(ellipsoid((x0 + dx, dy, 0.05), (0.07, 0.055, 0.05), seg=12, rings=6), 0.004, 5), 'fruit')
            for k in range(3):
                a = TAU * k / 3
                m.add(ellipsoid((x0 + math.cos(a) * 0.12, math.sin(a) * 0.12, 0.4), (0.025, 0.025, 0.02), seg=8, rings=4), 'flower', outline=False)
    elif shape == 'carrot':
        if stage == 1:
            _fan(m, x0, 4, 0.18, 1.6)
        else:
            m.add(cylinder((x0, 0, 0.0), (x0, 0, 0.08), 0.06, 0.05, seg=12), 'fruit')   # 흙 위로 나온 당근 머리
            m.add(ellipsoid((x0, 0, 0.08), (0.05, 0.05, 0.02), seg=12, rings=4), 'fruit')
            _fan(m, x0, 6, 0.28, 2.2, z=0.08)
    elif shape == 'tomato' or shape == 'picked-tomato':
        h = 0.32 if stage == 1 else 0.55
        m.add(cylinder((x0 + 0.13, 0.08, 0), (x0 + 0.13, 0.08, h + 0.1), 0.012, seg=6), 'post')   # 지지대
        m.add(cylinder((x0, 0, 0), (x0, 0, h), 0.018, 0.012, seg=6), 'stem')
        for k in range(3):
            _bush(m, x0 + (k - 1) * 0.06, 0.1 + 0.02 * (k == 1), h * (0.35 + 0.25 * k))
        if stage == 2 and shape == 'tomato':
            for (dx, dy, z) in ((0.11, -0.1, 0.3), (-0.09, -0.12, 0.42), (0.04, -0.13, 0.55), (-0.12, -0.05, 0.22)):
                m.add(ellipsoid((x0 + dx, dy, z), (0.055, 0.055, 0.05), seg=12, rings=8), 'fruit')
        elif stage == 2:   # 딴 뒤: 작은 초록 열매만
            for (dx, dy, z) in ((0.1, -0.11, 0.35), (-0.08, -0.12, 0.47)):
                m.add(ellipsoid((x0 + dx, dy, z), (0.03, 0.03, 0.03), seg=10, rings=6), 'leafDark')
    elif shape == 'pumpkin':
        if stage == 1:
            _bush(m, x0, 0.15, 0.0)
            m.add(tube([V((x0, 0, 0.05)), V((x0 + 0.2, -0.1, 0.02)), V((x0 + 0.32, 0.05, 0.02))], [0.012] * 3, seg=6), 'stem')
            m.add(ellipsoid((x0 + 0.2, -0.12, 0.06), (0.04, 0.04, 0.035), seg=10, rings=6), 'flower')
        else:
            body = ellipsoid((x0, -0.04, 0.16), (0.28, 0.28, 0.18), seg=24, rings=12)
            for v in body.verts:   # 골 여덟
                d = v.co - V((x0, -0.04, 0.16))
                a = math.atan2(d.y, d.x)
                k = 1 - 0.07 * (0.5 + 0.5 * math.cos(a * 8))
                v.co.x, v.co.y = x0 + d.x * k, -0.04 + d.y * k
            m.add(body, 'fruit')
            m.add(cylinder((x0, -0.04, 0.32), (x0 + 0.02, -0.04, 0.4), 0.03, 0.022, seg=8), 'stem')
            _leaf(m, (x0 + 0.03, -0.04, 0.34), 0.6, 0.2, 0.2)
            _leaf(m, (x0 - 0.2, 0.18, 0.04), 2.4, 0.22, 0.1)
    elif shape == 'wheat':
        n, h = (5, 0.3) if stage == 1 else (7, 0.6)
        for k in range(n):
            a = TAU * k / n
            bx, by = x0 + math.cos(a) * 0.12, math.sin(a) * 0.1
            lean = V((math.cos(a) * 0.05, math.sin(a) * 0.04, h))
            m.add(cylinder((bx, by, 0), V((bx, by, 0)) + lean, 0.009, 0.006, seg=5), 'stem' if stage == 1 else 'straw')
            if stage == 2:
                top = V((bx, by, 0)) + lean
                m.add(ellipsoid(top + V((0, 0, 0.06)), (0.025, 0.025, 0.08), seg=8, rings=6), 'fruit')
            else:
                _leaf(m, (bx, by, h * 0.6), a, 0.12, 0.6)
    elif shape == 'strawberry' or shape == 'picked-strawberry':
        _bush(m, x0, 0.13 if stage == 1 else 0.18, 0.0)
        if stage == 2 and shape == 'strawberry':
            for (dx, dy) in ((0.17, -0.12), (-0.15, -0.13), (0.03, -0.21), (0.2, 0.08)):
                m.add(cone((x0 + dx, dy, 0.1), (x0 + dx, dy, 0.02), 0.045, 0.01, seg=10), 'fruit')
                m.add(ellipsoid((x0 + dx, dy, 0.1), (0.035, 0.035, 0.01), seg=8, rings=4), 'leafDark', outline=False)
        elif stage == 2:
            for (dx, dy) in ((0.14, -0.12), (-0.13, -0.12)):
                m.add(ellipsoid((x0 + dx, dy, 0.25), (0.022, 0.022, 0.02), seg=8, rings=4), 'flower', outline=False)


def b_farm_crop(M):
    shape = P.get('shape', 'potato')
    for stage, x0 in ((0, -0.9), (1, 0.0), (2, 0.9)):
        _crop_stage(M.part(f'stage{stage}', pivot=(x0, 0, 0)), shape, x0, stage)
    if shape in ('tomato', 'strawberry'):   # 다시 열리는 작물: 딴 뒤 모습
        _crop_stage(M.part('picked', pivot=(1.8, 0, 0)), 'picked-' + shape, 1.8, 2)


def builders(g):
    """build_env.py 의 globals 를 받아 도우미를 이 모듈에 묶고, 새 빌더 표를 돌려준다."""
    globals().update({k: g[k] for k in HELPERS if k in g})
    return {'farm-soil': b_farm_soil, 'farm-crop': b_farm_crop}
