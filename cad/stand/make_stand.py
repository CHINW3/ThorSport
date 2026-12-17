#!/usr/bin/env python3
"""ThorSport desk stand for the AYN Thor (open): the controls half lies on two rails tilted toward you,
a front lip catches its player-side edge, grips and hinge stay free. Built around cad/AYN_Thor_closed.stl.
Run: python3 cad/stand/make_stand.py  (needs trimesh + manifold3d). Writes ThorSport_stand.stl next to it."""
import os, numpy as np, trimesh, manifold3d as mf

HERE = os.path.dirname(os.path.abspath(__file__))
TILT = 25.0          # degrees the Thor leans back
CLEAR = 0.4          # gap between stand and Thor (print tolerance)
RAIL_W, RAIL_T = 22.0, 4.0
LIP_H, LIP_T = 5.0, 4.0   # low: the player edge has buttons/ports from ~6 mm up
NOTCH_W = 34.0       # cable notch in the middle of the lip
FOOT_T = 4.0

def box(x0, x1, y0, y1, z0, z1):
    return mf.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])

def to_mesh(m):
    g = m.to_mesh(); return trimesh.Trimesh(vertices=g.vert_properties[:, :3], faces=g.tri_verts)

def rot_x(deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]])

# --- the Thor, placed as it sits on the stand: controls half back down (file z flipped), player edge = -y
thor = trimesh.load(os.path.join(HERE, '..', 'AYN_Thor_closed.stl'))
flip = np.diag([1, -1, -1, 1]).astype(float)   # rotate 180° about x: file +z (controls back) faces down, y mirrored
thor.apply_transform(flip)
# after the flip the HINGE is at +y (the open models swing the lid out from file y=-48) and the player edge at -y
v = thor.vertices
back_z = np.percentile(v[:, 2], 2)               # the controls half's back plane (ignores the grip bumps)
thor.apply_translation([0, 0, -back_z])           # back plane at z = 0
grip_y = 1.0                                       # player edge is +y after the flip
y_min, y_max = thor.bounds[0][1], thor.bounds[1][1]

# --- stand in the Thor's frame (z < 0 = below its back)
rails = []
for x0 in (-46.0, 46.0 - RAIL_W):
    rails.append(box(x0, x0 + RAIL_W, y_min - CLEAR, y_max - 26, -CLEAR - RAIL_T, -CLEAR))   # stops before the bumps by the hinge
# player side (-y): a low lip catches the edge, with a cable notch in the middle
lip_parts = [box(-46, -NOTCH_W / 2, y_min - CLEAR - LIP_T, y_min + 10, -CLEAR - RAIL_T, LIP_H),
             box(NOTCH_W / 2, 46, y_min - CLEAR - LIP_T, y_min + 10, -CLEAR - RAIL_T, LIP_H)]
# keep the lip out of the Thor: subtract the device (offset by the clearance) later

# --- tilt everything so the player edge is low and the hinge high
T = rot_x(TILT)    # -y (player edge) goes down, the hinge (+y) up: the lid opens away from you
def tf(m): return m.transform(T[:3, :])
thor.apply_transform(T)
parts = [tf(r) for r in rails] + [tf(l) for l in lip_parts]

# floor = lowest point of the parts, minus the foot
pts = np.vstack([p.to_mesh().vert_properties[:, :3] for p in parts])
floor = pts[:, 2].min() - FOOT_T
legs = []
for p in parts:   # each part grows a solid leg straight down to the floor
    vp = p.to_mesh().vert_properties[:, :3]
    proj = vp.copy(); proj[:, 2] = floor
    legs.append(mf.Manifold.hull_points(np.vstack([vp, proj]).tolist()))
# a flat foot joining everything, longer toward the back so the open lid can't tip it over
allp = np.vstack([l.to_mesh().vert_properties[:, :3] for l in legs])
fx0, fx1 = allp[:, 0].min(), allp[:, 0].max(); fy0, fy1 = allp[:, 1].min(), allp[:, 1].max() + 30   # foot reaches back under the open lid
foot = box(fx0, fx1, fy0, fy1, floor, floor + FOOT_T)
stand = mf.Manifold.batch_boolean(legs + [foot], mf.OpType.Add)

# clearance: carve the Thor (grown by CLEAR) out of the stand
tm = thor.copy(); tm.vertices += tm.vertex_normals * CLEAR
dev = mf.Manifold(mf.Mesh(vert_properties=np.asarray(tm.vertices, np.float32), tri_verts=np.asarray(tm.faces, np.uint32)))
if dev.status() == mf.Error.NoError and not dev.is_empty():
    stand = stand - dev
# softening: put it on z = 0
mesh = to_mesh(stand); mesh.apply_translation([0, 0, -floor])
thor.apply_translation([0, 0, -floor])
mesh.export(os.path.join(HERE, 'ThorSport_stand.stl'))
thor.export(os.path.join(HERE, '_thor_on_stand_preview.stl'))
print('stand', mesh.bounds.round(1).tolist(), 'watertight', mesh.is_watertight, 'volume cm3', round(mesh.volume / 1000, 1))

# --- check with the open Thor (120°, 150°, 180°): no overlap, and the center of mass stays over the foot
foot_y = (fy0, fy1)
for a in (120, 150, 180):
    f = os.path.join(HERE, '..', 'AYN_Thor_open_%ddeg.stl' % a)
    if not os.path.exists(f): continue
    o = trimesh.load(f); o.apply_transform(flip); o.apply_translation([0, 0, -back_z]); o.apply_transform(T); o.apply_translation([0, 0, -floor])
    inter = trimesh.boolean.intersection([mesh, o], engine='manifold')
    ov = inter.volume if inter is not None and len(inter.faces) else 0.0
    # Thor ~380 g, stand ~ 1.25 g/cm3 PLA at ~30% effective fill
    com = (o.center_mass * 380 + mesh.center_mass * mesh.volume / 1000 * 1.25 * 0.3) / (380 + mesh.volume / 1000 * 1.25 * 0.3)
    print('open %d°: overlap %.3f cm3, lowest point %.1f mm, center of mass y %.1f (foot %.1f..%.1f) -> %s' % (
        a, ov / 1000, o.bounds[0][2], com[1], foot_y[0], foot_y[1], 'stable' if foot_y[0] < com[1] < foot_y[1] else 'TIPS'))
