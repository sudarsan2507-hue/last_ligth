# Blender models

The guns and first-person hands are modelled, textured and exported by these scripts, run with
Blender's Python module (`pip install bpy`, Blender 5.3, Python 3.13). Nothing here is downloaded;
every mesh and material is generated.

| File | What it does |
| --- | --- |
| `lib.py` | Mesh helpers: profile extrusions, lathes, boolean cuts, bevels, hard-surface normals |
| `parts.py` | Shared gun parts: Picatinny rail, pistol grip, magazines, M-LOK handguard, muzzle devices, scopes |
| `guns.py` | VK-12 Carbine, Rook SMG, Longbow bolt rifle and Warden DMR, each split into animated parts with hand, muzzle, sight and port anchors (`@grip`, `@fore`, ...) |
| `hands.py` | Gloved hands (voxel-remeshed palm, fingers and thumb posed on the grip and handguard, knuckle guard, cuff) and the sleeve |
| `mats.py` | Procedural Cycles materials: anodised aluminium, parkerised steel, stippled polymer, rubber, glove fabric and leather, with edge wear and cavity grime |
| `bake.py` | One UV atlas per asset, bakes base colour, roughness, metal, occlusion and normals, exports the GLB |
| `webp.py` | Converts the baked PNGs to the WebP maps the game loads |

```sh
python blender/build.py carbine smg longbow warden hands   # about 5 minutes per asset on 4 cores
python blender/build.py carbine --preview --nobake          # quick Cycles renders to /tmp/llbake
python -I blender/webp.py /tmp/llbake models carbine smg longbow warden hands
node scripts/inject-ext.mjs
```

Axes in Blender: +Y toward the muzzle, +Z up, +X right; the glTF export turns that into the game's
gun space. Every pistol grip rakes at the same angle (`RAKE`) so one right-hand pose fits all four guns.
