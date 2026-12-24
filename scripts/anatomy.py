"""Builds public/body.glb from the BodyParts3D part-of set (CC BY 4.0, see docs/FACTS.md).

blender -b --factory-startup -P scripts/anatomy.py -- <folder of FJ*.obj> <partof_element_parts.txt> public/body.glb
"""
import math
import re
import sys
from pathlib import Path

import bmesh
import bpy

obj_dir, table, out = sys.argv[sys.argv.index("--") + 1:]

VESSEL = r"arter|vein|vena|duct|biliary|tributar|branch|bronch|trunk"
# name: (concepts, keep only parts matching, drop parts matching, triangle budget)
GROUPS = {
    "skin": (["skin"], None, None, 56000),
    "brain": (["brain"], None, VESSEL + "|ventricle|aqueduct", 26000),
    "esophagus": (["esophagus"], None, None, 600),
    "stomach": (["stomach"], None, None, 1900),
    "smallgut": (["small intestine"], None, VESSEL, 9000),
    "largegut": (["large intestine"], None, VESSEL, 9000),
    "liver": (["liver"], None, VESSEL, 7000),
    "gallbladder": (["gallbladder"], None, None, 600),
    "pancreas": (["pancreas"], None, VESSEL, 2600),
    "kidneys": (["left kidney", "right kidney"], None, None, 4000),
    "bladder": (["urinary bladder"], None, None, 300),
    "heart": (["heart"], None, r"coronary|cardiac vein|branch|sinus", 14000),
    "airway": (["trachea", "left lung", "right lung"], r"trachea|bronch", None, 9000),
    "arteries": (["human body"], r"aorta|carotid|subclavian|brachiocephalic trunk|iliac artery|femoral artery|popliteal|tibial artery|brachial artery|radial artery|ulnar artery|renal artery|axillary artery", r"valve|branch|sinus", 14000),
    "veins": (["human body"], r"vena cava|jugular|brachiocephalic vein|iliac vein|femoral vein|hepatic portal vein|superior mesenteric vein", r"valve", 9000),
    "bones": (["skeletal system"], None, r"costal cartilage$^", 60000),
}

concepts: dict[str, set[str]] = {}
for line in Path(table).read_text(encoding="utf8").splitlines()[1:]:
    _, name, element = line.split("\t")[:3]
    concepts.setdefault(name.lower(), set()).add(element.strip())


# The set has no lung surface, only airways and vessels. They fill the real lobes, so a hull round each lobe gives them back.
LOBES = ["upper lobe of right lung", "middle lobe of lung", "lower lobe of right lung", "upper lobe of left lung", "lower lobe of left lung"]


def read(path: Path):
    title, verts, faces = "", [], []
    for line in path.read_text(encoding="utf8", errors="replace").splitlines():
        if line.startswith("# English name"):
            title = line.split(":", 1)[1].strip()
        elif line.startswith("v "):
            x, y, z = map(float, line.split()[1:4])
            verts.append((x / 100, y / 100, z / 100))
        elif line.startswith("f "):
            faces.append([int(v.split("/")[0]) - 1 for v in line.split()[1:]])
    return title, verts, faces


bpy.ops.wm.read_factory_settings(use_empty=True)
for group, (names, keep, drop, budget) in GROUPS.items():
    bm = bmesh.new()
    used = []
    for element in sorted(set().union(*(concepts.get(n, set()) for n in names))):
        title, verts, faces = read(Path(obj_dir) / f"{element}.obj")
        if (keep and not re.search(keep, title, re.I)) or (drop and re.search(drop, title, re.I)):
            continue
        used.append(title)
        made = [bm.verts.new(v) for v in verts]
        for f in faces:
            if len(set(f)) == len(f):
                try:
                    bm.faces.new([made[i] for i in f])
                except ValueError:
                    pass  # The source repeats some triangles.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    mesh = bpy.data.meshes.new(group)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(group, mesh)
    bpy.context.collection.objects.link(ob)
    before = len(mesh.polygons)
    if before > budget:
        mod = ob.modifiers.new("less", "DECIMATE")
        mod.ratio = budget / before
    lo = [min(v.co[i] for v in mesh.vertices) for i in range(3)] if before else None
    hi = [max(v.co[i] for v in mesh.vertices) for i in range(3)] if before else None
    fmt = lambda p: p and [round(c, 2) for c in p]
    print(f"{group}: {len(used)} parts, {before} tris -> {min(before, budget)}, {fmt(lo)} {fmt(hi)}")

lungs = bmesh.new()
for lobe in LOBES:
    tree = bmesh.new()
    for element in concepts[lobe]:
        _, verts, _ = read(Path(obj_dir) / f"{element}.obj")
        for v in verts[::4]:
            tree.verts.new(v)
    # The biggest airways and vessels leave the lobe towards the heart, so points far from the crowd are dropped.
    xs = sorted(abs(v.co.x) for v in tree.verts)
    inner = xs[len(xs) // 12]
    bmesh.ops.delete(tree, geom=[v for v in tree.verts if abs(v.co.x) < inner], context="VERTS")
    hull = bmesh.ops.convex_hull(tree, input=tree.verts)
    bmesh.ops.delete(tree, geom=list({g for g in hull["geom_interior"] + hull["geom_unused"] if isinstance(g, bmesh.types.BMVert)}), context="VERTS")
    part = bpy.data.meshes.new(lobe)
    tree.to_mesh(part)
    lungs.from_mesh(part)
    tree.free()
mesh = bpy.data.meshes.new("lungs")
lungs.to_mesh(mesh)
ob = bpy.data.objects.new("lungs", mesh)
bpy.context.collection.objects.link(ob)
remesh = ob.modifiers.new("wrap", "REMESH")
remesh.mode = "VOXEL"
remesh.voxel_size = 0.045
soft = ob.modifiers.new("soft", "SMOOTH")
soft.iterations = 14
less = ob.modifiers.new("less", "DECIMATE")
less.ratio = 0.25

# A teaching figure for everyone: plain shorts, closed under a smooth crotch.
WAIST, HEM, CROTCH = 9.1, 6.55, 7.72
skin = bpy.data.objects["skin"]
skin_bm = bmesh.new()
skin_bm.from_mesh(skin.data)
front = {}
for v in skin_bm.verts:
    if abs(v.co.x) < 0.7 and 8.15 < v.co.z < 8.5:
        front[round(v.co.x, 1)] = min(front.get(round(v.co.x, 1), 0), v.co.y)
wall = sorted(front.values())[len(front) // 2]
private = [v for v in skin_bm.verts if abs(v.co.x) < 0.42 and 6.9 < v.co.z < 8.25 and v.co.y < wall + 0.32]
bmesh.ops.delete(skin_bm, geom=private, context="VERTS")
skin_bm.to_mesh(skin.data)

cloth = bmesh.new()
rows = 26
spokes = 48
def ring(points, z, inside):
    """The outline of the body at height z, as distances from a centre."""
    out = []
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        d = [p[0] * math.cos(a) + p[1] * math.sin(a) for p in points]
        out.append(max(d) + inside)
    return out
def outline(z, side, cx, cy):
    pts = [(v.co.x - cx, v.co.y - cy) for v in skin_bm.verts if abs(v.co.z - z) < 0.12 and abs(v.co.x) < 1.62 and (side == 0 or v.co.x * side > 0.02)]
    support = ring(pts, z, 0.07)
    # Support distances to points: walk the envelope of the tangent lines.
    out = []
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        r = min(support[j] / math.cos(a - 2 * math.pi * j / spokes) for j in range(spokes) if math.cos(a - 2 * math.pi * j / spokes) > 0.2)
        out.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
    return out
def tube(zs, side, cx, cy):
    last = None
    for z in zs:
        now = [cloth.verts.new(p) for p in outline(z, side, cx, cy)]
        if not last:
            cloth.faces.new(now)
        else:
            for k in range(spokes):
                cloth.faces.new([last[k], last[(k + 1) % spokes], now[(k + 1) % spokes], now[k]])
        last = now
    cloth.faces.new(last)
steps = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]
tube(steps(CROTCH, WAIST, rows), 0, 0.0, -1.0)
for side in (-1, 1):
    tube(steps(HEM, CROTCH + 0.12, 14), side, side * 0.85, -0.95)
bmesh.ops.recalc_face_normals(cloth, faces=cloth.faces)
shorts = bpy.data.meshes.new("shorts")
cloth.to_mesh(shorts)
cut = bpy.data.objects.new("shorts", shorts)
bpy.context.collection.objects.link(cut)
sew = cut.modifiers.new("sew", "REMESH")
sew.mode = "VOXEL"
sew.voxel_size = 0.05
press = cut.modifiers.new("press", "SMOOTH")
press.iterations = 90
bpy.context.view_layer.update()
sewn = bpy.data.meshes.new_from_object(cut.evaluated_get(bpy.context.evaluated_depsgraph_get()))
cut.modifiers.clear()
cut.data = sewn
# The remesh closed the waist and the legs. Open them again.
open_bm = bmesh.new()
open_bm.from_mesh(sewn)
bmesh.ops.bisect_plane(open_bm, geom=open_bm.verts[:] + open_bm.edges[:] + open_bm.faces[:], plane_co=(0, 0, WAIST - 0.12), plane_no=(0, 0, 1), clear_outer=True)
bmesh.ops.bisect_plane(open_bm, geom=open_bm.verts[:] + open_bm.edges[:] + open_bm.faces[:], plane_co=(0, 0, HEM + 0.12), plane_no=(0, 0, -1), clear_outer=True)
open_bm.to_mesh(sewn)
thin = cut.modifiers.new("less", "DECIMATE")
thin.ratio = 0.3

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_normals=False,
                          export_texcoords=False, export_materials="NONE", export_yup=True)
