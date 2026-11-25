import bpy
import math
import os
from mathutils import Vector

ROOT = os.getcwd()
OUT_PETS = os.path.join(ROOT, 'public', 'models', 'world', 'pets')
OUT_SOURCE = os.path.join(ROOT, 'public', 'models', 'world', 'source')
os.makedirs(OUT_PETS, exist_ok=True)
os.makedirs(OUT_SOURCE, exist_ok=True)

# Five deform joints share one compact, upward-curling tail envelope. Keeping
# the curve here prevents the armature and the fitted mesh from drifting apart.
TAIL_CURVE = (
    (0.0, 0.34, 0.35),
    (0.0, 0.48, 0.40),
    (0.012, 0.60, 0.47),
    (0.026, 0.69, 0.57),
    (0.038, 0.72, 0.67),
    (0.030, 0.67, 0.76),
)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 60


def srgb(hex_value):
    value = hex_value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


def material(name, color, roughness=0.62):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = srgb(color)
        bsdf.inputs['Roughness'].default_value = roughness
    mat.diffuse_color = srgb(color)
    return mat


def prepare_mesh(obj, mat, bone, name):
    obj.name = name
    obj.data.name = name + 'Mesh'
    obj.data.materials.append(mat)
    if bone:
        group = obj.vertex_groups.new(name=bone)
        group.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def apply_scale(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)


def sphere(name, location, scale, mat, bone, segments=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.scale = scale
    apply_scale(obj)
    return prepare_mesh(obj, mat, bone, name)


def cube(name, location, scale, mat, bone, rotation=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.object
    obj.scale = scale
    apply_scale(obj)
    if bevel > 0:
        mod = obj.modifiers.new('SoftEdges', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return prepare_mesh(obj, mat, bone, name)


def cylinder_between(name, start, end, radius, mat, bone, vertices=12, radius2=None):
    start = Vector(start)
    end = Vector(end)
    direction = end - start
    length = direction.length
    midpoint = (start + end) * 0.5
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=midpoint)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=length, location=midpoint)
    obj = bpy.context.object
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = direction.to_track_quat('Z', 'Y')
    apply_scale(obj)
    return prepare_mesh(obj, mat, bone, name)


def torus(name, location, major_radius, minor_radius, mat, bone, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(location=location, rotation=rotation, major_radius=major_radius, minor_radius=minor_radius, major_segments=24, minor_segments=8)
    obj = bpy.context.object
    obj.name = name
    apply_scale(obj)
    return prepare_mesh(obj, mat, bone, name)


def build_armature():
    arm_data = bpy.data.armatures.new('PetRig')
    arm_obj = bpy.data.objects.new('PetRig', arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def bone(name, head, tail, parent=None, connected=False):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        b.use_deform = True
        if parent:
            b.parent = eb[parent]
            b.use_connect = connected
        return b

    bone('root', (0, 0, 0.0), (0, 0, 0.09))
    bone('spine', (0, 0.28, 0.3), (0, 0.04, 0.32), 'root')
    bone('spine.02', (0, 0.04, 0.32), (0, -0.26, 0.35), 'spine', True)
    bone('chest', (0, -0.26, 0.35), (0, -0.43, 0.43), 'spine.02', True)
    bone('neck', (0, -0.43, 0.43), (0, -0.48, 0.47), 'chest', True)
    bone('neck.02', (0, -0.48, 0.47), (0, -0.52, 0.51), 'neck', True)
    bone('head', (0, -0.52, 0.51), (0, -0.72, 0.59), 'neck.02', True)
    bone('jaw', (0, -0.65, 0.51), (0, -0.77, 0.47), 'head')
    for index, (head, tail) in enumerate(zip(TAIL_CURVE, TAIL_CURVE[1:]), 1):
        bone(f'tail.{index:02d}', head, tail, 'spine' if index == 1 else f'tail.{index - 1:02d}', index > 1)
    bone('ear.L', (-0.14, -0.55, 0.71), (-0.22, -0.55, 0.93), 'head')
    bone('ear.R', (0.14, -0.55, 0.71), (0.22, -0.55, 0.93), 'head')
    bone('ear.L.tip', (-0.22, -0.55, 0.93), (-0.26, -0.54, 1.02), 'ear.L', True)
    bone('ear.R.tip', (0.22, -0.55, 0.93), (0.26, -0.54, 1.02), 'ear.R', True)
    bone('eye.L', (-0.105, -0.78, 0.61), (-0.105, -0.84, 0.61), 'head')
    bone('eye.R', (0.105, -0.78, 0.61), (0.105, -0.84, 0.61), 'head')

    for suffix, x, y in [('FL', -0.18, -0.24), ('FR', 0.18, -0.24), ('BL', -0.18, 0.22), ('BR', 0.18, 0.22)]:
        bone(f'leg.{suffix}.upper', (x, y, 0.3), (x, y, 0.16), 'spine')
        bone(f'leg.{suffix}.lower', (x, y, 0.16), (x, y, 0.07), f'leg.{suffix}.upper', True)
        bone(f'foot.{suffix}', (x, y, 0.07), (x, y - 0.12, 0.045), f'leg.{suffix}.lower', True)
        for toe_index, toe_offset in enumerate((-0.035, 0, 0.035)):
            bone(
                f'toe.{suffix}.{toe_index}',
                (x + toe_offset, y - 0.11, 0.045),
                (x + toe_offset * 1.2, y - 0.17, 0.04),
                f'foot.{suffix}',
            )

    bpy.ops.object.mode_set(mode='OBJECT')
    arm_obj.show_in_front = True
    arm_data.display_type = 'OCTAHEDRAL'
    return arm_obj


def species_palette(species):
    palettes = {
        'fox': {'body': '#d98746', 'accent': '#f3e4c8', 'ear': '#d97f70', 'collar': '#5d8b83'},
        'rabbit': {'body': '#e8dfd0', 'accent': '#f7f2e8', 'ear': '#e3aeb0', 'collar': '#8c7cac'},
        'bear': {'body': '#9a6f55', 'accent': '#d2b28e', 'ear': '#bc8d76', 'collar': '#6d8c72'},
        'cat': {'body': '#9aa7a4', 'accent': '#f0e9dc', 'ear': '#d9a7a9', 'collar': '#d4a851'},
    }
    return palettes[species]


def join_objects(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + 'Mesh'
    return obj


def smooth_union(obj, voxel_size=0.014, smooth_iterations=3, target_triangles=15000):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    remesh = obj.modifiers.new('VoxelUnion', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = voxel_size
    remesh.use_smooth_shade = True
    remesh.use_remove_disconnected = False
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    smooth_mod = obj.modifiers.new('SurfaceSmooth', 'SMOOTH')
    smooth_mod.factor = 0.5
    smooth_mod.iterations = smooth_iterations + 3
    bpy.ops.object.modifier_apply(modifier=smooth_mod.name)
    subdivision = obj.modifiers.new('SurfaceRefine', 'SUBSURF')
    subdivision.subdivision_type = 'CATMULL_CLARK'
    subdivision.levels = 1
    subdivision.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=subdivision.name)
    obj.data.calc_loop_triangles()
    current_triangles = max(1, len(obj.data.loop_triangles))
    decimate = obj.modifiers.new('GameBudget', 'DECIMATE')
    decimate.ratio = min(1.0, target_triangles / current_triangles)
    if hasattr(decimate, 'use_collapse_triangulate'):
        decimate.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def point_segment_distance(point, start, end):
    line = end - start
    length_sq = line.length_squared
    if length_sq < 1e-8:
        return (point - start).length
    t = max(0.0, min(1.0, (point - start).dot(line) / length_sq))
    return (point - (start + line * t)).length


def assign_soft_weights(obj, rig, allowed_bones):
    segments = []
    for name in allowed_bones:
        bone = rig.data.bones.get(name)
        if bone:
            segments.append((name, bone.head_local.copy(), bone.tail_local.copy()))
    for name, _, _ in segments:
        if obj.vertex_groups.get(name) is None:
            obj.vertex_groups.new(name=name)
    for vertex in obj.data.vertices:
        # Joined accessories carry rigid groups from their source primitives.
        # Clear them before fitting the shared soft weights so totals stay at 1.
        for membership in list(vertex.groups):
            obj.vertex_groups[membership.group].remove([vertex.index])
        ranked = sorted(((point_segment_distance(vertex.co, start, end), name) for name, start, end in segments), key=lambda item: item[0])
        selected = ranked[:2]
        raw = [(name, 1.0 / ((distance + 0.025) ** 3)) for distance, name in selected]
        total = sum(weight for _, weight in raw) or 1.0
        for name, weight in raw:
            obj.vertex_groups[name].add([vertex.index], weight / total, 'REPLACE')


def assert_normalized_weights(obj):
    for vertex in obj.data.vertices:
        weights = [membership.weight for membership in vertex.groups if membership.weight > 0.0001]
        total = sum(weights)
        if not 1 <= len(weights) <= 4 or abs(total - 1.0) > 0.0001:
            raise RuntimeError(f'{obj.name} vertex {vertex.index} has {len(weights)} influences summing to {total}')


def weighted_group(name, parts, rig, allowed_bones, voxel=False):
    obj = join_objects(parts, name)
    if voxel:
        smooth_union(obj)
    assign_soft_weights(obj, rig, allowed_bones)
    return obj


def add_pet_geometry(rig, species):
    palette = species_palette(species)
    body_mat = material('PetBody', palette['body'], 0.78)
    accent = material('PetAccent', palette['accent'], 0.82)
    ear_inner = material('PetInnerEar', palette['ear'], 0.72)
    collar = material('PetCollar', palette['collar'], 0.6)
    eye = material('PetEyeDark', '#2b2422', 0.26)
    eye_white = material('PetEyeWhite', '#fffaf0', 0.42)
    nose = material('PetNose', '#6e4942', 0.55)
    blush = material('PetBlush', '#d88f86', 0.7)

    body_scale = {'fox': (0.27, 0.46, 0.25), 'rabbit': (0.25, 0.38, 0.27), 'bear': (0.32, 0.46, 0.3), 'cat': (0.24, 0.4, 0.24)}[species]
    head_scale = {'fox': (0.3, 0.28, 0.27), 'rabbit': (0.26, 0.25, 0.24), 'bear': (0.3, 0.28, 0.27), 'cat': (0.27, 0.25, 0.25)}[species]
    meshes = []

    # One fused body/head/ears/legs/tail shell.
    body_parts = [
        sphere('Body', (0, 0.02, 0.36), body_scale, body_mat, None),
        sphere('Chest', (0, -0.2, 0.39), (body_scale[0] * 0.92, body_scale[1] * 0.72, body_scale[2] * 1.04), body_mat, None),
        cylinder_between('Neck', (0, -0.38, 0.4), (0, -0.52, 0.51), 0.16, body_mat, None, radius2=0.13),
        sphere('Head', (0, -0.57, 0.59), head_scale, body_mat, None, 24, 18),
    ]

    if species == 'fox':
        for side, suffix in [(-1, 'L'), (1, 'R')]:
            body_parts.append(cylinder_between(f'Ear.{suffix}', (side * 0.13, -0.56, 0.74), (side * 0.24, -0.54, 1.02), 0.14, body_mat, None, vertices=4, radius2=0.015))
        for index, scale in zip(range(1, 6), ((0.16, 0.20, 0.16), (0.145, 0.155, 0.15), (0.115, 0.125, 0.135), (0.09, 0.10, 0.12), (0.065, 0.075, 0.085))):
            body_parts.append(sphere(f'Tail.{index}', TAIL_CURVE[index], scale, body_mat, None))
    elif species == 'rabbit':
        for side, suffix in [(-1, 'L'), (1, 'R')]:
            body_parts.append(sphere(f'Ear.{suffix}', (side * 0.12, -0.57, 0.91), (0.085, 0.07, 0.31), body_mat, None))
        body_parts.append(sphere('TailPuff', (0, 0.54, 0.4), (0.12, 0.12, 0.12), body_mat, None))
    elif species == 'bear':
        for side, suffix in [(-1, 'L'), (1, 'R')]:
            body_parts.append(sphere(f'Ear.{suffix}', (side * 0.2, -0.53, 0.79), (0.12, 0.08, 0.12), body_mat, None))
        body_parts.append(sphere('TailStub', (0, 0.46, 0.37), (0.11, 0.11, 0.11), body_mat, None))
    else:
        for side, suffix in [(-1, 'L'), (1, 'R')]:
            body_parts.append(cylinder_between(f'Ear.{suffix}', (side * 0.13, -0.55, 0.76), (side * 0.21, -0.54, 0.95), 0.12, body_mat, None, vertices=4, radius2=0.016))
        for index, radius in zip(range(1, 6), (0.055, 0.050, 0.042, 0.034, 0.026)):
            body_parts.append(cylinder_between(
                f'Tail.{index}',
                TAIL_CURVE[index - 1],
                TAIL_CURVE[index],
                radius,
                body_mat,
                None,
                radius2=(0.050, 0.042, 0.034, 0.026, 0.014)[index - 1],
            ))

    for suffix, x, y in [('FL', -0.18, -0.24), ('FR', 0.18, -0.24), ('BL', -0.18, 0.22), ('BR', 0.18, 0.22)]:
        body_parts.append(cylinder_between(f'UpperLeg.{suffix}', (x, y, 0.32), (x, y, 0.18), 0.085, body_mat, None, radius2=0.065))
        body_parts.append(sphere(f'Knee.{suffix}', (x, y, 0.18), (0.07, 0.07, 0.07), body_mat, None))
        body_parts.append(cylinder_between(f'LowerLeg.{suffix}', (x, y, 0.18), (x, y, 0.075), 0.065, body_mat, None, radius2=0.052))

    body_obj = join_objects(body_parts, 'PetBodyShell')
    body_obj = smooth_union(body_obj, voxel_size=0.012, smooth_iterations=4, target_triangles=14000)
    assign_soft_weights(body_obj, rig, [
        'spine', 'spine.02', 'chest', 'neck', 'neck.02', 'head',
        'ear.L', 'ear.L.tip', 'ear.R', 'ear.R.tip', 'tail.01', 'tail.02', 'tail.03', 'tail.04', 'tail.05',
        'leg.FL.upper', 'leg.FL.lower', 'leg.FR.upper', 'leg.FR.lower',
        'leg.BL.upper', 'leg.BL.lower', 'leg.BR.upper', 'leg.BR.lower',
    ])
    meshes.append(body_obj)

    accent_parts = [
        sphere('Muzzle', (0, -0.77, 0.52), (0.16, 0.12, 0.1), accent, None),
        sphere('ChestPatch', (0, -0.43, 0.37), (0.16, 0.08, 0.2), accent, None),
        sphere('EyeWhite.L', (-0.105, -0.786, 0.62), (0.058, 0.025, 0.065), eye_white, 'eye.L'),
        sphere('Pupil.L', (-0.105, -0.807, 0.62), (0.028, 0.012, 0.035), eye, 'eye.L'),
        sphere('EyeWhite.R', (0.105, -0.786, 0.62), (0.058, 0.025, 0.065), eye_white, 'eye.R'),
        sphere('Pupil.R', (0.105, -0.807, 0.62), (0.028, 0.012, 0.035), eye, 'eye.R'),
        sphere('Nose', (0, -0.888, 0.56), (0.055, 0.035, 0.04), nose, 'head'),
        sphere('Mouth', (0, -0.875, 0.49), (0.07, 0.022, 0.025), eye, 'jaw'),
        sphere('Cheek.L', (-0.2, -0.735, 0.52), (0.055, 0.012, 0.035), blush, 'head'),
        sphere('Cheek.R', (0.2, -0.735, 0.52), (0.055, 0.012, 0.035), blush, 'head'),
    ]
    for suffix, x, y in [('FL', -0.18, -0.24), ('FR', 0.18, -0.24), ('BL', -0.18, 0.22), ('BR', 0.18, 0.22)]:
        accent_parts.append(sphere(f'Paw.{suffix}', (x, y - 0.025, 0.06), (0.085, 0.105, 0.055), accent, f'foot.{suffix}'))
        for toe_index, toe_offset in enumerate((-0.04, 0, 0.04)):
            accent_parts.append(sphere(
                f'Toe.{suffix}.{toe_index}',
                (x + toe_offset, y - 0.115, 0.044),
                (0.026, 0.045, 0.025),
                accent,
                f'toe.{suffix}.{toe_index}',
                segments=8,
                rings=6,
            ))
    if species == 'fox':
        accent_parts += [sphere('InnerEar.L', (-0.14, -0.59, 0.81), (0.07, 0.023, 0.2), ear_inner, 'ear.L'), sphere('InnerEar.R', (0.14, -0.59, 0.81), (0.07, 0.023, 0.2), ear_inner, 'ear.R')]
        accent_parts.append(sphere('TailTip', TAIL_CURVE[-1], (0.072, 0.082, 0.092), accent, 'tail.05'))
    elif species == 'rabbit':
        accent_parts += [sphere('InnerEar.L', (-0.12, -0.625, 0.93), (0.045, 0.018, 0.22), ear_inner, 'ear.L'), sphere('InnerEar.R', (0.12, -0.625, 0.93), (0.045, 0.018, 0.22), ear_inner, 'ear.R')]
    elif species == 'bear':
        accent_parts += [sphere('InnerEar.L', (-0.2, -0.6, 0.79), (0.065, 0.022, 0.07), ear_inner, 'ear.L'), sphere('InnerEar.R', (0.2, -0.6, 0.79), (0.065, 0.022, 0.07), ear_inner, 'ear.R')]
    else:
        accent_parts += [sphere('InnerEar.L', (-0.135, -0.58, 0.79), (0.06, 0.018, 0.14), ear_inner, 'ear.L'), sphere('InnerEar.R', (0.135, -0.58, 0.79), (0.06, 0.018, 0.14), ear_inner, 'ear.R')]
        accent_parts.append(sphere('TailTip', TAIL_CURVE[-1], (0.04, 0.05, 0.05), accent, 'tail.05'))
    accent_obj = join_objects(accent_parts, 'PetAccentShell')
    toe_bones = [f'toe.{suffix}.{toe_index}' for suffix in ('FL', 'FR', 'BL', 'BR') for toe_index in range(3)]
    assign_soft_weights(accent_obj, rig, [
        'head', 'jaw', 'eye.L', 'eye.R', 'ear.L', 'ear.L.tip', 'ear.R', 'ear.R.tip', 'tail.05',
        'foot.FL', 'foot.FR', 'foot.BL', 'foot.BR', *toe_bones,
    ])
    meshes.append(accent_obj)

    # Collar is deliberately a separate accessory rather than fused into fur.
    meshes.append(torus('Collar', (0, -0.45, 0.49), 0.17, 0.03, collar, 'neck', rotation=(math.pi / 2, 0, 0)))

    body = join_objects(meshes, 'PetSkinnedMesh')
    body.data.name = 'PetSkinnedMesh'
    assert_normalized_weights(body)
    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    body.data.validate()
    body.data.update()
    return body


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.location = (0, 0, 0)
        pb.rotation_euler = (0, 0, 0)
        pb.scale = (1, 1, 1)


def keyframe_pose(rig, frame, rotations=None, locations=None, scales=None):
    for name, rotation in (rotations or {}).items():
        pb = rig.pose.bones.get(name)
        if pb:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = rotation
            pb.keyframe_insert('rotation_euler', frame=frame)
    for name, location in (locations or {}).items():
        pb = rig.pose.bones.get(name)
        if pb:
            pb.location = location
            pb.keyframe_insert('location', frame=frame)
    for name, scale in (scales or {}).items():
        pb = rig.pose.bones.get(name)
        if pb:
            pb.scale = scale
            pb.keyframe_insert('scale', frame=frame)


def new_action(rig, name, frames):
    reset_pose(rig)
    if rig.animation_data is None:
        rig.animation_data_create()
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for frame, pose in frames:
        keyframe_pose(rig, frame, pose.get('rot'), pose.get('loc'), pose.get('scale'))
    if hasattr(action, 'use_frame_range'):
        action.use_frame_range = True
        action.frame_start = frames[0][0]
        action.frame_end = frames[-1][0]
    return action


def build_actions(rig):
    actions = []
    actions.append(new_action(rig, 'Idle', [
        (1, {'rot': {'head': (0, 0, 0), 'tail.01': (0, 0, 0)}}),
        (20, {'rot': {'head': (0, 0.05, 0.035), 'tail.01': (0, 0.35, 0), 'tail.02': (0, 0.25, 0)}}),
        (40, {'rot': {'head': (0, -0.04, -0.03), 'tail.01': (0, -0.3, 0), 'tail.02': (0, -0.2, 0)}}),
        (60, {'rot': {'head': (0, 0, 0), 'tail.01': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Walk', [
        (1, {'rot': {'leg.FL.upper': (0.55, 0, 0), 'leg.FR.upper': (-0.55, 0, 0), 'leg.BL.upper': (-0.5, 0, 0), 'leg.BR.upper': (0.5, 0, 0), 'head': (0, 0, -0.03)}, 'loc': {'root': (0, 0, 0)}}),
        (8, {'rot': {'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.BL.upper': (0, 0, 0), 'leg.BR.upper': (0, 0, 0), 'head': (0, 0, 0)}, 'loc': {'root': (0, 0, 0.025)}}),
        (15, {'rot': {'leg.FL.upper': (-0.55, 0, 0), 'leg.FR.upper': (0.55, 0, 0), 'leg.BL.upper': (0.5, 0, 0), 'leg.BR.upper': (-0.5, 0, 0), 'head': (0, 0, 0.03)}, 'loc': {'root': (0, 0, 0)}}),
        (22, {'rot': {'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.BL.upper': (0, 0, 0), 'leg.BR.upper': (0, 0, 0)}, 'loc': {'root': (0, 0, 0.025)}}),
        (30, {'rot': {'leg.FL.upper': (0.55, 0, 0), 'leg.FR.upper': (-0.55, 0, 0), 'leg.BL.upper': (-0.5, 0, 0), 'leg.BR.upper': (0.5, 0, 0), 'head': (0, 0, -0.03)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Run', [
        (1, {'rot': {'leg.FL.upper': (0.9, 0, 0), 'leg.FR.upper': (-0.9, 0, 0), 'leg.BL.upper': (-0.8, 0, 0), 'leg.BR.upper': (0.8, 0, 0), 'spine': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (6, {'rot': {'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.BL.upper': (0, 0, 0), 'leg.BR.upper': (0, 0, 0), 'spine': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0.05)}}),
        (11, {'rot': {'leg.FL.upper': (-0.9, 0, 0), 'leg.FR.upper': (0.9, 0, 0), 'leg.BL.upper': (0.8, 0, 0), 'leg.BR.upper': (-0.8, 0, 0), 'spine': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (16, {'rot': {'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.BL.upper': (0, 0, 0), 'leg.BR.upper': (0, 0, 0), 'spine': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0.05)}}),
        (21, {'rot': {'leg.FL.upper': (0.9, 0, 0), 'leg.FR.upper': (-0.9, 0, 0), 'leg.BL.upper': (-0.8, 0, 0), 'leg.BR.upper': (0.8, 0, 0), 'spine': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Sit', [
        (1, {'rot': {}}),
        (12, {'rot': {'leg.BL.upper': (-0.9, 0, 0), 'leg.BR.upper': (-0.9, 0, 0), 'leg.BL.lower': (1.1, 0, 0), 'leg.BR.lower': (1.1, 0, 0), 'head': (0, 0, 0.04)}, 'loc': {'root': (0, 0.12, -0.14)}}),
        (30, {'rot': {'leg.BL.upper': (-0.9, 0, 0), 'leg.BR.upper': (-0.9, 0, 0), 'leg.BL.lower': (1.1, 0, 0), 'leg.BR.lower': (1.1, 0, 0), 'head': (0, 0, 0.04)}, 'loc': {'root': (0, 0.12, -0.14)}}),
    ]))
    actions.append(new_action(rig, 'Sleep', [
        (1, {'rot': {'head': (0, 0, 0)}, 'scale': {'eye.L': (1, 1, 1), 'eye.R': (1, 1, 1)}}),
        (15, {'rot': {'head': (0.15, 0, 0.16), 'tail.01': (0, 0.2, 0)}, 'loc': {'root': (0, 0, -0.03)}, 'scale': {'eye.L': (1, 0.1, 1), 'eye.R': (1, 0.1, 1)}}),
        (60, {'rot': {'head': (0.15, 0, 0.16), 'tail.01': (0, 0.2, 0)}, 'loc': {'root': (0, 0, -0.03)}, 'scale': {'eye.L': (1, 0.1, 1), 'eye.R': (1, 0.1, 1)}}),
    ]))
    actions.append(new_action(rig, 'Greet', [
        (1, {'rot': {'leg.FR.upper': (0, 0, 0), 'tail.01': (0, 0, 0)}}),
        (10, {'rot': {'leg.FR.upper': (1.15, 0, 0), 'head': (-0.05, 0.08, 0.08), 'tail.01': (0, 0.7, 0)}}),
        (20, {'rot': {'leg.FR.upper': (0.85, 0, 0), 'head': (0.03, -0.08, -0.06), 'tail.01': (0, -0.55, 0)}}),
        (30, {'rot': {'leg.FR.upper': (0, 0, 0), 'tail.01': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Play', [
        (1, {'rot': {}, 'loc': {'root': (0, 0, 0)}}),
        (8, {'rot': {'head': (-0.12, 0.15, 0), 'tail.01': (0, 0.8, 0)}, 'loc': {'root': (0, 0, 0.12)}}),
        (16, {'rot': {'head': (0.08, -0.15, 0), 'tail.01': (0, -0.7, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (24, {'rot': {'head': (-0.12, 0.15, 0), 'tail.01': (0, 0.8, 0)}, 'loc': {'root': (0, 0, 0.12)}}),
        (32, {'rot': {}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Pet', [
        (1, {'rot': {'head': (0, 0, 0)}}),
        (12, {'rot': {'head': (0.12, 0.2, 0.16), 'tail.01': (0, 0.75, 0)}}),
        (22, {'rot': {'head': (0.08, -0.12, -0.12), 'tail.01': (0, -0.65, 0)}}),
        (30, {'rot': {'head': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Speak', [
        (1, {'rot': {'jaw': (0, 0, 0), 'head': (0, 0, 0)}}),
        (8, {'rot': {'jaw': (0.2, 0, 0), 'head': (0.03, 0.04, 0)}}),
        (14, {'rot': {'jaw': (0, 0, 0), 'head': (0, -0.03, 0)}}),
        (20, {'rot': {'jaw': (0.2, 0, 0), 'head': (0.03, 0.04, 0)}}),
        (30, {'rot': {'jaw': (0, 0, 0), 'head': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Dance', [
        (1, {'rot': {'chest': (0, 0, 0), 'head': (0, 0, 0), 'tail.01': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (10, {'rot': {'chest': (0, 0.15, 0.12), 'head': (-0.08, 0.18, 0.12), 'tail.01': (0, 0.8, 0), 'leg.FL.upper': (0.25, 0, 0), 'leg.BR.upper': (0.15, 0, 0)}, 'loc': {'root': (0, 0.02, 0.06)}}),
        (20, {'rot': {'chest': (0, -0.15, -0.12), 'head': (-0.08, -0.18, -0.12), 'tail.01': (0, -0.8, 0), 'leg.FR.upper': (0.25, 0, 0), 'leg.BL.upper': (0.15, 0, 0)}, 'loc': {'root': (0, 0.04, 0.02)}}),
        (30, {'rot': {'chest': (0, 0.14, 0.1), 'head': (-0.08, 0.16, 0.1), 'tail.01': (0, 0.75, 0), 'leg.FL.upper': (0.2, 0, 0), 'leg.BR.upper': (0.12, 0, 0)}, 'loc': {'root': (0, 0.02, 0.05)}}),
        (40, {'rot': {'chest': (0, 0, 0), 'head': (0, 0, 0), 'tail.01': (0, 0, 0), 'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.BL.upper': (0, 0, 0), 'leg.BR.upper': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Beg', [
        (1, {'rot': {'spine': (0, 0, 0), 'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'head': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (10, {'rot': {'spine': (-0.12, 0, 0), 'leg.FL.upper': (0.95, 0, 0), 'leg.FR.upper': (0.95, 0, 0), 'leg.FL.lower': (-0.7, 0, 0), 'leg.FR.lower': (-0.7, 0, 0), 'head': (-0.08, 0.04, 0.03), 'tail.01': (0, 0.3, 0)}, 'loc': {'root': (0, 0.06, -0.04)}}),
        (26, {'rot': {'spine': (-0.12, 0, 0), 'leg.FL.upper': (0.95, 0, 0), 'leg.FR.upper': (0.95, 0, 0), 'leg.FL.lower': (-0.7, 0, 0), 'leg.FR.lower': (-0.7, 0, 0), 'head': (-0.04, -0.03, -0.03), 'tail.01': (0, -0.35, 0)}, 'loc': {'root': (0, 0.06, -0.04)}}),
        (36, {'rot': {'spine': (0, 0, 0), 'leg.FL.upper': (0, 0, 0), 'leg.FR.upper': (0, 0, 0), 'leg.FL.lower': (0, 0, 0), 'leg.FR.lower': (0, 0, 0), 'head': (0, 0, 0), 'tail.01': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Spin', [
        (1, {'rot': {'root': (0, 0, 0), 'tail.01': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (7, {'rot': {'root': (0, 1.57, 0), 'tail.01': (0, 0.5, 0)}, 'loc': {'root': (0, 0.03, 0)}}),
        (13, {'rot': {'root': (0, 3.14, 0), 'tail.01': (0, 0.5, 0)}, 'loc': {'root': (0, 0.05, 0)}}),
        (20, {'rot': {'root': (0, 4.71, 0), 'tail.01': (0, 0.5, 0)}, 'loc': {'root': (0, 0.03, 0)}}),
        (28, {'rot': {'root': (0, 6.28, 0), 'tail.01': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    rig.animation_data.action = actions[0]
    return actions


def export_pet(species):
    clear_scene()
    rig = build_armature()
    mesh = add_pet_geometry(rig, species)
    build_actions(rig)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = rig
    name = 'pet_' + species
    blend_path = os.path.join(OUT_SOURCE, name + '.blend')
    glb_path = os.path.join(OUT_PETS, name + '.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_anim_slide_to_zero=True,
        export_anim_single_armature=True,
        export_skins=True,
        export_morph=True,
        export_optimize_animation_size=False,
    )
    print('EXPORTED', glb_path)


def main():
    for species in ['fox', 'rabbit', 'bear', 'cat']:
        export_pet(species)


if __name__ == '__main__':
    main()
