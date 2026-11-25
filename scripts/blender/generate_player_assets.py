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
    bone('neck', (0, 0, 1.4), (0, 0, 1.55), 'chest', True)
    bone('head', (0, 0, 1.55), (0, 0, 1.88), 'neck', True)
    bone('jaw', (0, -0.1, 1.65), (0, -0.17, 1.58), 'head')
    bone('eye.L', (-0.07, -0.16, 1.73), (-0.07, -0.22, 1.73), 'head')
    bone('eye.R', (0.07, -0.16, 1.73), (0.07, -0.22, 1.73), 'head')

    for side, suffix in [(-1, 'L'), (1, 'R')]:
        bone(f'clavicle.{suffix}', (side * 0.07, 0, 1.4), (side * 0.245, 0, 1.38), 'chest')
        bone(f'upper_arm.{suffix}', (side * 0.245, 0, 1.38), (side * 0.34, 0, 1.15), f'clavicle.{suffix}', True)
        bone(f'forearm.{suffix}', (side * 0.34, 0, 1.15), (side * 0.39, 0, 0.91), f'upper_arm.{suffix}', True)
        bone(f'hand.{suffix}', (side * 0.39, 0, 0.91), (side * 0.4, -0.02, 0.78), f'forearm.{suffix}', True)
        for finger in range(4):
            finger_x = side * 0.41 + (finger - 1.5) * 0.021
            finger_mid_z = 0.758
            finger_tip_z = 0.72 + (finger % 2) * 0.004
            bone(
                f'finger{finger}.{suffix}.01',
                (finger_x, -0.017, 0.795),
                (finger_x, -0.021, finger_mid_z),
                f'hand.{suffix}',
            )
            bone(
                f'finger{finger}.{suffix}.02',
                (finger_x, -0.021, finger_mid_z),
                (finger_x, -0.025, finger_tip_z),
                f'finger{finger}.{suffix}.01',
                True,
            )
        bone(
            f'thumb.{suffix}.01',
            (side * 0.365, -0.018, 0.83),
            (side * 0.352, -0.045, 0.8025),
            f'hand.{suffix}',
        )
        bone(
            f'thumb.{suffix}.02',
            (side * 0.352, -0.045, 0.8025),
            (side * 0.34, -0.072, 0.775),
            f'thumb.{suffix}.01',
            True,
        )
        bone(f'thigh.{suffix}', (side * 0.12, 0, 0.86), (side * 0.13, 0, 0.52), 'hips')
        bone(f'shin.{suffix}', (side * 0.13, 0, 0.52), (side * 0.13, 0, 0.2), f'thigh.{suffix}', True)
        bone(f'foot.{suffix}', (side * 0.13, 0, 0.2), (side * 0.13, -0.19, 0.08), f'shin.{suffix}', True)
        bone(f'toe.{suffix}', (side * 0.13, -0.19, 0.08), (side * 0.13, -0.29, 0.055), f'foot.{suffix}', True)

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
        # Four influences are enough for stable elbows, knees and neck while
        # staying inside the standard JOINTS_0/WEIGHTS_0 glTF budget.
        selected = ranked[:4]
        raw = [(name, 1.0 / ((distance + 0.035) ** 3.2)) for distance, name in selected]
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

    head_scale = [(0.168, 0.158, 0.178), (0.177, 0.163, 0.173), (0.163, 0.153, 0.183)][variant]
    shoulder = 0.255 + variant * 0.008
    meshes = []

    # Single continuous skin body. It is mostly hidden by clothing, but it
    # guarantees that shoulders, elbows, wrists, hips, knees and ankles never
    # reveal background when the skeleton deforms.
    core_skin_parts = [
        cylinder_between('Neck', (0, 0, 1.38), (0, 0, 1.6), 0.064, skin, None, radius2=0.077),
        sphere('Head', (0, 0, 1.76), head_scale, skin, None, 24, 18),
        sphere('Ear.L', (-0.16, 0, 1.76), (0.024, 0.016, 0.038), skin, None),
        sphere('Ear.R', (0.16, 0, 1.76), (0.024, 0.016, 0.038), skin, None),
        sphere('Nose', (0, -0.155, 1.725), (0.019, 0.025, 0.022), skin, None),
        sphere('TorsoSkin', (0, 0, 1.12), (0.195, 0.135, 0.29), skin, None),
        sphere('ChestSkin', (0, -0.004, 1.32), (0.22, 0.15, 0.18), skin, None),
        sphere('HipSkin', (0, 0, 0.88), (0.2, 0.145, 0.15), skin, None),
    ]
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        hip_pos = (side * 0.11, 0, 0.82)
        knee_pos = (side * 0.13, 0, 0.5)
        ankle_pos = (side * 0.13, 0, 0.18)
        core_skin_parts.extend([
            cylinder_between(f'ThighSkin.{suffix}', hip_pos, knee_pos, 0.102, skin, None, radius2=0.082),
            sphere(f'KneeSkin.{suffix}', knee_pos, (0.082, 0.084, 0.082), skin, None),
            cylinder_between(f'ShinSkin.{suffix}', knee_pos, ankle_pos, 0.075, skin, None, radius2=0.06),
            sphere(f'AnkleSkin.{suffix}', ankle_pos, (0.057, 0.057, 0.057), skin, None),
        ])
    core_skin = join_objects(core_skin_parts, 'BodyCoreSkin')
    core_skin = smooth_union(core_skin, voxel_size=0.009, smooth_iterations=2, target_triangles=6800)
    assign_soft_weights(core_skin, rig, [
        'hips', 'spine', 'chest', 'neck', 'head',
        'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R',
    ])
    meshes.append(core_skin)

    # Arms are continuous from shoulder ball to fingers, but remain separate
    # from the torso at the shoulder. The ball overlaps the chest so rotation
    # never opens an armpit hole or produces a stretched skin membrane.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        shoulder_pos = (side * shoulder, 0, 1.37)
        elbow_pos = (side * 0.35, 0, 1.14)
        wrist_pos = (side * 0.4, 0, 0.91)
        palm_pos = (side * 0.41, -0.008, 0.81)
        arm_parts = [
            sphere(f'ShoulderSkin.{suffix}', shoulder_pos, (0.082, 0.082, 0.088), skin, None),
            cylinder_between(f'UpperArmSkin.{suffix}', shoulder_pos, elbow_pos, 0.062, skin, None, radius2=0.053),
            sphere(f'ElbowSkin.{suffix}', elbow_pos, (0.065, 0.068, 0.067), skin, None),
            cylinder_between(f'ForearmSkin.{suffix}', elbow_pos, wrist_pos, 0.062, skin, None, radius2=0.047),
            sphere(f'Wrist.{suffix}', wrist_pos, (0.048, 0.048, 0.048), skin, None),
            sphere(f'Palm.{suffix}', palm_pos, (0.06, 0.042, 0.072), skin, None),
        ]
        arm_obj = join_objects(arm_parts, f'ArmSkin.{suffix}')
        arm_obj = smooth_union(arm_obj, voxel_size=0.0075, smooth_iterations=2, target_triangles=2050)
        finger_parts = []
        for finger in range(4):
            finger_x = side * 0.41 + (finger - 1.5) * 0.021
            finger_parts.append(cylinder_between(
                f'Finger{finger}.{suffix}',
                (finger_x, -0.017, 0.795),
                (finger_x, -0.025, 0.72 + (finger % 2) * 0.004),
                0.0105,
                skin,
                None,
                radius2=0.008,
            ))
        finger_parts.append(cylinder_between(
            f'Thumb.{suffix}',
            (side * 0.365, -0.018, 0.83),
            (side * 0.34, -0.072, 0.775),
            0.014,
            skin,
            None,
            radius2=0.01,
        ))
        arm_obj = join_objects([arm_obj] + finger_parts, f'ArmSkin.{suffix}')
        arm_bones = [f'clavicle.{suffix}', f'upper_arm.{suffix}', f'forearm.{suffix}', f'hand.{suffix}']
        arm_bones += [f'finger{finger}.{suffix}.{segment:02d}' for finger in range(4) for segment in (1, 2)]
        arm_bones += [f'thumb.{suffix}.{segment:02d}' for segment in (1, 2)]
        assign_soft_weights(arm_obj, rig, arm_bones)
        meshes.append(arm_obj)

    # Fitted shirt with overlapping elbow caps. The cloth follows both upper
    # arm and forearm; the continuous skin body beneath handles any seam.
    shirt_parts = [
        sphere('Torso', (0, 0, 1.12), (0.205, 0.155, 0.28), shirt, None),
        sphere('Chest', (0, -0.004, 1.32), (0.23, 0.165, 0.18), shirt, None),
        sphere('Waist', (0, 0, 0.95), (0.19, 0.148, 0.18), shirt, None),
    ]
    shirt_obj = join_objects(shirt_parts, 'ShirtShell')
    shirt_obj = smooth_union(shirt_obj, voxel_size=0.012, smooth_iterations=3, target_triangles=4700)
    assign_soft_weights(shirt_obj, rig, ['spine', 'chest'])
    meshes.append(shirt_obj)

    # Each sleeve is a separate overlapping shell. It rigidly follows the
    # upper arm instead of being pulled back into the chest during Wave/Cheer.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        shoulder_pos = (side * shoulder, 0, 1.37)
        elbow_pos = (side * 0.35, 0, 1.14)
        sleeve_parts = [
            sphere(f'Shoulder.{suffix}', shoulder_pos, (0.09, 0.093, 0.098), shirt, None),
            cylinder_between(f'Sleeve.{suffix}', shoulder_pos, elbow_pos, 0.07, shirt, None, radius2=0.057),
            sphere(f'SleeveElbow.{suffix}', elbow_pos, (0.067, 0.071, 0.073), shirt, None),
        ]
        sleeve_obj = join_objects(sleeve_parts, f'SleeveShell.{suffix}')
        sleeve_obj = smooth_union(sleeve_obj, voxel_size=0.011, smooth_iterations=2, target_triangles=1800)
        assign_soft_weights(sleeve_obj, rig, [f'upper_arm.{suffix}', f'forearm.{suffix}'])
        meshes.append(sleeve_obj)

    # Pants overlap both the continuous leg skin and the shoe ankle collars.
    pants_parts = [
        sphere('Hips', (0, 0, 0.9), (0.215, 0.16, 0.17), pants, None),
        sphere('Waistband', (0, 0, 1.0), (0.2, 0.155, 0.1), pants, None),
    ]
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        hip_pos = (side * 0.11, 0, 0.82)
        knee_pos = (side * 0.13, 0, 0.5)
        ankle_pos = (side * 0.13, 0, 0.18)
        pants_parts.append(cylinder_between(f'Thigh.{suffix}', hip_pos, knee_pos, 0.116, pants, None, radius2=0.096))
        pants_parts.append(sphere(f'Knee.{suffix}', knee_pos, (0.096, 0.1, 0.096), pants, None))
        pants_parts.append(cylinder_between(f'Shin.{suffix}', knee_pos, ankle_pos, 0.089, pants, None, radius2=0.075))
        pants_parts.append(cylinder_between(
            f'AnkleCuff.{suffix}',
            (side * 0.13, 0, 0.16),
            (side * 0.13, 0, 0.27),
            0.08,
            pants,
            None,
            radius2=0.078,
        ))
    pants_obj = join_objects(pants_parts, 'PantsShell')
    pants_obj = smooth_union(pants_obj, voxel_size=0.013, smooth_iterations=3, target_triangles=5300)
    assign_soft_weights(pants_obj, rig, [
        'hips', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R',
    ])
    meshes.append(pants_obj)

    # Shoes bridge the ankle with a tall collar.
    for side, suffix in [(-1, 'L'), (1, 'R')]:
        foot_parts = [
            cube(f'Foot.{suffix}', (side * 0.13, -0.06, 0.08), (0.09, 0.18, 0.072), shoes, None, bevel=0.03),
            cube(f'Sole.{suffix}', (side * 0.13, -0.072, 0.027), (0.088, 0.185, 0.022), shoes, None, bevel=0.018),
            cylinder_between(
                f'Ankle.{suffix}',
                (side * 0.13, 0, 0.11),
                (side * 0.13, 0, 0.26),
                0.068,
                shoes,
                None,
                radius2=0.073,
            ),
        ]
        foot_obj = join_objects(foot_parts, f'Shoe.{suffix}')
        foot_obj = smooth_union(foot_obj, voxel_size=0.01, smooth_iterations=2, target_triangles=1000)
        assign_soft_weights(foot_obj, rig, [f'shin.{suffix}', f'foot.{suffix}', f'toe.{suffix}'])
        meshes.append(foot_obj)

    # Hair follows the smaller head silhouette instead of reading as a helmet.
    hair_parts = [sphere('HairCap', (0, 0.01, 1.84), (0.176, 0.147, 0.12), hair, None)]
    if variant == 0:
        hair_parts += [
            sphere('HairBang.L', (-0.075, -0.122, 1.84), (0.07, 0.043, 0.12), hair, None),
            sphere('HairBang.R', (0.065, -0.12, 1.85), (0.075, 0.04, 0.105), hair, None),
            sphere('HairBack', (0, 0.098, 1.74), (0.135, 0.075, 0.19), hair, None),
        ]
    elif variant == 1:
        hair_parts += [
            sphere('HairBang', (0, -0.12, 1.87), (0.14, 0.04, 0.078), hair, None),
            sphere('HairBun', (0, 0.12, 1.925), (0.078, 0.078, 0.078), hair, None),
            sphere('HairSide.L', (-0.138, 0.018, 1.745), (0.04, 0.072, 0.135), hair, None),
            sphere('HairSide.R', (0.138, 0.018, 1.745), (0.04, 0.072, 0.135), hair, None),
        ]
    else:
        hair_parts += [
            sphere('HairSweep', (0.022, -0.118, 1.86), (0.155, 0.045, 0.095), hair, None),
            cube('HairTail', (0, 0.14, 1.7), (0.055, 0.065, 0.2), hair, None, rotation=(0.12, 0, 0), bevel=0.035),
        ]
    hair_obj = join_objects(hair_parts, 'HairShell')
    hair_obj = smooth_union(hair_obj, voxel_size=0.0085, smooth_iterations=2, target_triangles=2300)
    assign_soft_weights(hair_obj, rig, ['head'])
    meshes.append(hair_obj)

    # Smaller face proportions and a visible neck separate head from torso.
    face_parts = [
        sphere('EyeWhite.L', (-0.06, -0.144, 1.755), (0.036, 0.014, 0.041), white, 'eye.L'),
        sphere('Pupil.L', (-0.06, -0.154, 1.755), (0.017, 0.007, 0.021), dark, 'eye.L'),
        sphere('EyeWhite.R', (0.06, -0.144, 1.755), (0.036, 0.014, 0.041), white, 'eye.R'),
        sphere('Pupil.R', (0.06, -0.154, 1.755), (0.017, 0.007, 0.021), dark, 'eye.R'),
        sphere('Mouth', (0, -0.16, 1.675), (0.037, 0.01, 0.011), dark, 'jaw'),
        cube('Brow.L', (-0.062, -0.151, 1.805), (0.038, 0.007, 0.005), dark, 'head', rotation=(0, 0, -0.06), bevel=0.0035),
        cube('Brow.R', (0.062, -0.151, 1.805), (0.038, 0.007, 0.005), dark, 'head', rotation=(0, 0, 0.06), bevel=0.0035),
        sphere('Cheek.L', (-0.116, -0.14, 1.7), (0.03, 0.007, 0.017), blush, 'head'),
        sphere('Cheek.R', (0.116, -0.14, 1.7), (0.03, 0.007, 0.017), blush, 'head'),
    ]
    meshes.extend(face_parts)

    for side, suffix in [(-1, 'L'), (1, 'R')]:
        cuff = torus(f'Cuff.{suffix}', (side * 0.4, 0, 0.93), 0.048, 0.009, accent, f'forearm.{suffix}')
        cuff.scale = (1, 1, 0.72)
        meshes.append(cuff)
    if variant == 2:
        meshes.append(cube('Satchel', (0.22, 0.07, 1.07), (0.1, 0.065, 0.125), accent, 'spine', rotation=(0, 0, -0.12), bevel=0.03))
        meshes.append(cylinder_between('SatchelStrap', (-0.16, -0.1, 1.4), (0.22, 0.025, 1.17), 0.014, accent, 'chest'))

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
