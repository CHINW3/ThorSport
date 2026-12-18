# Packs the Thor scan (base + lid STL, open-180 frame) into thor.bin for the site:
# merged vertices quantized to uint16 over the mesh bounds + uint16/uint32 triangle indices.
# Layout: u32 jsonLen | json | (pad to 4) | per mesh: positions u16[v*3], indices u16|u32[t*3] (each padded to 4)
import json, struct, sys
import numpy as np, trimesh
out = sys.argv[1]; parts = sys.argv[2:]   # name=path ...
meta, blobs = [], []
for p in parts:
    name, path = p.split('=')
    m = trimesh.load(path, process=False)
    v, f = m.vertices, m.faces
    # merge identical corners (STL stores each triangle on its own)
    q = np.round(v / 1e-3).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    v = v[idx]; f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    lo, hi = v.min(0), v.max(0)
    qv = np.round((v - lo) / (hi - lo) * 65535).astype('<u2')
    it = '<u2' if len(v) < 65536 else '<u4'
    pb, ib = qv.tobytes(), f.astype(it).tobytes()
    pad = lambda b: b + b'\0' * (-len(b) % 4)
    meta.append({'name': name, 'v': int(len(v)), 't': int(len(f)), 'min': lo.round(4).tolist(), 'max': hi.round(4).tolist(), 'i32': it == '<u4'})
    blobs += [pad(pb), pad(ib)]
    print(name, len(v), 'verts', len(f), 'tris')
j = json.dumps(meta).encode(); j += b' ' * (-len(j) % 4)
open(out, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blobs))
import os; print(out, os.path.getsize(out) // 1024, 'KB')
