# AYN Thor (closed): 3D model

`AYN_Thor_closed.stl`, `AYN_Thor_open_120deg.stl`, `AYN_Thor_open_150deg.stl`, `AYN_Thor_open_180deg.stl`: the AYN Thor closed and open,  at real size (about 153 × 97 × 31 mm, in mm), with ports, buttons, triggers, vents and grips. 95% of the surface is within 0.25 mm of the 3D scan.

Made by the ThorSport author (3D scan → clean CAD). The full set (STEP, Fusion, STL, one-piece print version, raw scan) is on MakerWorld:
https://makerworld.com/en/models/3839379-ayn-thor-closed-cad-model-stl-and-3d-scan

License: **CC BY 4.0**: remix it or sell what you make, just credit the author.

For ThorSport: use it for stands, mounts, cases, promo renders or a 3D Thor on the website.

## ThorSport desk stand (`stand/`)
`stand/ThorSport_stand.stl`: holds the **open** Thor tilted back 25°, game on the top screen, ThorSport on the bottom one.
- Two rails under the controls half, a front lip between the grips (grips and hinge stay free), a notch in the lip for a cable, a flat foot that reaches back so the open lid can't tip it.
- Designed around the models above with 0.4 mm clearance; checked with the Thor open at 120°, 150° and 180°: no overlap, and the center of mass stays over the foot (stable).
- The lid hinge is at the high back; the player edge sits in a low 5 mm lip (the buttons/ports on that edge start ~6 mm up).
- About 92 × 102 × 39 mm, ~105 cm³. Print flat on its foot, no supports needed, PLA/PETG, 3 walls, 15–20% infill.
- Change the tilt / clearance / sizes at the top of `stand/make_stand.py` and run it (needs `pip install trimesh manifold3d scipy`).
- Untested on a real Thor yet: print it and check the fit before printing more.
