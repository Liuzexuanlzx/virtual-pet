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
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    smooth(obj)
    return obj


def apply_scale(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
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
        bone(f'upper_arm.{suffix}', (side * 0.31, 0, 1.4), (side * 0.49, 0, 1.18), 'chest')
        bone(f'forearm.{suffix}', (side * 0.49, 0, 1.18), (side * 0.59, 0, 0.93), f'upper_arm.{suffix}', True)
        bone(f'hand.{suffix}', (side * 0.59, 0, 0.93), (side * 0.62, -0.02, 0.79), f'forearm.{suffix}', True)
        bone(f'thigh.{suffix}', (side * 0.14, 0, 0.87), (side * 0.15, 0, 0.53), 'hips')
        bone(f'shin.{suffix}', (side * 0.15, 0, 0.53), (side * 0.15, 0, 0.18), f'thigh.{suffix}', True)
        bone(f'foot.{suffix}', (side * 0.15, 0, 0.18), (side * 0.15, -0.2, 0.08), f'shin.{suffix}', True)

    bpy.ops.object.mode_set(mode='OBJECT')
    arm_obj.show_in_front = True
    arm_data.display_type = 'OCTAHEDRAL'
    return arm_obj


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

    parts = []
    head_scale = [(0.24, 0.23, 0.28), (0.27, 0.24, 0.27), (0.25, 0.22, 0.29)][variant]
    shoulder = 0.29 + variant * 0.015

    # Hips, torso and chest keep the silhouette soft and toy-like.
    parts.append(sphere('Hips', (0, 0, 0.91), (0.25, 0.18, 0.2), pants, 'hips'))
    parts.append(sphere('Torso', (0, 0, 1.19), (0.29, 0.19, 0.39), shirt, 'spine'))
    parts.append(sphere('Chest', (0, -0.005, 1.35), (0.3, 0.19, 0.24), shirt, 'chest'))
    parts.append(cylinder_between('Neck', (0, 0, 1.44), (0, 0, 1.57), 0.105, skin, 'neck'))
    parts.append(sphere('Head', (0, 0, 1.73), head_scale, skin, 'head', 24, 18))
    parts.append(sphere('Ear.L', (-0.24, 0, 1.72), (0.045, 0.025, 0.07), skin, 'head'))
    parts.append(sphere('Ear.R', (0.24, 0, 1.72), (0.045, 0.025, 0.07), skin, 'head'))
    parts.append(sphere('Nose', (0, -0.226, 1.69), (0.026, 0.035, 0.03), skin, 'head'))
    parts.append(sphere('Mouth', (0, -0.223, 1.62), (0.055, 0.018, 0.018), dark, 'jaw'))
    parts.append(cube('Brow.L', (-0.095, -0.219, 1.82), (0.055, 0.012, 0.008), dark, 'head', rotation=(0, 0, -0.08), bevel=0.005))
    parts.append(cube('Brow.R', (0.095, -0.219, 1.82), (0.055, 0.012, 0.008), dark, 'head', rotation=(0, 0, 0.08), bevel=0.005))

    # Eyes are skinned to dedicated bones so runtime can blink them independently.
    parts.append(sphere('EyeWhite.L', (-0.09, -0.218, 1.74), (0.055, 0.022, 0.06), white, 'eye.L'))
    parts.append(sphere('Pupil.L', (-0.09, -0.238, 1.74), (0.026, 0.012, 0.032), dark, 'eye.L'))
    parts.append(sphere('EyeWhite.R', (0.09, -0.218, 1.74), (0.055, 0.022, 0.06), white, 'eye.R'))
    parts.append(sphere('Pupil.R', (0.09, -0.238, 1.74), (0.026, 0.012, 0.032), dark, 'eye.R'))
    parts.append(sphere('Cheek.L', (-0.17, -0.205, 1.63), (0.045, 0.012, 0.025), blush, 'head'))
    parts.append(sphere('Cheek.R', (0.17, -0.205, 1.63), (0.045, 0.012, 0.025), blush, 'head'))

    # Hair silhouette varies by body variant.
    parts.append(sphere('HairCap', (0, 0.015, 1.84), (0.275, 0.235, 0.19), hair, 'head'))
    if variant == 0:
        parts.append(sphere('HairBang.L', (-0.12, -0.18, 1.84), (0.11, 0.08, 0.2), hair, 'head'))
        parts.append(sphere('HairBang.R', (0.1, -0.17, 1.85), (0.12, 0.075, 0.18), hair, 'head'))
        parts.append(sphere('HairBack', (0, 0.16, 1.67), (0.22, 0.13, 0.34), hair, 'head'))
    elif variant == 1:
        parts.append(sphere('HairBang', (0, -0.17, 1.88), (0.22, 0.07, 0.13), hair, 'head'))
        parts.append(sphere('HairBun', (0, 0.19, 1.96), (0.13, 0.13, 0.13), hair, 'head'))
        parts.append(sphere('HairSide.L', (-0.2, 0.03, 1.68), (0.07, 0.12, 0.23), hair, 'head'))
        parts.append(sphere('HairSide.R', (0.2, 0.03, 1.68), (0.07, 0.12, 0.23), hair, 'head'))
    else:
        parts.append(sphere('HairSweep', (0.04, -0.17, 1.86), (0.24, 0.08, 0.15), hair, 'head'))
        parts.append(cube('HairTail', (0, 0.22, 1.58), (0.09, 0.11, 0.35), hair, 'head', rotation=(0.15, 0, 0), bevel=0.05))

    # Scarf/accent creates a distinct identity even at gameplay distance.
    parts.append(torus('Scarf', (0, 0, 1.49), 0.18, 0.035, accent, 'chest', rotation=(math.pi / 2, 0, 0)))
    parts.append(cube('ScarfTail', (0.08, -0.2, 1.38), (0.08, 0.025, 0.18), accent, 'chest', rotation=(0.1, 0, 0.2), bevel=0.025))

    # Arms and legs are separate rigid skin segments with overlapping joints.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        upper_start = (side * shoulder, 0, 1.39)
        upper_end = (side * 0.48, 0, 1.19)
        lower_end = (side * 0.59, 0, 0.94)
        hand_pos = (side * 0.62, -0.01, 0.82)
        parts.append(sphere(f'Shoulder.{suffix}', upper_start, (0.11, 0.12, 0.13), shirt, f'upper_arm.{suffix}'))
        parts.append(cylinder_between(f'UpperArm.{suffix}', upper_start, upper_end, 0.085, shirt, f'upper_arm.{suffix}', radius2=0.075))
        parts.append(sphere(f'Elbow.{suffix}', upper_end, (0.075, 0.08, 0.08), skin, f'forearm.{suffix}'))
        parts.append(cylinder_between(f'Forearm.{suffix}', upper_end, lower_end, 0.07, skin, f'forearm.{suffix}', radius2=0.06))
        parts.append(sphere(f'Hand.{suffix}', hand_pos, (0.075, 0.055, 0.095), skin, f'hand.{suffix}'))

        hip_pos = (side * 0.14, 0, 0.86)
        knee_pos = (side * 0.15, 0, 0.5)
        ankle_pos = (side * 0.15, 0, 0.2)
        parts.append(cylinder_between(f'Thigh.{suffix}', hip_pos, knee_pos, 0.115, pants, f'thigh.{suffix}', radius2=0.095))
        parts.append(sphere(f'Knee.{suffix}', knee_pos, (0.095, 0.1, 0.095), pants, f'shin.{suffix}'))
        parts.append(cylinder_between(f'Shin.{suffix}', knee_pos, ankle_pos, 0.085, pants, f'shin.{suffix}', radius2=0.075))
        parts.append(cube(f'Foot.{suffix}', (side * 0.15, -0.08, 0.09), (0.12, 0.22, 0.09), shoes, f'foot.{suffix}', bevel=0.045))

    # Small satchel for the third body variant.
    if variant == 2:
        parts.append(cube('Satchel', (0.27, 0.08, 1.08), (0.15, 0.09, 0.17), accent, 'spine', rotation=(0, 0, -0.12), bevel=0.04))
        parts.append(cylinder_between('SatchelStrap', (-0.2, -0.13, 1.41), (0.27, 0.03, 1.18), 0.018, accent, 'chest'))

    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = 'PlayerSkinnedMesh'
    body.data.name = 'PlayerSkinnedMesh'

    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    mod.use_vertex_groups = True
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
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
