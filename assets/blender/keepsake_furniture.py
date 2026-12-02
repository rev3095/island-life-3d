"""주민만의 선물 — 절친(친밀도 90) 기념 가구 빌더 (FU-113–124, 브랜치 fest-bond-gifts)

build_furniture.py 가 BUILDERS 를 만든 뒤 한 줄로 부른다:
    import keepsake_furniture; BUILDERS.update(keepsake_furniture.builders(globals()))

주민마다 하나 (아이템 furn.*, src/data/album-items.js KEEPSAKE_FURN, 주는 곳 town/keepsake.js):
  코코 캣타워 · 보리 강아지 집 · 모찌 화단 수레 · 두부 낚시 의자 · 퐁 빵 화덕 · 초롱 우산 연못
  단풍 화석 진열장 · 구름 바다 그림(벽) · 달무리 별자리 지구본 · 파도 바다 탐험 상자 · 쌀알 해바라기씨 서랍장 · 보름 흔들의자
좌표: Blender Z-up, 정면 = -Y, 1.0 = 한 칸, 원점 = 바닥 가운데 (벽 가구는 벽면 바닥). 바닥 가구는 모두 1×1 칸 안 (±0.48).
글자는 넣지 않는다.
"""
import math

HELPERS = ('V', 'box', 'cylinder', 'cone', 'ellipsoid', 'capsule', 'tube', 'rail', 'annulus', 'star_shape', 'rot_xyz', 'align_z', 'bezier',
           'P', 'TAU')


def _legs(m, w, d, h, r=0.03, mat='wood'):
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(cylinder((sx * w, sy * d, 0), (sx * w, sy * d, h), r, seg=10), mat)


def b_cat_tower(M):
    """코코 캣타워: 둥근 받침 + 노끈 감은 기둥 둘 + 층판 셋 (맨 위 방석) + 작은 상자 집 + 매달린 털실 공."""
    m = M.part('tower')
    m.add(box((0, 0, 0.04), (0.8, 0.7, 0.08), bevel=0.03), 'base')
    for x, top in ((-0.2, 0.95), (0.22, 0.6)):
        m.add(cylinder((x, 0.05, 0.08), (x, 0.05, top), 0.06, seg=16), 'rope')
        for k in range(int((top - 0.1) / 0.06)):
            m.add(annulus((x, 0.05, 0.12 + k * 0.06), 0.055, 0.066, thick=0.012, seg=16), 'ropeLine', outline=False)
    m.add(box((0.22, 0.05, 0.62), (0.4, 0.36, 0.05), bevel=0.02), 'base')
    m.add(box((-0.2, 0.05, 0.97), (0.38, 0.34, 0.05), bevel=0.02), 'base')
    m.add(ellipsoid((-0.2, 0.05, 1.02), (0.16, 0.14, 0.04), seg=20, rings=8), 'cushion')
    h = M.part('house')
    h.add(box((-0.18, 0.02, 0.3), (0.36, 0.34, 0.3), bevel=0.03), 'box')
    h.add(ellipsoid((-0.18, -0.15, 0.28), (0.08, 0.01, 0.09), seg=16, rings=8), 'hole', outline=False)
    for sx in (1, -1):   # 상자 위 고양이 귀 장식
        h.add(cone((-0.18 + sx * 0.1, 0.02, 0.45), (-0.18 + sx * 0.1, 0.02, 0.55), 0.045, 0.0, squash=0.5, seg=10), 'box')
    h.add(cylinder((0.36, 0.0, 0.6), (0.36, 0.0, 0.42), 0.004, seg=6), 'string', outline=False)
    h.add(ellipsoid((0.36, 0.0, 0.39), (0.04, 0.04, 0.04), seg=14, rings=8), 'yarn')


def b_dog_house(M):
    """보리 강아지 집: 나무 벽 + 박공지붕 + 둥근 문 + 문 위 뼈다귀 간판(글자 없음) + 앞 밥그릇."""
    m = M.part('house')
    m.add(box((0, 0.06, 0.26), (0.66, 0.6, 0.5), bevel=0.02), 'wall')
    for k in range(4):
        m.add(box((0, -0.245, 0.08 + k * 0.12), (0.66, 0.012, 0.01), bevel=0.0), 'wallLine', outline=False)
    for sx in (1, -1):   # 지붕 경사 둘
        m.add(box((sx * 0.19, 0.06, 0.62), (0.46, 0.7, 0.05), bevel=0.015, rot=rot_xyz(y=sx * 0.62)), 'roof')
    m.add(box((0, -0.245, 0.58), (0.4, 0.02, 0.18), bevel=0.0), 'wall')   # 박공 앞면 (대충 막음)
    m.add(ellipsoid((0, -0.25, 0.22), (0.15, 0.012, 0.18), seg=20, rings=8), 'hole', outline=False)
    bone = V((0, -0.262, 0.44))
    m.add(capsule(bone + V((-0.06, 0, 0)), bone + V((0.06, 0, 0)), 0.016, seg=8, rings=4), 'bone', outline=False)
    for sx in (1, -1):
        for sz in (1, -1):
            m.add(ellipsoid(bone + V((sx * 0.065, 0, sz * 0.015)), (0.02, 0.01, 0.02), seg=8, rings=4), 'bone', outline=False)
    b = M.part('bowl')
    b.add(cylinder((0.3, -0.38, 0.0), (0.3, -0.38, 0.06), 0.08, 0.1, seg=16), 'bowl')
    b.add(cylinder((0.3, -0.38, 0.055), (0.3, -0.38, 0.062), 0.085, seg=16), 'food', outline=False)


def b_flower_cart(M):
    """모찌 화단 수레: 나무 상자 수레 + 큰 바퀴 둘 + 손잡이 + 흙 위 꽃 여섯."""
    m = M.part('cart')
    m.add(box((0, 0.05, 0.36), (0.72, 0.5, 0.24), bevel=0.02), 'wood')
    for k in range(3):
        m.add(box((0, -0.2, 0.28 + k * 0.08), (0.72, 0.01, 0.01), bevel=0.0), 'woodDark', outline=False)
    for sx in (1, -1):
        m.add(cylinder((sx * 0.38, 0.05, 0.2), (sx * 0.4, 0.05, 0.2), 0.2, seg=24), 'wheel')
        m.add(cylinder((sx * 0.4, 0.05, 0.2), (sx * 0.41, 0.05, 0.2), 0.05, seg=12), 'woodDark')
        m.add(cylinder((sx * 0.3, -0.12, 0.0), (sx * 0.3, -0.12, 0.25), 0.025, seg=8), 'woodDark')   # 앞 받침 다리
    m.add(tube([V((-0.25, 0.3, 0.45)), V((-0.25, 0.45, 0.62)), V((0.25, 0.45, 0.62)), V((0.25, 0.3, 0.45))], [0.02] * 4, seg=8), 'woodDark')
    m.add(box((0, 0.05, 0.47), (0.66, 0.44, 0.03), bevel=0.0), 'soil', outline=False)
    f = M.part('flowers')
    spots = ((-0.22, -0.06), (0.0, -0.08), (0.22, -0.05), (-0.12, 0.14), (0.1, 0.15), (0.26, 0.16))
    for i, (x, y) in enumerate(spots):
        top = 0.62 + (i % 3) * 0.04
        f.add(cylinder((x, y, 0.48), (x, y, top), 0.01, seg=6), 'leaf', outline=False)
        f.add(ellipsoid((x + 0.03, y, 0.54), (0.04, 0.015, 0.02), rot=rot_xyz(y=-0.5), seg=8, rings=4), 'leaf', outline=False)
        mat = ('bloomA', 'bloomB', 'bloomC')[i % 3]
        for k in range(5):
            a = TAU * k / 5
            f.add(ellipsoid((x + math.cos(a) * 0.035, y + math.sin(a) * 0.035, top), (0.03, 0.03, 0.012), seg=8, rings=4), mat)
        f.add(ellipsoid((x, y, top + 0.01), (0.02, 0.02, 0.014), seg=8, rings=4), 'center', outline=False)


def b_fishing_chair(M):
    """두부 낚시 의자: 접이식 천 의자 + 옆에 세운 낚싯대 + 작은 물통(물고기 한 마리)."""
    m = M.part('chair')
    for sx in (1, -1):   # X자 다리
        m.add(cylinder((sx * 0.2, -0.18, 0.0), (sx * 0.2, 0.12, 0.42), 0.018, seg=8), 'metal')
        m.add(cylinder((sx * 0.2, 0.12, 0.0), (sx * 0.2, -0.18, 0.42), 0.018, seg=8), 'metal')
        m.add(cylinder((sx * 0.2, 0.14, 0.42), (sx * 0.2, 0.2, 0.8), 0.016, seg=8), 'metal')   # 등받이 기둥
    m.add(box((0, -0.03, 0.42), (0.42, 0.34, 0.03), bevel=0.01), 'cloth')
    m.add(box((0, 0.17, 0.62), (0.42, 0.03, 0.32), bevel=0.01, rot=rot_xyz(x=-0.15)), 'cloth')
    m.add(box((0, 0.17, 0.62), (0.42, 0.034, 0.05), bevel=0.0, rot=rot_xyz(x=-0.15)), 'clothLine', outline=False)
    r = M.part('rod')
    r.add(cylinder((0.36, 0.2, 0.0), (0.42, 0.28, 1.05), 0.012, 0.006, seg=8), 'rod')
    r.add(cylinder((0.37, 0.215, 0.25), (0.38, 0.215, 0.25), 0.035, seg=12), 'reel')
    r.add(tube([V((0.42, 0.28, 1.05)), V((0.44, 0.1, 0.8)), V((0.44, 0.0, 0.55))], [0.002] * 3, seg=4), 'string', outline=False)
    r.add(ellipsoid((0.44, 0.0, 0.53), (0.02, 0.02, 0.025), seg=10, rings=6), 'float')
    b = M.part('bucket')
    b.add(cylinder((-0.32, -0.3, 0.0), (-0.32, -0.3, 0.18), 0.09, 0.11, seg=16), 'bucket')
    b.add(cylinder((-0.32, -0.3, 0.16), (-0.32, -0.3, 0.165), 0.1, seg=16), 'water', outline=False)
    b.add(ellipsoid((-0.32, -0.3, 0.175), (0.05, 0.02, 0.012), seg=10, rings=4), 'fish', outline=False)


def b_bread_oven(M):
    """퐁 빵 화덕: 둥근 돔 화덕 + 아치 입구 속 불빛 + 굴뚝 + 앞 나무판 위 둥근 빵 셋."""
    m = M.part('oven')
    m.add(box((0, 0.06, 0.12), (0.8, 0.66, 0.24), bevel=0.03), 'stoneDark')
    m.add(ellipsoid((0, 0.08, 0.24), (0.36, 0.3, 0.36), seg=28, rings=14), 'stone')
    for k in range(6):   # 돌 줄눈
        a = TAU * k / 6 + 0.3
        m.add(ellipsoid((math.cos(a) * 0.3, 0.08 + math.sin(a) * 0.25, 0.42), (0.06, 0.04, 0.03), seg=8, rings=4), 'stoneDark', outline=False)
    m.add(ellipsoid((0, -0.21, 0.36), (0.14, 0.03, 0.12), seg=18, rings=8), 'arch')
    m.add(ellipsoid((0, -0.225, 0.34), (0.1, 0.02, 0.08), seg=16, rings=6), 'glow', outline=False)
    m.add(cylinder((0.14, 0.18, 0.5), (0.14, 0.18, 0.78), 0.05, seg=12), 'stoneDark')
    b = M.part('bread')
    b.add(box((0, -0.36, 0.25), (0.5, 0.18, 0.025), bevel=0.008), 'board')
    for x in (-0.15, 0.0, 0.15):
        b.add(ellipsoid((x, -0.36, 0.29), (0.06, 0.05, 0.04), seg=14, rings=8), 'bread')
        b.add(box((x, -0.36, 0.325), (0.05, 0.006, 0.004), bevel=0.0, rot=rot_xyz(z=0.5)), 'breadLine', outline=False)


def b_umbrella_pond(M):
    """초롱 우산 연못: 돌로 두른 작은 연못 + 연잎 둘 + 꽂아 둔 작은 우산 + 개구리 모양 돌."""
    m = M.part('pond')
    m.add(annulus((0, 0, 0.06), 0.3, 0.44, thick=0.12, seg=32), 'stone')
    for k in range(10):
        a = TAU * k / 10
        m.add(ellipsoid((math.cos(a) * 0.38, math.sin(a) * 0.38, 0.12), (0.08, 0.07, 0.05), seg=10, rings=6), 'stoneLight')
    m.add(cylinder((0, 0, 0.02), (0, 0, 0.09), 0.31, seg=32), 'water', outline=False)
    for x, y, r in ((-0.1, 0.08, 0.08), (0.12, -0.06, 0.06)):
        m.add(cylinder((x, y, 0.09), (x, y, 0.1), r, seg=16), 'lily', outline=False)
    m.add(ellipsoid((-0.08, 0.1, 0.12), (0.025, 0.025, 0.02), seg=8, rings=4), 'lilyFlower', outline=False)
    u = M.part('umbrella')
    u.add(cylinder((0.2, 0.16, 0.0), (0.2, 0.16, 0.7), 0.012, seg=8), 'handle')
    u.add(cone((0.2, 0.16, 0.6), (0.2, 0.16, 0.78), 0.3, 0.0, seg=8), 'canopy')
    for k in range(8):
        a = TAU * k / 8
        u.add(cylinder((0.2, 0.16, 0.78), (0.2 + math.cos(a) * 0.29, 0.16 + math.sin(a) * 0.29, 0.6), 0.004, seg=4), 'canopyLine', outline=False)
    u.add(ellipsoid((0.2, 0.16, 0.8), (0.02, 0.02, 0.02), seg=8, rings=4), 'handle')
    f = M.part('frog')
    f.add(ellipsoid((-0.3, -0.3, 0.16), (0.07, 0.06, 0.05), seg=12, rings=8), 'frog')
    for sx in (1, -1):
        f.add(ellipsoid((-0.3 + sx * 0.03, -0.33, 0.21), (0.022, 0.02, 0.022), seg=8, rings=4), 'frog')


def b_fossil_case(M):
    """단풍 화석 진열장: 나무 받침 위 유리 상자 + 안에 암모나이트 · 작은 뼈 + 단풍잎 장식."""
    m = M.part('case')
    _legs(m, 0.3, 0.2, 0.36)
    m.add(box((0, 0, 0.38), (0.7, 0.5, 0.05), bevel=0.015), 'wood')
    m.add(box((0, 0, 0.72), (0.7, 0.5, 0.05), bevel=0.015), 'wood')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box((sx * 0.33, sy * 0.23, 0.55), (0.03, 0.03, 0.3), bevel=0.0), 'woodDark')
    m.add(box((0, 0, 0.55), (0.64, 0.44, 0.3), bevel=0.0), 'glass', outline=False)
    f = M.part('fossil')
    f.add(cylinder((-0.12, 0, 0.405), (-0.12, 0, 0.42), 0.18, seg=20), 'cloth', outline=False)
    for k in range(10):   # 암모나이트 (나선 알갱이)
        a = k * 0.7
        rr = 0.02 + k * 0.009
        f.add(ellipsoid((-0.12 + math.cos(a) * rr, -0.02, 0.5 + math.sin(a) * rr), (0.022 + k * 0.003, 0.03, 0.022 + k * 0.003), seg=10, rings=6), 'fossil')
    f.add(capsule((0.08, 0.0, 0.44), (0.24, 0.05, 0.44), 0.02, seg=8, rings=4), 'bone')
    for x in (0.08, 0.24):
        f.add(ellipsoid((x, 0.025, 0.44), (0.03, 0.04, 0.025), seg=8, rings=4), 'bone')
    for x, a in ((-0.26, 0.4), (0.28, -0.3)):   # 위 단풍잎 장식
        for k in range(5):
            b = a + (k - 2) * 0.5
            f.add(ellipsoid((x + math.sin(b) * 0.04, -0.1, 0.76 + 0.008), (0.018, 0.04, 0.006), rot=rot_xyz(z=b), seg=8, rings=4), 'maple', outline=False)


def b_sea_painting(M):
    """구름 바다 그림 (벽): 둥근 모서리 나무 테 + 파란 바다 · 흰 구름 셋 · 돛단배 한 척 · 갈매기 둘."""
    m = M.part('frame')
    cz, W, H = 1.5, 0.86, 0.6
    T = 0.06
    for cx, z, sx, sz in ((0, cz + H / 2 - T / 2, W, T), (0, cz - H / 2 + T / 2, W, T), (-W / 2 + T / 2, cz, T, H), (W / 2 - T / 2, cz, T, H)):
        m.add(box((cx, -0.04, z), (sx, 0.06, sz), bevel=0.02), 'frame')
    y = -0.026
    iw, ih = W - 0.1, H - 0.1
    m.add(box((0, y, cz + ih * 0.2), (iw, 0.018, ih * 0.6), bevel=0.0), 'sky', outline=False)
    m.add(box((0, y, cz - ih * 0.3), (iw, 0.018, ih * 0.4), bevel=0.0), 'sea', outline=False)
    fy = y - 0.012
    for x, z, s in ((-0.22, 0.12, 1.0), (0.05, 0.17, 0.8), (0.24, 0.1, 0.9)):
        for k, (dx, dz, r) in enumerate(((-0.04, 0, 0.04), (0, 0.02, 0.05), (0.045, 0, 0.038))):
            m.add(ellipsoid((x + dx * s, fy, cz + z + dz * s), (r * s, 0.004, r * s * 0.8), seg=12, rings=4), 'cloud', outline=False)
    for k in range(3):
        m.add(box((-0.15 + k * 0.15, fy, cz - 0.14 - k * 0.03), (0.12, 0.003, 0.008), bevel=0.0), 'wave', outline=False)
    m.add(box((0.1, fy - 0.002, cz - 0.06), (0.12, 0.004, 0.03), bevel=0.0), 'boat', outline=False)
    m.add(box((0.1, fy - 0.003, cz + 0.0), (0.06, 0.004, 0.09), bevel=0.0, rot=rot_xyz(y=0.15)), 'sail', outline=False)
    for x, z in ((-0.25, 0.0), (-0.18, 0.04)):
        for sx in (1, -1):
            m.add(box((x + sx * 0.012, fy - 0.003, cz + z), (0.025, 0.003, 0.006), bevel=0.0, rot=rot_xyz(y=sx * 0.4)), 'frame', outline=False)


def b_star_globe(M):
    """달무리 별자리 지구본: 나무 다리 셋 받침 + 놋쇠 고리 + 짙은 남색 구 + 별 점과 별자리 선 + 위 달 장식."""
    m = M.part('stand')
    for k in range(3):
        a = TAU * k / 3
        m.add(cylinder((math.cos(a) * 0.24, math.sin(a) * 0.24, 0.0), (math.cos(a) * 0.06, math.sin(a) * 0.06, 0.45), 0.025, seg=8), 'wood')
    m.add(cylinder((0, 0, 0.44), (0, 0, 0.5), 0.08, seg=16), 'woodDark')
    g = M.part('globe', pivot=(0, 0, 0.78))
    g.add(ellipsoid((0, 0, 0.78), (0.26, 0.26, 0.26), seg=32, rings=16), 'globe')
    g.add(annulus((0, 0, 0.78), 0.28, 0.31, axis=(1, 0, 0), thick=0.03, seg=40), 'brass')
    stars = ((0.1, -0.24, 0.86), (-0.08, -0.25, 0.9), (0.0, -0.26, 0.74), (0.16, -0.2, 0.7), (-0.18, -0.18, 0.72), (0.2, -0.12, 0.92), (-0.14, -0.2, 0.96))
    for p in stars:
        g.add(ellipsoid(p, (0.013, 0.013, 0.013), seg=8, rings=4), 'star', outline=False)
    for a, b in ((0, 1), (1, 6), (0, 5), (2, 3), (2, 4)):
        pa, pb = V(stars[a]) * 1.0, V(stars[b])
        g.add(tube([pa, pb], [0.003, 0.003], seg=4), 'starLine', outline=False)
    g.add(cylinder((0, 0, 1.06), (0, 0, 1.1), 0.012, seg=8), 'brass')
    g.add(ellipsoid((0, 0, 1.14), (0.045, 0.015, 0.045), seg=14, rings=6), 'moon')


def b_sea_chest(M):
    """파도 바다 탐험 상자: 둥근 뚜껑 나무 상자 (반쯤 열림) + 쇠 띠 + 안에 조개·지도 두루마리 + 옆 잠수 마스크."""
    m = M.part('chest')
    m.add(box((0, 0.04, 0.2), (0.7, 0.46, 0.4), bevel=0.03), 'wood')
    for x in (-0.25, 0.25):
        m.add(box((x, 0.04, 0.2), (0.05, 0.47, 0.41), bevel=0.01), 'metal')
    m.add(box((0, -0.19, 0.3), (0.08, 0.02, 0.08), bevel=0.01), 'metal')
    lid = M.part('lid', pivot=(0, 0.27, 0.4))
    lid.add(cylinder((-0.35, 0.27 - 0.23 * math.cos(1.1), 0.4 + 0.23 * math.sin(1.1)), (0.35, 0.27 - 0.23 * math.cos(1.1), 0.4 + 0.23 * math.sin(1.1)), 0.12, seg=16), 'wood')
    lid.add(box((0, 0.27 - 0.23 * math.cos(1.1), 0.4 + 0.23 * math.sin(1.1)), (0.72, 0.03, 0.04), bevel=0.0, rot=rot_xyz(x=1.1)), 'metal')
    i = M.part('inside')
    i.add(box((0, 0.04, 0.38), (0.62, 0.38, 0.02), bevel=0.0), 'sand', outline=False)
    i.add(cone((-0.12, 0.0, 0.39), (-0.12, 0.08, 0.43), 0.07, 0.0, squash=0.5, seg=12), 'shell')
    i.add(cylinder((0.08, 0.06, 0.42), (0.26, 0.04, 0.44), 0.035, seg=12), 'map')
    i.add(ellipsoid((0.14, -0.08, 0.41), (0.04, 0.04, 0.03), seg=10, rings=6), 'pearl')
    k = M.part('mask')
    k.add(ellipsoid((0.38, -0.36, 0.05), (0.08, 0.05, 0.05), seg=14, rings=8), 'maskBand')
    k.add(ellipsoid((0.38, -0.4, 0.06), (0.06, 0.02, 0.04), seg=14, rings=6), 'glass', outline=False)


def b_seed_drawer(M):
    """쌀알 해바라기씨 서랍장: 작은 서랍 아홉 칸 장 + 둥근 손잡이 + 위에 해바라기 한 송이 꽂은 병 · 씨앗 그릇."""
    m = M.part('drawer')
    m.add(box((0, 0.05, 0.36), (0.7, 0.44, 0.66), bevel=0.02), 'wood')
    for r in range(3):
        for c in range(3):
            x, z = -0.22 + c * 0.22, 0.17 + r * 0.2
            m.add(box((x, -0.175, z), (0.19, 0.02, 0.16), bevel=0.01), 'front')
            m.add(ellipsoid((x, -0.19, z), (0.018, 0.012, 0.018), seg=10, rings=6), 'knob')
    t = M.part('top')
    t.add(cylinder((0.18, 0.05, 0.69), (0.18, 0.05, 0.86), 0.05, 0.035, seg=14), 'jar', outline=False)
    t.add(cylinder((0.18, 0.05, 0.86), (0.18, 0.05, 1.08), 0.01, seg=6), 'leaf', outline=False)
    t.add(ellipsoid((0.21, 0.05, 0.94), (0.04, 0.012, 0.018), rot=rot_xyz(y=-0.5), seg=8, rings=4), 'leaf', outline=False)
    c = V((0.18, -0.01, 1.1))
    for k in range(12):
        a = TAU * k / 12
        t.add(ellipsoid(c + V((math.cos(a) * 0.065, 0, math.sin(a) * 0.065)), (0.035, 0.008, 0.014), rot=rot_xyz(y=-a), seg=8, rings=4), 'petal')
    t.add(ellipsoid(c + V((0, -0.008, 0)), (0.045, 0.01, 0.045), seg=14, rings=6), 'seedHead')
    t.add(cylinder((-0.16, 0.05, 0.69), (-0.16, 0.05, 0.74), 0.09, 0.11, seg=16), 'bowl')
    for k in range(7):
        a = TAU * k / 7
        t.add(ellipsoid((-0.16 + math.cos(a) * 0.05, 0.05 + math.sin(a) * 0.05, 0.75), (0.018, 0.009, 0.008), rot=rot_xyz(z=a), seg=6, rings=4), 'seed', outline=False)


def b_rocking_chair(M):
    """보름 흔들의자: 휜 흔들 다리 둘 + 살 등받이 + 앉는 판 위 뜨개 방석 + 팔걸이에 걸친 작은 담요."""
    m = M.part('chair')
    for sx in (1, -1):
        pts = bezier((sx * 0.24, -0.4, 0.06), (sx * 0.24, -0.15, -0.02), (sx * 0.24, 0.15, -0.02), (sx * 0.24, 0.42, 0.08), 10)
        m.add(tube(pts, [0.025] * len(pts), seg=8), 'woodDark')
        m.add(cylinder((sx * 0.22, -0.2, 0.02), (sx * 0.22, -0.2, 0.4), 0.022, seg=8), 'wood')
        m.add(cylinder((sx * 0.22, 0.2, 0.02), (sx * 0.22, 0.24, 0.92), 0.024, seg=8), 'wood')
        m.add(box((sx * 0.24, 0.0, 0.58), (0.05, 0.44, 0.04), bevel=0.012), 'wood')   # 팔걸이
        m.add(cylinder((sx * 0.24, -0.2, 0.4), (sx * 0.24, -0.2, 0.58), 0.018, seg=8), 'wood')
    m.add(box((0, 0.0, 0.42), (0.48, 0.44, 0.04), bevel=0.012), 'wood')
    for k in range(5):
        x = -0.16 + k * 0.08
        m.add(cylinder((x, 0.22, 0.44), (x, 0.24, 0.86), 0.012, seg=6), 'wood')
    m.add(box((0, 0.24, 0.9), (0.5, 0.04, 0.06), bevel=0.015), 'woodDark')
    s = M.part('cushion')
    s.add(ellipsoid((0, -0.02, 0.47), (0.2, 0.18, 0.04), seg=20, rings=8), 'cushion')
    for k in range(3):
        s.add(annulus((0, -0.02, 0.5), 0.05 + k * 0.05, 0.06 + k * 0.05, thick=0.006, seg=20), 'cushionLine', outline=False)
    s.add(box((0.27, 0.02, 0.5), (0.04, 0.3, 0.18), bevel=0.02, rot=rot_xyz(y=0.15)), 'blanket')


def builders(g):
    """build_furniture.py 의 globals 를 받아 도우미를 이 모듈에 묶고, 새 빌더 표를 돌려준다."""
    globals().update({k: g[k] for k in HELPERS if k in g})
    return {
        'cat-tower': b_cat_tower, 'dog-house': b_dog_house, 'flower-cart': b_flower_cart, 'fishing-chair': b_fishing_chair,
        'bread-oven': b_bread_oven, 'umbrella-pond': b_umbrella_pond, 'fossil-case': b_fossil_case, 'sea-painting': b_sea_painting,
        'star-globe': b_star_globe, 'sea-chest': b_sea_chest, 'seed-drawer': b_seed_drawer, 'rocking-chair': b_rocking_chair,
    }
