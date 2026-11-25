import bpy
import math
import os
from mathutils import Vector

ROOT = os.getcwd()
OUT_CHARACTERS = os.path.join(ROOT, 'public', 'models', 'world', 'characters')
OUT_SOURCE = os.path.join(ROOT, 'public', 'models', 'world', 'source')
os.makedirs(OUT_CHARACTERS, exist_ok=True)
os.makedirs(OUT_SOURCE, exist_ok=True)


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


def material(name, color, roughness=0.58, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = srgb(color)
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Metallic'].default_value = metallic
    mat.diffuse_color = srgb(color)
    return mat


def assign_material(obj, mat):
    obj.data.materials.append(mat)


def smooth(obj):
    for polygon in obj.data.polygons:
        polygon.use_smooth = True


def prepare_mesh(obj, mat, bone, name=None):
    if name:
        obj.name = name
    obj.data.name = (name or obj.name) + 'Mesh'
    if mat:
        assign_material(obj, mat)
    if bone:
        group = obj.vertex_groups.new(name=bone)
        group.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    smooth(obj)
    return obj


def apply_scale(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)


def sphere(name, location, scale, mat, bone, segments=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    apply_scale(obj)
    return prepare_mesh(obj, mat, bone, name)


def cube(name, location, scale, mat, bone, rotation=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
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
    obj.name = name
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = direction.to_track_quat('Z', 'Y')
    apply_scale(obj)
    return prepare_mesh(obj, mat, bone, name)


def torus(name, location, major_radius, minor_radius, mat, bone, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(location=location, rotation=rotation, major_radius=major_radius, minor_radius=minor_radius, major_segments=24, minor_segments=8)
    obj = bpy.context.object
    obj.name = name
    return prepare_mesh(obj, mat, bone, name)


def build_armature():
    arm_data = bpy.data.armatures.new('PlayerRig')
    arm_obj = bpy.data.objects.new('PlayerRig', arm_data)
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

    bone('root', (0, 0, 0.0), (0, 0, 0.12))
    bone('hips', (0, 0, 0.82), (0, 0, 1.0), 'root')
    bone('spine', (0, 0, 1.0), (0, 0, 1.22), 'hips', True)
    bone('chest', (0, 0, 1.22), (0, 0, 1.45), 'spine', True)
    bone('neck', (0, 0, 1.45), (0, 0, 1.57), 'chest', True)
    bone('head', (0, 0, 1.57), (0, 0, 1.88), 'neck', True)
    bone('jaw', (0, -0.12, 1.66), (0, -0.2, 1.58), 'head')
    bone('eye.L', (-0.09, -0.2, 1.74), (-0.09, -0.26, 1.74), 'head')
    bone('eye.R', (0.09, -0.2, 1.74), (0.09, -0.26, 1.74), 'head')

    for side, suffix in [(-1, 'L'), (1, 'R')]:
        bone(f'upper_arm.{suffix}', (side * 0.28, 0, 1.4), (side * 0.36, 0, 1.16), 'chest')
        bone(f'forearm.{suffix}', (side * 0.36, 0, 1.16), (side * 0.405, 0, 0.9), f'upper_arm.{suffix}', True)
        bone(f'hand.{suffix}', (side * 0.405, 0, 0.9), (side * 0.42, -0.02, 0.78), f'forearm.{suffix}', True)
        bone(f'thigh.{suffix}', (side * 0.14, 0, 0.87), (side * 0.15, 0, 0.53), 'hips')
        bone(f'shin.{suffix}', (side * 0.15, 0, 0.53), (side * 0.15, 0, 0.18), f'thigh.{suffix}', True)
        bone(f'foot.{suffix}', (side * 0.15, 0, 0.18), (side * 0.15, -0.2, 0.08), f'shin.{suffix}', True)

    bpy.ops.object.mode_set(mode='OBJECT')
    arm_obj.show_in_front = True
    arm_data.display_type = 'OCTAHEDRAL'
    return arm_obj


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


def smooth_union(obj, voxel_size=0.018, smooth_iterations=3, target_triangles=6000):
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
    smooth(obj)
    return obj


def point_segment_distance(point, start, end):
    line = end - start
    length_sq = line.length_squared
    if length_sq < 1e-8:
        return (point - start).length
    t = max(0.0, min(1.0, (point - start).dot(line) / length_sq))
    return (point - (start + line * t)).length


def assign_soft_weights(obj, rig, allowed_bones):
    bone_segments = []
    for name in allowed_bones:
        bone = rig.data.bones.get(name)
        if bone:
            bone_segments.append((name, bone.head_local.copy(), bone.tail_local.copy()))
    for name, _, _ in bone_segments:
        if obj.vertex_groups.get(name) is None:
            obj.vertex_groups.new(name=name)
    for vertex in obj.data.vertices:
        point = vertex.co
        ranked = sorted(
            ((point_segment_distance(point, start, end), name) for name, start, end in bone_segments),
            key=lambda item: item[0],
        )
        selected = ranked[:2]
        raw = [(name, 1.0 / ((distance + 0.025) ** 3)) for distance, name in selected]
        total = sum(weight for _, weight in raw) or 1.0
        for name, weight in raw:
            obj.vertex_groups[name].add([vertex.index], weight / total, 'REPLACE')


def weighted_group(name, parts, rig, allowed_bones, voxel=False):
    obj = join_objects(parts, name)
    if voxel:
        smooth_union(obj)
    assign_soft_weights(obj, rig, allowed_bones)
    return obj


def add_player_geometry(rig, variant):
    skin_colors = ['#f1c6a6', '#d7a17e', '#b87b58']
    hair_colors = ['#312728', '#7c4a30', '#243c4b']
    shirt_colors = ['#72558d', '#2f7768', '#b2604d']
    pants_colors = ['#273e43', '#4b5143', '#55463e']
    accent_colors = ['#efc66f', '#e29988', '#9fc4d1']
    skin = material('PlayerSkin', skin_colors[variant])
    hair = material('PlayerHair', hair_colors[variant])
    shirt = material('PlayerShirt', shirt_colors[variant])
    pants = material('PlayerPants', pants_colors[variant])
    accent = material('PlayerAccent', accent_colors[variant])
    shoes = material('PlayerShoes', '#2e3434')
    dark = material('PlayerEyeDark', '#282422', 0.32)
    white = material('PlayerEyeWhite', '#fff9ef', 0.38)
    blush = material('PlayerBlush', '#de9a91', 0.65)

    head_scale = [(0.24, 0.23, 0.28), (0.27, 0.24, 0.27), (0.25, 0.22, 0.29)][variant]
    shoulder = 0.265 + variant * 0.012
    meshes = []

    # Shirt: a continuous fused torso + sleeves silhouette.
    shirt_parts = [
        sphere('Torso', (0, 0, 1.14), (0.29, 0.195, 0.38), shirt, None),
        sphere('Chest', (0, -0.006, 1.36), (0.31, 0.195, 0.24), shirt, None),
        sphere('Waist', (0, 0, 0.99), (0.255, 0.18, 0.17), shirt, None),
        torus('Collar', (0, 0, 1.48), 0.16, 0.035, accent, 'chest', rotation=(math.pi / 2, 0, 0)),
    ]
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        shirt_parts.append(sphere(f'Shoulder.{suffix}', (side * shoulder, 0, 1.39), (0.12, 0.12, 0.13), shirt, None))
        shirt_parts.append(cylinder_between(f'Sleeve.{suffix}', (side * shoulder, 0, 1.39), (side * 0.36, 0, 1.16), 0.09, shirt, None, radius2=0.075))
    shirt_obj = join_objects(shirt_parts, 'ShirtShell')
    # The collar keeps its accent material, so only fuse the same-material shell.
    shirt_parts_only = [obj for obj in [shirt_obj] if obj.name != 'Collar']
    shirt_obj = smooth_union(shirt_obj, voxel_size=0.016, smooth_iterations=4, target_triangles=6500)
    assign_soft_weights(shirt_obj, rig, ['spine', 'chest', 'upper_arm.L', 'upper_arm.R'])
    meshes.append(shirt_obj)

    # Pants: one continuous lower-body shell from hips to ankles.
    pants_parts = [sphere('Hips', (0, 0, 0.89), (0.25, 0.18, 0.2), pants, None)]
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        hip_pos = (side * 0.14, 0, 0.85)
        knee_pos = (side * 0.15, 0, 0.5)
        ankle_pos = (side * 0.15, 0, 0.2)
        pants_parts.append(cylinder_between(f'Thigh.{suffix}', hip_pos, knee_pos, 0.12, pants, None, radius2=0.095))
        pants_parts.append(sphere(f'Knee.{suffix}', knee_pos, (0.095, 0.1, 0.095), pants, None))
        pants_parts.append(cylinder_between(f'Shin.{suffix}', knee_pos, ankle_pos, 0.085, pants, None, radius2=0.07))
    pants_obj = join_objects(pants_parts, 'PantsShell')
    pants_obj = smooth_union(pants_obj, voxel_size=0.016, smooth_iterations=4, target_triangles=5000)
    assign_soft_weights(pants_obj, rig, ['hips', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R'])
    meshes.append(pants_obj)

    # Head + neck skin as a fused organic shell.
    head_parts = [
        cylinder_between('Neck', (0, 0, 1.42), (0, 0, 1.58), 0.105, skin, None),
        sphere('Head', (0, 0, 1.73), head_scale, skin, None, 24, 18),
        sphere('Ear.L', (-0.24, 0, 1.72), (0.045, 0.025, 0.07), skin, None),
        sphere('Ear.R', (0.24, 0, 1.72), (0.045, 0.025, 0.07), skin, None),
        sphere('Nose', (0, -0.226, 1.69), (0.026, 0.035, 0.03), skin, None),
    ]
    head_obj = join_objects(head_parts, 'HeadSkin')
    head_obj = smooth_union(head_obj, voxel_size=0.012, smooth_iterations=3, target_triangles=5000)
    assign_soft_weights(head_obj, rig, ['neck', 'head'])
    meshes.append(head_obj)

    # Forearms and hands are fused per side, then smoothly weighted.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        upper_end = (side * 0.36, 0, 1.16)
        lower_end = (side * 0.405, 0, 0.91)
        hand_pos = (side * 0.42, -0.01, 0.81)
        arm_parts = [
            sphere(f'Elbow.{suffix}', upper_end, (0.075, 0.08, 0.08), skin, None),
            cylinder_between(f'Forearm.{suffix}', upper_end, lower_end, 0.07, skin, None, radius2=0.06),
            sphere(f'Palm.{suffix}', hand_pos, (0.075, 0.058, 0.095), skin, None),
            sphere(f'Thumb.{suffix}', (side * 0.45, -0.055, 0.83), (0.028, 0.035, 0.045), skin, None),
        ]
        arm_obj = join_objects(arm_parts, f'ArmSkin.{suffix}')
        arm_obj = smooth_union(arm_obj, voxel_size=0.01, smooth_iterations=2, target_triangles=1800)
        assign_soft_weights(arm_obj, rig, [f'forearm.{suffix}', f'hand.{suffix}'])
        meshes.append(arm_obj)

    # Feet and soles.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        foot_parts = [
            cube(f'Foot.{suffix}', (side * 0.15, -0.08, 0.09), (0.12, 0.22, 0.09), shoes, None, bevel=0.05),
            cube(f'Sole.{suffix}', (side * 0.15, -0.09, 0.03), (0.115, 0.225, 0.025), shoes, None, bevel=0.025),
        ]
        foot_obj = join_objects(foot_parts, f'Shoe.{suffix}')
        foot_obj.data.calc_loop_triangles()
        if len(foot_obj.data.loop_triangles) > 700:
            decimate = foot_obj.modifiers.new('ShoeBudget', 'DECIMATE')
            decimate.ratio = 700 / len(foot_obj.data.loop_triangles)
            bpy.context.view_layer.objects.active = foot_obj
            bpy.ops.object.modifier_apply(modifier=decimate.name)
        assign_soft_weights(foot_obj, rig, [f'foot.{suffix}'])
        meshes.append(foot_obj)

    # Hair pieces are fused per style to avoid helmet-like disconnected plates.
    hair_parts = [sphere('HairCap', (0, 0.015, 1.84), (0.275, 0.235, 0.19), hair, None)]
    if variant == 0:
        hair_parts += [
            sphere('HairBang.L', (-0.12, -0.18, 1.84), (0.11, 0.08, 0.2), hair, None),
            sphere('HairBang.R', (0.1, -0.17, 1.85), (0.12, 0.075, 0.18), hair, None),
            sphere('HairBack', (0, 0.16, 1.67), (0.22, 0.13, 0.34), hair, None),
        ]
    elif variant == 1:
        hair_parts += [
            sphere('HairBang', (0, -0.17, 1.88), (0.22, 0.07, 0.13), hair, None),
            sphere('HairBun', (0, 0.19, 1.96), (0.13, 0.13, 0.13), hair, None),
            sphere('HairSide.L', (-0.2, 0.03, 1.68), (0.07, 0.12, 0.23), hair, None),
            sphere('HairSide.R', (0.2, 0.03, 1.68), (0.07, 0.12, 0.23), hair, None),
        ]
    else:
        hair_parts += [
            sphere('HairSweep', (0.04, -0.17, 1.86), (0.24, 0.08, 0.15), hair, None),
            cube('HairTail', (0, 0.22, 1.58), (0.09, 0.11, 0.35), hair, None, rotation=(0.15, 0, 0), bevel=0.05),
        ]
    hair_obj = join_objects(hair_parts, 'HairShell')
    hair_obj = smooth_union(hair_obj, voxel_size=0.012, smooth_iterations=3, target_triangles=3000)
    assign_soft_weights(hair_obj, rig, ['head'])
    meshes.append(hair_obj)

    # Eyes, mouth and facial marks keep dedicated control bones.
    face_parts = [
        sphere('EyeWhite.L', (-0.09, -0.218, 1.74), (0.055, 0.022, 0.06), white, 'eye.L'),
        sphere('Pupil.L', (-0.09, -0.238, 1.74), (0.026, 0.012, 0.032), dark, 'eye.L'),
        sphere('EyeWhite.R', (0.09, -0.218, 1.74), (0.055, 0.022, 0.06), white, 'eye.R'),
        sphere('Pupil.R', (0.09, -0.238, 1.74), (0.026, 0.012, 0.032), dark, 'eye.R'),
        sphere('Mouth', (0, -0.223, 1.62), (0.055, 0.018, 0.018), dark, 'jaw'),
        cube('Brow.L', (-0.095, -0.219, 1.82), (0.055, 0.012, 0.008), dark, 'head', rotation=(0, 0, -0.08), bevel=0.005),
        cube('Brow.R', (0.095, -0.219, 1.82), (0.055, 0.012, 0.008), dark, 'head', rotation=(0, 0, 0.08), bevel=0.005),
        sphere('Cheek.L', (-0.17, -0.205, 1.63), (0.045, 0.012, 0.025), blush, 'head'),
        sphere('Cheek.R', (0.17, -0.205, 1.63), (0.045, 0.012, 0.025), blush, 'head'),
    ]
    meshes.extend(face_parts)

    # Accent details.
    meshes.append(torus('Scarf', (0, 0, 1.49), 0.18, 0.035, accent, 'chest', rotation=(math.pi / 2, 0, 0)))
    meshes.append(cube('ScarfTail', (0.08, -0.2, 1.38), (0.08, 0.025, 0.18), accent, 'chest', rotation=(0.1, 0, 0.2), bevel=0.025))
    meshes.append(cube('Belt', (0, 0, 0.98), (0.25, 0.19, 0.045), accent, 'hips', bevel=0.02))
    if variant == 2:
        meshes.append(cube('Satchel', (0.27, 0.08, 1.08), (0.15, 0.09, 0.17), accent, 'spine', rotation=(0, 0, -0.12), bevel=0.04))
        meshes.append(cylinder_between('SatchelStrap', (-0.2, -0.13, 1.41), (0.27, 0.03, 1.18), 0.018, accent, 'chest'))

    body = join_objects(meshes, 'PlayerSkinnedMesh')
    body.data.name = 'PlayerSkinnedMesh'
    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    mod.use_vertex_groups = True
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    body.data.validate()
    body.data.update()
    return body


def reset_pose(rig):
    for pose_bone in rig.pose.bones:
        pose_bone.rotation_mode = 'XYZ'
        pose_bone.location = (0, 0, 0)
        pose_bone.rotation_euler = (0, 0, 0)
        pose_bone.scale = (1, 1, 1)


def keyframe_pose(rig, frame, rotations=None, locations=None, scales=None):
    rotations = rotations or {}
    locations = locations or {}
    scales = scales or {}
    for name, rotation in rotations.items():
        pb = rig.pose.bones.get(name)
        if not pb:
            continue
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = rotation
        pb.keyframe_insert('rotation_euler', frame=frame)
    for name, location in locations.items():
        pb = rig.pose.bones.get(name)
        if not pb:
            continue
        pb.location = location
        pb.keyframe_insert('location', frame=frame)
    for name, scale in scales.items():
        pb = rig.pose.bones.get(name)
        if not pb:
            continue
        pb.scale = scale
        pb.keyframe_insert('scale', frame=frame)


def new_action(rig, name, frames, interpolation='BEZIER'):
    reset_pose(rig)
    if rig.animation_data is None:
        rig.animation_data_create()
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for frame, pose in frames:
        keyframe_pose(rig, frame, pose.get('rot'), pose.get('loc'), pose.get('scale'))
    # Blender 5 uses layered actions and no longer exposes Action.fcurves
    # directly. The exporter bakes the generated keyframes as named clips.
    if hasattr(action, 'use_frame_range'):
        action.use_frame_range = True
        action.frame_start = frames[0][0]
        action.frame_end = frames[-1][0]
    return action


def build_actions(rig):
    actions = []
    actions.append(new_action(rig, 'Idle', [
        (1, {'rot': {'chest': (0, 0, 0), 'head': (0, 0, 0)}, 'scale': {'chest': (1, 1, 1)}}),
        (30, {'rot': {'chest': (0, 0, 0.018), 'head': (0.018, 0.04, 0), 'upper_arm.L': (0.03, 0, 0), 'upper_arm.R': (-0.03, 0, 0)}, 'scale': {'chest': (1, 1.018, 1)}}),
        (60, {'rot': {'chest': (0, 0, 0), 'head': (0, 0, 0)}, 'scale': {'chest': (1, 1, 1)}}),
    ]))
    actions.append(new_action(rig, 'Walk', [
        (1, {'rot': {'thigh.L': (0.5, 0, 0), 'thigh.R': (-0.5, 0, 0), 'shin.L': (-0.1, 0, 0), 'shin.R': (0.5, 0, 0), 'upper_arm.L': (-0.4, 0, 0), 'upper_arm.R': (0.4, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (8, {'rot': {'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'shin.L': (0.1, 0, 0), 'shin.R': (0.1, 0, 0), 'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0)}, 'loc': {'root': (0, 0, 0.035)}}),
        (15, {'rot': {'thigh.L': (-0.5, 0, 0), 'thigh.R': (0.5, 0, 0), 'shin.L': (0.5, 0, 0), 'shin.R': (-0.1, 0, 0), 'upper_arm.L': (0.4, 0, 0), 'upper_arm.R': (-0.4, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (22, {'rot': {'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'shin.L': (0.1, 0, 0), 'shin.R': (0.1, 0, 0)}, 'loc': {'root': (0, 0, 0.035)}}),
        (30, {'rot': {'thigh.L': (0.5, 0, 0), 'thigh.R': (-0.5, 0, 0), 'shin.L': (-0.1, 0, 0), 'shin.R': (0.5, 0, 0), 'upper_arm.L': (-0.4, 0, 0), 'upper_arm.R': (0.4, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Run', [
        (1, {'rot': {'thigh.L': (0.8, 0, 0), 'thigh.R': (-0.8, 0, 0), 'shin.L': (-0.2, 0, 0), 'shin.R': (0.8, 0, 0), 'upper_arm.L': (-0.75, 0, 0), 'upper_arm.R': (0.75, 0, 0), 'chest': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (6, {'rot': {'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'shin.L': (0.15, 0, 0), 'shin.R': (0.15, 0, 0), 'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0), 'chest': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0.06)}}),
        (11, {'rot': {'thigh.L': (-0.8, 0, 0), 'thigh.R': (0.8, 0, 0), 'shin.L': (0.8, 0, 0), 'shin.R': (-0.2, 0, 0), 'upper_arm.L': (0.75, 0, 0), 'upper_arm.R': (-0.75, 0, 0), 'chest': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (16, {'rot': {'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'shin.L': (0.15, 0, 0), 'shin.R': (0.15, 0, 0), 'chest': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0.06)}}),
        (21, {'rot': {'thigh.L': (0.8, 0, 0), 'thigh.R': (-0.8, 0, 0), 'shin.L': (-0.2, 0, 0), 'shin.R': (0.8, 0, 0), 'upper_arm.L': (-0.75, 0, 0), 'upper_arm.R': (0.75, 0, 0), 'chest': (0.08, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Wave', [
        (1, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'head': (0, 0, 0)}}),
        (12, {'rot': {'upper_arm.R': (0, 0, -2.2), 'forearm.R': (0, 0, -0.45), 'head': (0, -0.08, 0.04)}}),
        (20, {'rot': {'upper_arm.R': (0, 0, -1.88), 'forearm.R': (0, 0, -0.75), 'head': (0, -0.08, -0.04)}}),
        (30, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'head': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Pet', [
        (1, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0)}}),
        (12, {'rot': {'upper_arm.R': (-0.8, 0, -0.72), 'forearm.R': (-0.6, 0, 0), 'chest': (0.08, 0, 0), 'head': (0.08, 0, 0)}}),
        (24, {'rot': {'upper_arm.R': (-0.55, 0, -0.72), 'forearm.R': (-0.45, 0, 0), 'chest': (0.04, 0, 0), 'head': (0.04, 0, 0)}}),
        (30, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Play', [
        (1, {'rot': {}, 'loc': {'root': (0, 0, 0)}}),
        (8, {'rot': {'upper_arm.L': (-0.65, 0, 0), 'upper_arm.R': (-0.65, 0, 0), 'head': (-0.12, 0, 0)}, 'loc': {'root': (0, 0, 0.12)}}),
        (16, {'rot': {'upper_arm.L': (0.2, 0, 0), 'upper_arm.R': (0.2, 0, 0), 'head': (0.06, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (24, {'rot': {'upper_arm.L': (-0.65, 0, 0), 'upper_arm.R': (-0.65, 0, 0), 'head': (-0.12, 0, 0)}, 'loc': {'root': (0, 0, 0.12)}}),
        (32, {'rot': {}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Sit', [
        (1, {'rot': {'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'shin.L': (0, 0, 0), 'shin.R': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (10, {'rot': {'thigh.L': (-1.18, 0, 0), 'thigh.R': (-1.18, 0, 0), 'shin.L': (1.22, 0, 0), 'shin.R': (1.22, 0, 0), 'upper_arm.L': (-0.12, 0, 0), 'upper_arm.R': (-0.12, 0, 0)}, 'loc': {'root': (0, 0.16, -0.34)}}),
        (30, {'rot': {'thigh.L': (-1.18, 0, 0), 'thigh.R': (-1.18, 0, 0), 'shin.L': (1.22, 0, 0), 'shin.R': (1.22, 0, 0), 'upper_arm.L': (-0.12, 0, 0), 'upper_arm.R': (-0.12, 0, 0)}, 'loc': {'root': (0, 0.16, -0.34)}}),
    ]))
    actions.append(new_action(rig, 'Sleep', [
        (1, {'rot': {'head': (0, 0, 0)}, 'scale': {'eye.L': (1, 1, 1), 'eye.R': (1, 1, 1)}}),
        (15, {'rot': {'head': (0.18, 0, 0.12)}, 'scale': {'eye.L': (1, 0.1, 1), 'eye.R': (1, 0.1, 1)}}),
        (60, {'rot': {'head': (0.18, 0, 0.12)}, 'scale': {'eye.L': (1, 0.1, 1), 'eye.R': (1, 0.1, 1)}}),
    ]))
    actions.append(new_action(rig, 'Speak', [
        (1, {'rot': {'head': (0, 0, 0), 'jaw': (0, 0, 0)}}),
        (8, {'rot': {'head': (0.035, 0.02, 0), 'jaw': (0.18, 0, 0)}}),
        (14, {'rot': {'head': (0, -0.02, 0), 'jaw': (0, 0, 0)}}),
        (22, {'rot': {'head': (0.035, 0.02, 0), 'jaw': (0.18, 0, 0)}}),
        (30, {'rot': {'head': (0, 0, 0), 'jaw': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'PhotoPose', [
        (1, {'rot': {'upper_arm.R': (0, 0, 0), 'head': (0, 0, 0)}}),
        (12, {'rot': {'upper_arm.R': (0, 0, -1.9), 'forearm.R': (0, 0, -0.5), 'head': (-0.08, -0.06, 0.06)}}),
        (30, {'rot': {'upper_arm.R': (0, 0, -1.9), 'forearm.R': (0, 0, -0.5), 'head': (-0.08, -0.06, 0.06)}}),
    ]))
    actions.append(new_action(rig, 'Dance', [
        (1, {'rot': {'chest': (0, 0, 0), 'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0), 'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (12, {'rot': {'chest': (0, 0.18, 0.12), 'upper_arm.L': (0.25, 0, 1.4), 'upper_arm.R': (-0.3, 0, -1.25), 'forearm.L': (-0.35, 0, 0), 'forearm.R': (-0.5, 0, 0), 'thigh.L': (0.18, 0, 0), 'thigh.R': (-0.12, 0, 0), 'head': (-0.06, 0.1, 0.04)}, 'loc': {'root': (0.05, 0, 0.08)}}),
        (24, {'rot': {'chest': (0, -0.18, -0.12), 'upper_arm.L': (-0.3, 0, 1.25), 'upper_arm.R': (0.25, 0, -1.4), 'forearm.L': (-0.5, 0, 0), 'forearm.R': (-0.35, 0, 0), 'thigh.L': (-0.12, 0, 0), 'thigh.R': (0.18, 0, 0), 'head': (-0.06, -0.1, -0.04)}, 'loc': {'root': (-0.05, 0, 0.08)}}),
        (36, {'rot': {'chest': (0, 0.15, 0.08), 'upper_arm.L': (0.28, 0, 1.3), 'upper_arm.R': (-0.26, 0, -1.35), 'forearm.L': (-0.4, 0, 0), 'forearm.R': (-0.4, 0, 0), 'thigh.L': (0.12, 0, 0), 'thigh.R': (-0.1, 0, 0), 'head': (-0.04, 0.08, 0.03)}, 'loc': {'root': (0.04, 0, 0.06)}}),
        (48, {'rot': {'chest': (0, 0, 0), 'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0), 'forearm.L': (0, 0, 0), 'forearm.R': (0, 0, 0), 'thigh.L': (0, 0, 0), 'thigh.R': (0, 0, 0), 'head': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Cheer', [
        (1, {'rot': {'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0), 'head': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (8, {'rot': {'upper_arm.L': (0, 0, 2.25), 'upper_arm.R': (0, 0, -2.25), 'forearm.L': (-0.25, 0, 0), 'forearm.R': (-0.25, 0, 0), 'head': (-0.15, 0, 0)}, 'loc': {'root': (0, 0, 0.12)}}),
        (15, {'rot': {'upper_arm.L': (0, 0, 1.95), 'upper_arm.R': (0, 0, -1.95), 'forearm.L': (-0.1, 0, 0), 'forearm.R': (-0.1, 0, 0), 'head': (0.04, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
        (23, {'rot': {'upper_arm.L': (0, 0, 2.25), 'upper_arm.R': (0, 0, -2.25), 'forearm.L': (-0.25, 0, 0), 'forearm.R': (-0.25, 0, 0), 'head': (-0.15, 0, 0)}, 'loc': {'root': (0, 0, 0.1)}}),
        (32, {'rot': {'upper_arm.L': (0, 0, 0), 'upper_arm.R': (0, 0, 0), 'forearm.L': (0, 0, 0), 'forearm.R': (0, 0, 0), 'head': (0, 0, 0)}, 'loc': {'root': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Point', [
        (1, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'head': (0, 0, 0)}}),
        (10, {'rot': {'upper_arm.R': (-0.95, 0, -0.15), 'forearm.R': (-0.12, 0, 0), 'chest': (0.04, -0.12, 0), 'head': (-0.03, -0.18, 0)}}),
        (24, {'rot': {'upper_arm.R': (-1.05, 0, -0.18), 'forearm.R': (-0.08, 0, 0), 'chest': (0.04, -0.12, 0), 'head': (-0.03, -0.18, 0)}}),
        (32, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0)}}),
    ]))
    actions.append(new_action(rig, 'Throw', [
        (1, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'chest': (0, 0, 0)}}),
        (8, {'rot': {'upper_arm.R': (0.75, 0, 0.12), 'forearm.R': (0.65, 0, 0), 'chest': (0, 0.12, 0), 'head': (0.05, 0.06, 0)}}),
        (15, {'rot': {'upper_arm.R': (-1.4, 0, -0.18), 'forearm.R': (-0.2, 0, 0), 'chest': (0.08, -0.22, 0), 'head': (-0.08, -0.08, 0)}}),
        (24, {'rot': {'upper_arm.R': (-0.9, 0, -0.1), 'forearm.R': (-0.35, 0, 0), 'chest': (0.04, -0.08, 0), 'head': (-0.03, -0.03, 0)}}),
        (32, {'rot': {'upper_arm.R': (0, 0, 0), 'forearm.R': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0)}}),
    ]))
    rig.animation_data.action = actions[0]
    return actions


def export_player(variant):
    clear_scene()
    rig = build_armature()
    body = add_player_geometry(rig, variant)
    build_actions(rig)

    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = rig

    names = ['player_a', 'player_b', 'player_c']
    name = names[variant]
    blend_path = os.path.join(OUT_SOURCE, name + '.blend')
    glb_path = os.path.join(OUT_CHARACTERS, name + '.glb')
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
    for variant in range(3):
        export_player(variant)


if __name__ == '__main__':
    main()
