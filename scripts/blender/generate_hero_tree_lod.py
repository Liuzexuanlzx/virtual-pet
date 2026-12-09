"""Bake an eight-view impostor atlas from the CC0 Island Tree 02 runtime GLB.

The atlas is intentionally small and self-contained. Runtime rendering uses one
upright camera-facing quad per hero tree beyond the high-detail distance.
"""

import json
import math
import os
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(os.environ.get("HERO_TREE_SOURCE", ROOT / "public/models/world/props/island_tree_02.glb"))
OUTPUT = Path(os.environ.get("HERO_TREE_LOD_OUTPUT", ROOT / "public/models/world/props/island_tree_02_impostor.png"))
VIEWS = 8
TILE_SIZE = 512
MAX_BYTES = 3 * 1024 * 1024


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
collection = scene.collection


def import_tree(index):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    roots = [obj for obj in imported if not obj.parent or obj.parent not in imported]
    anchor = bpy.data.objects.new(f"hero_tree_view_{index}", None)
    collection.objects.link(anchor)
    for obj in roots:
        obj.parent = anchor
    return anchor, imported


def world_points(objects):
    points = []
    for obj in objects:
        if obj.type != "MESH":
            continue
        points.extend(obj.matrix_world @ Vector(corner) for corner in obj.bound_box)
    return points


views = []
imported_objects = []
for view_index in range(VIEWS):
    anchor, imported = import_tree(view_index)
    views.append(anchor)
    imported_objects.extend(imported)

source_points = world_points(imported_objects)
min_x = min(point.x for point in source_points)
max_x = max(point.x for point in source_points)
min_y = min(point.y for point in source_points)
max_y = max(point.y for point in source_points)
min_z = min(point.z for point in source_points)
max_z = max(point.z for point in source_points)
height = max_z - min_z
width = max(max_x - min_x, max_y - min_y)
ortho_scale = max(height, width) * 1.18

# Rotate each copy by one eighth turn, then center its measured silhouette in
# its own square atlas tile before rendering the whole strip in one pass.
for view_index, anchor in enumerate(views):
    anchor.rotation_euler = (0, 0, math.pi * 2 / VIEWS * view_index)
    anchor.location.x = 0
bpy.context.view_layer.update()

for view_index, anchor in enumerate(views):
    view_meshes = []
    for obj in imported_objects:
        root = obj
        while root.parent:
            root = root.parent
        if root == anchor and obj.type == "MESH":
            view_meshes.append(obj)
    points = world_points(view_meshes)
    current_center = (min(point.x for point in points) + max(point.x for point in points)) * 0.5
    tile_center = (view_index - (VIEWS - 1) * 0.5) * ortho_scale
    anchor.location.x = tile_center - current_center
bpy.context.view_layer.update()

center_y = (min_y + max_y) * 0.5
center_z = (min_z + max_z) * 0.5
camera_data = bpy.data.cameras.new("hero_tree_lod_camera")
camera = bpy.data.objects.new("hero_tree_lod_camera", camera_data)
collection.objects.link(camera)
camera.location = (0, center_y - max(20.0, ortho_scale * 5), center_z)
camera.rotation_euler = (Vector((0, center_y, center_z)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
# Blender's orthographic scale controls total camera width for landscape
# renders. Keep one tree-sized vertical slice in each atlas tile instead of
# cropping the silhouette to 1 / VIEWS of its height.
camera_data.ortho_scale = ortho_scale * VIEWS
scene.camera = camera

world = bpy.data.worlds.new("hero_tree_lod_world")
if world.node_tree is None:
    world.use_nodes = True
background = world.node_tree.nodes.get("Background")
background.inputs["Color"].default_value = (0.42, 0.5, 0.46, 1.0)
background.inputs["Strength"].default_value = 0.75
scene.world = world


def add_area_light(name, location, energy, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0, center_y, center_z)) - obj.location).to_track_quat("-Z", "Y").to_euler()


add_area_light("hero_tree_key", (-7, center_y - 9, center_z + 10), 1300, 6)
add_area_light("hero_tree_fill", (8, center_y - 5, center_z + 5), 800, 7)
add_area_light("hero_tree_rim", (0, center_y + 8, center_z + 8), 1000, 6)

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = TILE_SIZE * VIEWS
scene.render.resolution_y = TILE_SIZE
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.render.image_settings.compression = 75
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.filepath = str(OUTPUT)

bpy.ops.render.render(write_still=True)
output_bytes = OUTPUT.stat().st_size
if output_bytes > MAX_BYTES:
    raise RuntimeError(f"Hero-tree impostor atlas is {output_bytes} bytes; budget is {MAX_BYTES} bytes")

print("HERO_TREE_LOD " + json.dumps({
    "source": str(SOURCE.relative_to(ROOT)),
    "output": str(OUTPUT.relative_to(ROOT)),
    "views": VIEWS,
    "tileSize": TILE_SIZE,
    "bytes": output_bytes,
}, sort_keys=True))
