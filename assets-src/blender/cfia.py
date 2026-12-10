# CFIA "The Ticket Spindle", v1.3 full-exhibit Blender test (headless). The script is the source:
# rerun it to change the model.
# Run: ~/bpyenv/bin/python assets-src/blender/cfia.py <out dir>   (needs the bpy package, Blender 5.3)
#
# Same concept, story and envelope as the v1.2 code-built object (src/museum/exhibits/cfia/README.md
# and spindle.ts): a walnut box, a brass desk spindle, paper tickets with blank graphite stamps.
# Four named nodes, each with its own mesh:
#   box      walnut   lidded box, 0.34 x 0.26 x 0.26, top at y 0.285 (static)
#   spindle  brass    base disc, rod and point turned as one piece, top at y 0.665 (static)
#   ticket   paper    one ticket with a torn stub edge, centered on its own origin (instanced in code)
#   stamp    graphite one blank double-ruled stamp, centered on its own origin (instanced in code)
# Every mesh has two UV sets: TEXCOORD_0 maps the walnut grain on the box (a copy of the atlas on
# the other parts) and TEXCOORD_1 is one shared ambient occlusion atlas, baked with Cycles and
# saved at 1024 px (high tier) and 512 px (others). One texture for the whole exhibit keeps its
# texture memory at 5.6 MB on high. No materials are exported: code picks the library material.
#
# Frames: the numbers below are in the exhibit's three.js frame (y up, +z toward the camera).
# Blender is Z up and the glTF exporter turns it Y up, so three (x, y, z) is Blender (x, -z, y).
import math
import os
import sys

import bpy
import bmesh  # after bpy, which puts it on the path
import numpy as np

OUT = sys.argv[-1]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Shared with src/museum/exhibits/cfia/spindle.ts.
BOX_W, BOX_D = 0.34, 0.26
BOX_BOTTOM, BOX_TOP = 0.025, 0.285
BOX_RADIUS = 0.012
TICKET_W, TICKET_T, TICKET_D = 0.17, 0.004, 0.115
TICKET_BASE, TICKET_PITCH, STACKED = 0.292, 0.009, 14
STAMP_W, STAMP_T, STAMP_D = 0.05, 0.0005, 0.02
ROD_R, ROD_TOP, TIP_TOP = 0.007, 0.63, 0.665
DISC_R, DISC_TOP = 0.05, 0.291


def b(x, y, z):
    """three.js exhibit frame to Blender coordinates."""
    return (x, -z, y)


def rounded_rect(hx, hz, r, seg):
    """Counter-clockwise outline (x, z) of a rounded rectangle centred on the origin."""
    pts = []
    corners = ((hx - r, hz - r, 0), (-hx + r, hz - r, 90), (-hx + r, -hz + r, 180), (hx - r, -hz + r, 270))
    for cx, cz, start in corners:
        for i in range(seg + 1):
            a = math.radians(start + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def new_object(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def loft(bm, rings, cap_bottom, cap_top):
    """Rings of equal length (lists of three.js points), joined bottom to top; optional ngon caps."""
    loops = [[bm.verts.new(b(*p)) for p in ring] for ring in rings]
    n = len(rings[0])
    for lo, hi in zip(loops, loops[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(loops[0])))
    if cap_top:
        bm.faces.new(loops[-1])
    return loops


def lathe(bm, profile, seg):
    """Revolve (radius, y) points around the y axis; a zero radius closes to a point."""
    rings = []
    for r, y in profile:
        if r == 0:
            rings.append([bm.verts.new(b(0, y, 0))])
        else:
            ring = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                ring.append(bm.verts.new(b(r * math.cos(a), y, -r * math.sin(a))))
            rings.append(ring)
    for lo, hi in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(hi) == 1:
                bm.faces.new((lo[i], lo[j], hi[0]))
            elif len(lo) == 1:
                bm.faces.new((lo[0], hi[j], hi[i]))
            else:
                bm.faces.new((lo[i], lo[j], hi[j], hi[i]))


def finish(obj, sharp_deg):
    """Outward normals, smooth shading with crisp edges above `sharp_deg`."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.shade_smooth()  # the operator only acts on selected objects
    obj.data.set_sharp_from_angle(angle=math.radians(sharp_deg))


# --- Box (walnut) ------------------------------------------------------------------------------
# A lidded desk box: a recessed foot band, the body set 1.5 mm inside the lid, a shadow seam
# under the lid and a rounded top edge. The top stays flat at y 0.285, where the tickets slip in.
box_profile = [  # (y, inset)
    (BOX_BOTTOM, 0.010),
    (BOX_BOTTOM + 0.0015, 0.0085),
    (0.041, 0.0085),
    (0.041, 0.0030),
    (0.0425, 0.0015),
    (0.2305, 0.0015),
    (0.2305, 0.0040),
    (0.2335, 0.0040),
    (0.2335, 0.0005),
    (0.2345, 0.0),
]
LID_ROUND = 0.006
for k in range(7):
    a = math.radians(90 * k / 6)
    box_profile.append((BOX_TOP - LID_ROUND + LID_ROUND * math.sin(a), LID_ROUND * (1 - math.cos(a))))
bm = bmesh.new()
rings = []
for y, inset in box_profile:
    outline = rounded_rect(BOX_W / 2 - inset, BOX_D / 2 - inset, BOX_RADIUS - inset * 0.5, 8)
    rings.append([(x, y, z) for x, z in outline])
loft(bm, rings, cap_bottom=True, cap_top=True)
box = new_object('box', bm)
finish(box, 35)

# --- Spindle (brass) ---------------------------------------------------------------------------
# One turned piece: a weighted base disc with a chamfered rim and a ring groove, a small fillet
# into the rod, and a drawn point. The disc top stays at y 0.291, under the lowest ticket.
spindle_profile = [  # (radius, y)
    (DISC_R - 0.002, BOX_TOP),
    (DISC_R, BOX_TOP + 0.0015),
    (DISC_R, 0.2893),
    (DISC_R - 0.001, 0.2905),
    (DISC_R - 0.0025, DISC_TOP),
    (0.036, DISC_TOP),
    (0.035, DISC_TOP - 0.0007),
    (0.032, DISC_TOP - 0.0007),
    (0.031, DISC_TOP),
    (0.0105, DISC_TOP),
    (0.0085, DISC_TOP + 0.0003),
    (ROD_R + 0.0003, DISC_TOP + 0.0007),
    (ROD_R, DISC_TOP + 0.0012),
    (ROD_R, ROD_TOP),
    (0.0067, 0.638),
    (0.0058, 0.646),
    (0.0045, 0.653),
    (0.0029, 0.659),
    (0.0012, 0.6633),
    (0, TIP_TOP),
]
bm = bmesh.new()
lathe(bm, spindle_profile, 32)
spindle = new_object('spindle', bm)
finish(spindle, 50)

# --- Ticket (paper) ----------------------------------------------------------------------------
# A card ticket with rounded corners on the right and a torn stub edge on the left, its arris
# softened. Centered on its own origin: code places each instance (spindle.ts ticketMatrix).
hx, hz = TICKET_W / 2, TICKET_D / 2
TEETH = 9
outline = [(x, z) for x, z in rounded_rect(hx, hz, 0.005, 4) if x > 0]  # the right half's corners
outline.append((-hx + 0.0012, hz))
for i in range(TEETH * 2 + 1):  # torn stub: a shallow zigzag down the left edge
    z = hz - (i / (TEETH * 2)) * TICKET_D
    if 0 < i < TEETH * 2:
        outline.append((-hx + (0.0012 if i % 2 == 0 else 0.0), z))
outline.append((-hx + 0.0012, -hz))
outline.sort(key=lambda p: math.atan2(p[1], p[0]))
ARRIS = 0.0007


def inset_outline(pts, d):
    """Offset a closed counter-clockwise outline inward by about `d` (mitred vertex normals)."""
    out = []
    n = len(pts)
    for i in range(n):
        px, pz = pts[i - 1]
        cx, cz = pts[i]
        nx, nz = pts[(i + 1) % n]
        e1 = (cx - px, cz - pz)
        e2 = (nx - cx, nz - cz)
        l1 = math.hypot(*e1) or 1
        l2 = math.hypot(*e2) or 1
        # Inward normals of a counter-clockwise outline point left of each edge.
        n1 = (-e1[1] / l1, e1[0] / l1)
        n2 = (-e2[1] / l2, e2[0] / l2)
        mx, mz = n1[0] + n2[0], n1[1] + n2[1]
        ml = math.hypot(mx, mz) or 1
        mx, mz = mx / ml, mz / ml
        cos = max(0.5, mx * n1[0] + mz * n1[1])
        out.append((cx + mx * d / cos, cz + mz * d / cos))
    return out


ticket_rings = []
for y, d in ((-TICKET_T / 2, ARRIS), (-TICKET_T / 2 + ARRIS, 0.0), (TICKET_T / 2 - ARRIS, 0.0), (TICKET_T / 2, ARRIS)):
    ticket_rings.append([(x, y, z) for x, z in inset_outline(outline, d)])
bm = bmesh.new()
loft(bm, ticket_rings, cap_bottom=True, cap_top=True)
ticket = new_object('ticket', bm)
finish(ticket, 40)

# --- Stamp (graphite) --------------------------------------------------------------------------
# A blank double-ruled stamp impression: a heavy outer rule and a fine inner rule, nothing inside.
# Centered on its own origin; code turns it 8 degrees on the ticket's corner (spindle.ts).
bm = bmesh.new()
sh = STAMP_T / 2
for (ohx, ohz, r_o), width in (((STAMP_W / 2, STAMP_D / 2, 0.003), 0.0028), ((STAMP_W / 2 - 0.0044, STAMP_D / 2 - 0.0044, 0.0015), 0.0009)):
    outer = rounded_rect(ohx, ohz, r_o, 3)
    inner = rounded_rect(ohx - width, ohz - width, max(r_o - width, 0.0003), 3)
    ob = [bm.verts.new(b(x, -sh, z)) for x, z in outer]
    ot = [bm.verts.new(b(x, sh, z)) for x, z in outer]
    it = [bm.verts.new(b(x, sh, z)) for x, z in inner]
    ib = [bm.verts.new(b(x, -sh, z)) for x, z in inner]
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))  # outer wall
        bm.faces.new((ot[i], ot[j], it[j], it[i]))  # inked top
        bm.faces.new((it[i], it[j], ib[j], ib[i]))  # inner wall
stamp = new_object('stamp', bm)
finish(stamp, 40)

PARTS = (box, spindle, ticket, stamp)
counts = {}
for obj in PARTS:
    obj.data.calc_loop_triangles()
    counts[obj.name] = len(obj.data.loop_triangles)

# --- UVs ---------------------------------------------------------------------------------------
# TEXCOORD_0 'grain': box-projected walnut grain on the box (bands run along x on every face, as on
# the v1.2 RoundedBox); a placeholder on the others. TEXCOORD_1 'ao': one atlas for all four parts.
for obj in PARTS:
    obj.data.uv_layers.new(name='grain')
    obj.data.uv_layers.new(name='ao')
grain = box.data.uv_layers['grain']
for poly in box.data.polygons:
    nx, ny, nz = (abs(c) for c in poly.normal)
    for li in poly.loop_indices:
        x, y, z = box.data.vertices[box.data.loops[li].vertex_index].co
        if nz >= max(nx, ny):  # top and bottom (Blender z is three y): x along u, depth along v
            uv = (x / BOX_W + 0.5, y / BOX_D + 0.5)
        elif ny >= nx:  # front and back
            uv = (x / BOX_W + 0.5, (z - BOX_BOTTOM) / BOX_D)
        else:  # the ends
            uv = (y / BOX_D + 0.5, (z - BOX_BOTTOM) / BOX_D)
        grain.data[li].uv = uv

bpy.ops.object.select_all(action='DESELECT')
for obj in PARTS:
    obj.data.uv_layers.active = obj.data.uv_layers['ao']
    obj.select_set(True)
bpy.context.view_layer.objects.active = box
bpy.ops.object.mode_set(mode='EDIT')  # multi-object edit: one shared layout for every part
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.006, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
# The box's underside is only seen from below in the inspector: a small island is enough for it.
ao = box.data.uv_layers['ao'].data
for poly in box.data.polygons:
    if poly.normal.z < -0.99 and poly.center.z < BOX_BOTTOM + 1e-4:
        loops = list(poly.loop_indices)
        cu = sum(ao[li].uv[0] for li in loops) / len(loops)
        cv = sum(ao[li].uv[1] for li in loops) / len(loops)
        for li in loops:
            u, v = ao[li].uv
            ao[li].uv = (cu + (u - cu) * 0.2, cv + (v - cv) * 0.2)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
bpy.ops.object.mode_set(mode='OBJECT')
for obj in PARTS[1:]:
    src = obj.data.uv_layers['ao'].data
    dst = obj.data.uv_layers['grain'].data
    for i in range(len(src)):
        dst[i].uv = src[i].uv


def raster_coverage(objs, size=512):
    """Count atlas texels claimed by more than one part (should be zero)."""
    owner = np.zeros((size, size), dtype=np.int32)
    clash = 0
    for k, obj in enumerate(objs, start=1):
        mask = np.zeros((size, size), dtype=bool)
        uv = obj.data.uv_layers['ao'].data
        for tri in obj.data.loop_triangles:
            pts = np.array([uv[li].uv for li in tri.loops]) * size
            x0, y0 = np.floor(pts.min(axis=0)).astype(int)
            x1, y1 = np.ceil(pts.max(axis=0)).astype(int)
            xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, size)) + 0.5, np.arange(max(y0, 0), min(y1, size)) + 0.5)
            if xs.size == 0:
                continue
            (ax, ay), (bx, by), (cx, cy) = pts
            det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(det) < 1e-12:
                continue
            l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / det
            l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / det
            inside = (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
            mask[ys[inside].astype(int), xs[inside].astype(int)] = True
        clash += int(np.count_nonzero(mask & (owner > 0)))
        owner[mask] = k
    return clash, float(np.count_nonzero(owner)) / (size * size)


clash, used = raster_coverage(PARTS)
print(f'atlas: {used:.0%} of texels used, {clash} texels shared between parts')
assert clash == 0, 'the AO atlas islands of two parts overlap'

# --- Bake --------------------------------------------------------------------------------------
# Occluders that are not exported: the 13 lower tickets of the rest stack. The baked ticket sits
# on top of that stack (the rod through it) and the stamp on its corner, so each part darkens
# where it meets the others. No floor: the kit's contact shadow grounds the box in the case, and
# the inspector's view from below should show lit walnut, not a black underside.
occluders = []
for level in range(STACKED - 1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    o = new_object(f'stand-in-{level}', bm)
    o.scale = (TICKET_W, TICKET_D, TICKET_T)
    o.location = b(0, TICKET_BASE + level * TICKET_PITCH + TICKET_T / 2, 0)
    occluders.append(o)
top_center = TICKET_BASE + (STACKED - 1) * TICKET_PITCH + TICKET_T / 2
ticket.location = b(0, top_center, 0)
stamp_yaw = math.radians(8)
stamp.location = b(0.045, top_center + TICKET_T / 2 + STAMP_T / 2, 0.032)
stamp.rotation_euler = (0, 0, stamp_yaw)  # Blender z is three y

world = bpy.data.worlds.new('ao')
world.light_settings.distance = 0.06  # local contact shading only, not the whole case
scene.world = world
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 128
SIZE = 1024
img = bpy.data.images.new('cfia-ao', SIZE, SIZE)
mat = bpy.data.materials.new('bake')
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image = img
node.select = True
mat.node_tree.nodes.active = node
for obj in PARTS:
    obj.data.materials.clear()
    obj.data.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT')
for obj in PARTS:
    obj.select_set(True)
bpy.context.view_layer.objects.active = box
print('bake', bpy.ops.object.bake(type='AO', margin=6))
arr = np.empty(len(img.pixels), dtype=np.float32)
img.pixels.foreach_get(arr)
px = arr[0::4]
print(f'ao bake: mean {px.mean():.3f}, min {px.min():.3f}, max {px.max():.3f}')

for size in (1024, 512):
    if size != img.size[0]:
        img.scale(size, size)
    img.filepath_raw = os.path.join(OUT, f'cfia-ao-{size}.webp')
    img.file_format = 'WEBP'
    img.save(filepath=img.filepath_raw, quality=82)

# --- Export ------------------------------------------------------------------------------------
# The instanced parts go back to their own origin; geometry, normals and both UV sets only.
ticket.location = (0, 0, 0)
stamp.location = (0, 0, 0)
stamp.rotation_euler = (0, 0, 0)
for o in occluders:
    bpy.data.objects.remove(o, do_unlink=True)
for obj in PARTS:
    obj.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT')
for obj in PARTS:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'cfia.glb'), export_format='GLB',
                          use_selection=True, export_materials='NONE', export_texcoords=True,
                          export_normals=True, export_yup=True, export_apply=True)
total = counts['box'] + counts['spindle'] + (STACKED + 1) * (counts['ticket'] + counts['stamp'])
print('triangles', counts, f'drawn with 15 tickets and stamps: {total}')
