# KlarUp foot, v1.3 Blender test (headless): a sculpted graphite plinth with a cradle for the
# disc, baked ambient occlusion, exported as glTF plus two AO textures.
# Run: python3 assets-src/blender/klarup-foot.py <out dir>   (needs the bpy package, Blender 5.3)
# Blender is Z up; the glTF export turns it Y up, so Blender (x, y, z) becomes three (x, z, -y).
# Three.js frame of the exhibit: the old foot was a 0.27 x 0.046 x 0.16 box centred at y 0.048,
# and the disc (radius 0.25, 0.052 thick, axis along z) is centred at y 0.309.
import math
import os
import sys

import bpy
import bmesh

OUT = sys.argv[-1]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Plinth: a softly rounded block, wider at the bottom, same envelope as the old box.
W, D, H = 0.27, 0.16, 0.046
BOTTOM = 0.025
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, BOTTOM + H / 2))
foot = bpy.context.active_object
foot.name = 'klarup-foot'
foot.scale = (W, D, H)
bpy.ops.object.transform_apply(scale=True)

# Taper: the top face is 8 percent narrower than the base.
bm = bmesh.new()
bm.from_mesh(foot.data)
for v in bm.verts:
    if v.co.z > BOTTOM + H / 2:
        v.co.x *= 0.92
        v.co.y *= 0.92
bm.to_mesh(foot.data)
bm.free()

# Cradle: subtract a cylinder slightly larger than the disc, so the disc sits in a shallow saddle.
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.253, depth=0.4, location=(0, 0, 0.309),
                                    rotation=(math.pi / 2, 0, 0))
cutter = bpy.context.active_object
mod = foot.modifiers.new('cradle', 'BOOLEAN')
mod.operation = 'DIFFERENCE'
mod.object = cutter
bpy.context.view_layer.objects.active = foot
bpy.ops.object.modifier_apply(modifier='cradle')
bpy.data.objects.remove(cutter, do_unlink=True)

# Soft edges, then a light subdivision for smooth fillets.
bev = foot.modifiers.new('bevel', 'BEVEL')
bev.width = 0.004
bev.segments = 4
bev.limit_method = 'ANGLE'
bev.angle_limit = math.radians(30)
bpy.ops.object.modifier_apply(modifier='bevel')
sub = foot.modifiers.new('sub', 'SUBSURF')
sub.levels = 2
sub.render_levels = 2
bpy.ops.object.modifier_apply(modifier='sub')
foot.data.shade_smooth()  # the operator only acts on selected objects

foot.data.shade_smooth()  # the operator only acts on selected objects
foot.data.calc_loop_triangles()
tris = len(foot.data.loop_triangles)

# UVs for the bake.
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
bpy.ops.object.mode_set(mode='OBJECT')

# A stand-in disc and floor so the AO darkens where they meet the foot (not exported).
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.25, depth=0.052, location=(0, 0, 0.309),
                                    rotation=(math.pi / 2, 0, 0))
disc = bpy.context.active_object
bpy.ops.mesh.primitive_plane_add(size=1.2, location=(0, 0, BOTTOM))
floor = bpy.context.active_object

# Bake AO with Cycles on the CPU.
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
mat = bpy.data.materials.new('bake')
mat.use_nodes = True
foot.data.materials.clear()  # the boolean leaves an empty slot first
foot.data.materials.append(mat)
img = bpy.data.images.new('klarup-foot-ao', 1024, 1024)
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image = img
node.select = True
mat.node_tree.nodes.active = node
bpy.ops.object.select_all(action='DESELECT')
foot.select_set(True)
bpy.context.view_layer.objects.active = foot
print('bake', bpy.ops.object.bake(type='AO', margin=8))
import numpy as np
arr = np.empty(len(img.pixels), dtype=np.float32)
img.pixels.foreach_get(arr)
px = arr[0::4]
print(f'ao bake: mean {px.mean():.3f}, min {px.min():.3f}, max {px.max():.3f}')

for size in (1024, 512):
    if size != img.size[0]:
        img.scale(size, size)
    img.filepath_raw = os.path.join(OUT, f'klarup-foot-ao-{size}.webp')
    img.file_format = 'WEBP'
    img.save(filepath=img.filepath_raw, quality=82)

# Export only the foot: geometry, normals and UVs; no materials or textures inside the glb.
bpy.data.objects.remove(disc, do_unlink=True)
bpy.data.objects.remove(floor, do_unlink=True)
foot.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT')
foot.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'klarup-foot.glb'), export_format='GLB',
                          use_selection=True, export_materials='NONE', export_texcoords=True,
                          export_normals=True, export_yup=True, export_apply=True)
print(f'klarup-foot: {tris} triangles, {len(foot.data.vertices)} blender vertices')
