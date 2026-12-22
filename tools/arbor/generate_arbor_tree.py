"""Procedurally build the ARBOR TREE as real Blender geometry and export GLB.

Run from Blender 4.x:
  blender --background --python tools/arbor/generate_arbor_tree.py

The script creates a sculptural trunk, six primary limbs, recursive branches,
exposed roots, clustered foliage, gold connection lights and a presentation
camera. It exports website/assets/arbor-tree-3d.glb relative to the repository.
"""
from __future__ import annotations

import json
import math
import random
import struct
from pathlib import Path

import bpy
from mathutils import Vector

SEED = 20261221
random.seed(SEED)
ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "website" / "assets" / "arbor-tree-3d.glb"


def material(name, color, roughness=0.72, metallic=0.0, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        emission_color = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
        emission_strength = bsdf.inputs.get("Emission Strength")
        if emission_color is not None:
            emission_color.default_value = (*color, 1.0)
        if emission_strength is not None:
            emission_strength.default_value = emission
    return mat


BARK = material("ARBOR | warm living bark", (0.20, 0.105, 0.055), 0.86)
BARK_LIGHT = material("ARBOR | bark highlights", (0.38, 0.23, 0.11), 0.8)
LEAF_DARK = material("ARBOR | deep emerald", (0.035, 0.19, 0.105), 0.9)
LEAF_MID = material("ARBOR | forest green", (0.075, 0.31, 0.16), 0.84)
LEAF_LIGHT = material("ARBOR | sunlit canopy", (0.25, 0.48, 0.22), 0.82)
GOLD = material("ARBOR | living gold", (0.72, 0.52, 0.20), 0.3, 0.72, 0.35)
GROUND = material("ARBOR | forest plinth", (0.025, 0.09, 0.06), 0.8)


def curve_branch(name, points, radius, mat, taper=0.22):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, point in enumerate(points):
        bp = spline.bezier_points[i]
        bp.co = point
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
        bp.radius = max(taper, 1.0 - i / max(1, len(points) - 1) * 0.82)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def foliage_cluster(center, count, spread, scale):
    mats = (LEAF_DARK, LEAF_MID, LEAF_LIGHT)
    for i in range(count):
        offset = Vector((
            random.gauss(0, spread),
            random.gauss(0, spread * 0.72),
            random.gauss(0, spread * 0.8),
        ))
        radius = scale * random.uniform(0.58, 1.22)
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=1, radius=radius, location=Vector(center) + offset
        )
        leaf = bpy.context.object
        leaf.name = "ARBOR | leaf cluster"
        leaf.scale = (
            random.uniform(0.8, 1.3),
            random.uniform(0.7, 1.15),
            random.uniform(0.8, 1.25),
        )
        leaf.data.materials.append(random.choice(mats))


def compact_foliage():
    """Join the generated leaf clusters into one multi-material mesh for GLB."""
    leaves = [
        obj for obj in bpy.context.scene.objects
        if obj.name.startswith("ARBOR | leaf cluster") and obj.type == "MESH"
    ]
    if not leaves:
        return 0

    bpy.ops.object.select_all(action="DESELECT")
    for leaf in leaves:
        leaf.select_set(True)
    bpy.context.view_layer.objects.active = leaves[0]
    bpy.ops.object.join()
    foliage = bpy.context.view_layer.objects.active
    foliage.name = "ARBOR | canopy foliage mesh"
    return len(leaves)

def grow_branch(start, direction, length, radius, depth, name):
    direction = Vector(direction).normalized()
    bend = Vector((
        random.uniform(-0.12, 0.12),
        random.uniform(-0.10, 0.10),
        random.uniform(0.04, 0.16),
    ))
    points = [
        Vector(start),
        Vector(start) + direction * length * 0.48 + bend * length * 0.24,
        Vector(start) + direction * length * 0.92 + bend * length * 0.7,
    ]
    curve_branch(name, points, radius, BARK if depth > 1 else BARK_LIGHT)
    end = points[-1]
    if depth <= 0:
        foliage_cluster(end, random.randint(7, 12), 0.42, 0.24)
        return
    spread = 0.36 if depth > 1 else 0.28
    for side in (-1, 1):
        child_dir = direction + Vector((
            side * spread + random.uniform(-0.08, 0.08),
            random.uniform(-0.16, 0.16),
            random.uniform(0.12, 0.32),
        ))
        grow_branch(
            end, child_dir, length * random.uniform(0.56, 0.72),
            radius * 0.66, depth - 1, name + ".fork"
        )
    if depth == 1:
        foliage_cluster(end, 9, 0.48, 0.25)



def validate_glb(path: Path):
    """Fail closed unless the exported file is a structurally valid ARBOR glTF 2.0 binary."""
    if not path.is_file():
        raise RuntimeError(f"ARBOR GLB validation failed: file does not exist: {path}")
    payload = path.read_bytes()
    if len(payload) < 20:
        raise RuntimeError("ARBOR GLB validation failed: file is too small to contain a GLB header.")

    magic, version, declared_length = struct.unpack_from("<4sII", payload, 0)
    if magic != b"glTF" or version != 2:
        raise RuntimeError("ARBOR GLB validation failed: invalid GLB magic or version.")
    if declared_length != len(payload):
        raise RuntimeError(
            f"ARBOR GLB validation failed: header length {declared_length} "
            f"does not match file size {len(payload)}."
        )

    json_length, json_type = struct.unpack_from("<II", payload, 12)
    if json_type != 0x4E4F534A:
        raise RuntimeError("ARBOR GLB validation failed: first chunk is not JSON.")
    json_end = 20 + json_length
    if json_end > len(payload):
        raise RuntimeError("ARBOR GLB validation failed: JSON chunk exceeds the file boundary.")

    try:
        document = json.loads(payload[20:json_end].decode("utf-8").rstrip())
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"ARBOR GLB validation failed: invalid JSON chunk: {error}") from error

    if document.get("asset", {}).get("version") != "2.0":
        raise RuntimeError("ARBOR GLB validation failed: glTF asset version is not 2.0.")

    meshes = document.get("meshes", [])
    nodes = document.get("nodes", [])
    materials = document.get("materials", [])
    accessors = document.get("accessors", [])
    primitive_count = 0
    vertex_count = 0
    for mesh in meshes:
        for primitive in mesh.get("primitives", []):
            position_index = primitive.get("attributes", {}).get("POSITION")
            if not isinstance(position_index, int) or position_index >= len(accessors):
                raise RuntimeError("ARBOR GLB validation failed: mesh primitive has no valid POSITION accessor.")
            vertex_count += accessors[position_index].get("count", 0)
            primitive_count += 1

    if not meshes or not nodes or not materials or primitive_count == 0 or vertex_count == 0:
        raise RuntimeError("ARBOR GLB validation failed: geometry, nodes, materials or vertices are missing.")

    node_names = [node.get("name", "") for node in nodes]
    named = [name.lower() for name in node_names]
    district_nodes = sum("golden district node" in name for name in named)
    root_nodes = sum("exposed root" in name for name in named)
    if not any("central trunk" in name for name in named):
        raise RuntimeError("ARBOR GLB validation failed: central trunk is missing.")
    if not any("canopy foliage mesh" in name for name in named):
        raise RuntimeError("ARBOR GLB validation failed: compacted canopy mesh is missing.")
    if district_nodes != 6:
        raise RuntimeError(f"ARBOR GLB validation failed: expected 6 district nodes, found {district_nodes}.")
    if root_nodes < 14:
        raise RuntimeError(f"ARBOR GLB validation failed: expected at least 14 exposed roots, found {root_nodes}.")
    if any("camera" in name or "light" in name for name in named):
        raise RuntimeError("ARBOR GLB validation failed: presentation camera or lights leaked into tree-only export.")

    summary = {
        "bytes": len(payload),
        "meshes": len(meshes),
        "nodes": len(nodes),
        "materials": len(materials),
        "primitives": primitive_count,
        "vertices": vertex_count,
        "district_nodes": district_nodes,
        "exposed_roots": root_nodes,
    }
    print("ARBOR GLB structural validation passed: " + json.dumps(summary, sort_keys=True))
    return summary


def build_tree():
    # Clear the scene so repeated runs are deterministic.
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    # A tapered, gently twisting trunk built from a continuous sculptural curve.
    trunk = [
        (0, 0, 0.15), (0.05, 0.0, 1.1), (-0.04, 0.02, 2.3),
        (0.08, 0.0, 3.55), (0.02, 0.02, 4.8), (0.0, 0.0, 5.9),
    ]
    curve_branch("ARBOR | central trunk", trunk, 0.48, BARK, 0.3)

    # Six primary limbs deliberately correspond to the six city districts.
    district_angles = [25, 85, 145, 205, 265, 325]
    for index, degrees in enumerate(district_angles, 1):
        angle = math.radians(degrees)
        direction = (math.cos(angle) * 0.62, math.sin(angle) * 0.58, 0.9)
        start = (0.02, 0.0, 3.0 + (index % 3) * 0.36)
        grow_branch(start, direction, 1.95, 0.18, 3, f"ARBOR | district limb {index:02d}")

    # Deep exposed roots radiate from the base and taper into the forest floor.
    for index in range(14):
        angle = math.tau * index / 14
        direction = Vector((math.cos(angle), math.sin(angle), 0))
        points = [
            Vector((0, 0, 0.55)),
            direction * 0.8 + Vector((0, 0, 0.2)),
            direction * random.uniform(1.5, 2.25) + Vector((0, 0, 0.035)),
        ]
        curve_branch("ARBOR | exposed root", points, random.uniform(0.075, 0.14), BARK)

    # Layered canopy: organic clusters rather than one flat spherical crown.
    crown_layers = [
        (0.0, 0.0, 5.7, 1.55, 48, 0.34),
        (-1.35, 0.0, 5.05, 1.18, 30, 0.31),
        (1.35, 0.05, 5.15, 1.2, 32, 0.32),
        (0.0, -1.05, 5.2, 1.05, 26, 0.29),
        (0.0, 1.05, 5.25, 1.05, 26, 0.29),
        (-0.78, 0.15, 6.55, 1.0, 25, 0.28),
        (0.82, 0.1, 6.5, 1.0, 25, 0.28),
        (0.0, 0.0, 7.15, 0.82, 22, 0.25),
    ]
    for x, y, z, spread, count, size in crown_layers:
        foliage_cluster((x, y, z), count, spread * 0.52, size)

    # Gold nodes mark the shared trunk-to-district connections.
    for index, degrees in enumerate(district_angles):
        angle = math.radians(degrees)
        location = (math.cos(angle) * 0.62, math.sin(angle) * 0.55, 3.6 + (index % 3) * 0.52)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.085, location=location)
        node = bpy.context.object
        node.name = "ARBOR | golden district node"
        node.data.materials.append(GOLD)

    # Low circular plinth grounds the roots without turning the tree into a logo.
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=2.65, depth=0.16, location=(0, 0, -0.12))
    plinth = bpy.context.object
    plinth.name = "ARBOR | forest plinth"
    plinth.data.materials.append(GROUND)
    bevel = plinth.modifiers.new("Soft forest edge", "BEVEL")
    bevel.width = 0.12
    bevel.segments = 3
    plinth.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")

    # Lighting and camera are included for immediate Blender inspection.
    bpy.ops.object.light_add(type="AREA", location=(4, -5, 10))
    key = bpy.context.object
    key.name = "ARBOR | canopy key light"
    key.data.energy = 1450
    key.data.shape = "DISK"
    key.data.size = 7
    key.rotation_euler = (math.radians(24), 0, math.radians(32))

    bpy.ops.object.light_add(type="AREA", location=(-5, 2, 6))
    fill = bpy.context.object
    fill.name = "ARBOR | emerald fill light"
    fill.data.energy = 850
    fill.data.color = (0.42, 0.72, 0.52)
    fill.data.size = 6
    fill.rotation_euler = (math.radians(18), 0, math.radians(-48))

    bpy.ops.object.camera_add(location=(11, -16, 9))
    camera = bpy.context.object
    camera.name = "ARBOR | hero camera"
    target = Vector((0, 0, 3.65))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 52
    bpy.context.scene.camera = camera

    scene = bpy.context.scene
    # Rendering is not required for GLB export; avoid pinning the generator to
    # one render-engine identifier across Blender 4.x minor releases.
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 1400
    scene.render.resolution_percentage = 100
    scene.world.color = (0.012, 0.025, 0.018)

    # glTF exports meshes reliably; convert Blender curve-based trunk, limbs
    # and roots before building the final tree-only export selection.
    bpy.ops.object.select_all(action="DESELECT")
    curve_objects = [
        obj for obj in bpy.context.scene.objects
        if obj.name.startswith("ARBOR |") and obj.type == "CURVE"
    ]
    for obj in curve_objects:
        obj.select_set(True)
    if curve_objects:
        bpy.context.view_layer.objects.active = curve_objects[0]
        bpy.ops.object.convert(target="MESH")
    print(f"ARBOR curve objects converted to meshes: {len(curve_objects)}")

    compacted_leaf_objects = compact_foliage()
    print(f"ARBOR foliage objects compacted: {compacted_leaf_objects}")

    # Joining foliage changes the active selection; rebuild the complete export
    # selection so the GLB contains trunk, limbs, roots, nodes, plinth and canopy.
    bpy.ops.object.select_all(action="DESELECT")
    export_objects = [
        obj for obj in bpy.context.scene.objects
        if obj.name.startswith("ARBOR |")
        and "light" not in obj.name
        and "camera" not in obj.name
    ]
    for obj in export_objects:
        obj.select_set(True)
    if not export_objects:
        raise RuntimeError("ARBOR export aborted: no tree geometry was selected.")
    unsupported = [obj.name for obj in export_objects if obj.type not in {"MESH", "EMPTY"}]
    if unsupported:
        raise RuntimeError(
            "ARBOR export aborted: unsupported geometry remains: " + ", ".join(unsupported)
        )
    bpy.context.view_layer.objects.active = export_objects[0]

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )
    print(f"ARBOR GLB exported: {OUTPUT}")
    validate_glb(OUTPUT)


if __name__ == "__main__":
    build_tree()
