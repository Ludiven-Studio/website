"""The players, the referee and the crowd of the quilles de huit, from Microsoft Rocketbox (MIT).

Runs in Blender, from the copies the Unity game Petanque Game already holds (bodies, heads, hair, and body maps whose
alpha marks the top). Paints the club's jersey on the players, folds the face's bones into the head, and writes plain GLB
files that scripts/build-quilles-people.mjs then shrinks:

    blender -b -P scripts/build-quilles-people.py -- <PetanqueGame folder> <work folder> [only these files…]
"""
import os
import sys

import bpy
import numpy as np

GAME, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1:]
PEOPLE = GAME + "/PetanqueGameUnity/Assets/AppAssets/Resources/People/"
RAW = GAME + "/tools/art/people/"
# file: avatar, shirt, stripe, number (None: plain clothes), shorts (None: the avatar's trousers)
CAST = {
    "firmin": ("Male_Adult_08", "1f4e8c", "f4f1e6", "12", "1b2436"),
    "maelle": ("Female_Adult_17", "b3262e", "ffd24a", "7", "23252b"),
    "bastien": ("Male_Adult_16", "e8b21c", "7d1420", "9", "7d1420"),
    "odette": ("Female_Adult_13", "2f7d4f", "ffffff", "4", "1d2a26"),
    "arbitre": ("Male_Adult_11", "f3f3f3", "1a1a1a", "", None),
    "public-1": ("Female_Adult_01", None, None, None, None),
    "public-2": ("Male_Adult_06", "d9692b", "1c1c1c", "8", "1f2126"),
    "public-3": ("Female_Adult_07", None, None, None, None),
    "public-4": ("Male_Adult_09", "1f2c55", "f4f1e6", "3", "1f2c55"),
    "public-5": ("Female_Adult_08", None, None, None, None),
}
BODY_BONES = ["Pelvis", "Spine", "Spine1", "Spine2", "Neck", "Head"] + [
    f"{s} {b}" for s in "LR" for b in ("Clavicle", "UpperArm", "Forearm", "Hand", "Thigh", "Calf", "Foot", "Toe0")]


def pixels(path, size):
    im = bpy.data.images.load(path)
    im.alpha_mode = "CHANNEL_PACKED"
    im.scale(size, size)
    return np.array(im.pixels[:], dtype=np.float32).reshape(size, size, 4)


def image(name, px, alpha):
    im = bpy.data.images.new(name, px.shape[1], px.shape[0], alpha=alpha)
    im.pixels = px.ravel()
    im.pack()
    return im


# The bare leg under the shorts: share of the way from ankle to knee and above, half width.
LEG = ([0, .18, .42, .66, .85, 1, 1.25], [.036, .039, .054, .057, .051, .054, .066])
HEM, SHOE, SOCK = .56, .105, .17


def bare_legs(mesh, arm, slim):
    """Under the hem, the trousers' cloth is drawn in to the shape of a leg."""
    at = lambda b: np.array(arm.data.bones["Bip01 " + b].head_local)
    for side, sign in (("L", 1), ("R", -1)):
        hip, knee, foot = at(side + " Thigh"), at(side + " Calf"), at(side + " Foot")
        heel = np.mean([v.co[:2] for v in mesh.vertices if v.co.z < .03 and v.co.x * sign > 0 and v.co.y > foot[1]], axis=0)
        for v in mesh.vertices:
            z = v.co.z
            if z < .06 and v.co.x * sign > 0 and v.co.y > heel[1] - .02:  # a high heel is filled out to a flat one
                out = np.array([v.co.x, v.co.y]) - heel
                far = np.linalg.norm(out)
                if 1e-5 < far < .031:
                    v.co.x, v.co.y = heel + out / far * .031
                continue
            if not SHOE < z < HEM or v.co.x * sign <= 0 or abs(v.co.x) > .35:
                continue
            k = (z - foot[2]) / (knee[2] - foot[2])
            axis = foot + (knee - foot) * k if k < 1 else knee + (hip - knee) * (z - knee[2]) / (hip[2] - knee[2])
            out = np.array([v.co.x - axis[0], v.co.y - axis[1]])
            far = np.linalg.norm(out)
            if far < 1e-5:
                continue
            out /= far
            r = float(np.interp(k, *LEG)) * slim * (1 + .22 * max(0, out[1]) * np.exp(-((k - .62) / .22) ** 2))  # the calf is behind
            v.co.x, v.co.y = axis[0] + out[0] * r, axis[1] + out[1] * r
    mesh.update()


def rest_maps(mesh, slot, size):
    """Where each texel of a material lies on the body at rest, and which way it faces."""
    pos, nor = np.zeros((size, size, 3), np.float32), np.zeros((size, size, 3), np.float32)
    known = np.zeros((size, size), bool)
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        if poly.material_index != slot:
            continue
        idx = list(poly.loop_indices)
        for k in range(1, len(idx) - 1):
            tri = [idx[0], idx[k], idx[k + 1]]
            a, b, c = (np.array(uv[i].uv) * size for i in tri)
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int).clip(0, size - 1)
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int).clip(0, size - 1)
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9:
                continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            v = ((xs - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (ys - a[1])) / d
            w = ((b[0] - a[0]) * (ys - a[1]) - (xs - a[0]) * (b[1] - a[1])) / d
            inside = (v >= -.02) & (w >= -.02) & (v + w <= 1.02)
            pts = [np.array(mesh.vertices[mesh.loops[i].vertex_index].co) for i in tri]
            at = pts[0] + v[..., None] * (pts[1] - pts[0]) + w[..., None] * (pts[2] - pts[0])
            pos[y0:y1 + 1, x0:x1 + 1][inside] = at[inside]
            nor[y0:y1 + 1, x0:x1 + 1][inside] = np.array(poly.normal)
            known[y0:y1 + 1, x0:x1 + 1][inside] = True
    for _ in range(8):  # a margin round each piece, for the mipmaps
        for ax, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.roll(known, by, ax) & ~known
            pos[near], nor[near] = np.roll(pos, by, ax)[near], np.roll(nor, by, ax)[near]
            known |= near
    return pos, nor


def digits(text):
    """A block number as a mask."""
    rows = {"1": ["010", "110", "010", "010", "111"], "3": ["111", "001", "111", "001", "111"], "8": ["111", "101", "111", "101", "111"], "2": ["111", "001", "111", "100", "111"], "4": ["101", "101", "111", "001", "001"],
            "7": ["111", "001", "010", "010", "010"], "9": ["111", "101", "111", "001", "111"]}
    grid = ["0".join(rows[c][r] for c in text) for r in range(5)]
    g = np.array([[float(v) for v in row] for row in grid], np.float32)
    k = 24
    return np.kron(g, np.ones((k, k), np.float32))


def jersey(mesh, slot, name, shirt, stripe, number, shoulder, shorts):
    size = 1024
    raw, marked = pixels(f"{RAW}{name}_Body.png", size), pixels(f"{PEOPLE}{name}/{name}_Body.png", size)
    pos, nor = rest_maps(mesh, slot, size)
    rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
    top = marked[..., 3:4]
    light = (marked[..., :3].mean(-1, keepdims=True) / .72).clip(.35, 1.25)
    cloth = np.broadcast_to(rgb(shirt), raw[..., :3].shape).copy()
    wide, high = abs(shoulder[0]), shoulder[2]
    x, z = pos[..., 0], pos[..., 2]
    torso = np.abs(x) < wide * 1.02
    # The number has the back to itself.
    front = (pos[..., 1] < shoulder[1]) | (number == "")
    cloth[torso & front & (z < high - .17) & (z > high - .29)] = rgb(stripe)
    if number:
        m = digits(number)
        h = .17
        w = h * m.shape[1] / m.shape[0]
        u, v = (-x + w / 2) / w, (high - .145 - z) / h
        for grow, colour in ((.022, shirt), (0, stripe)):
            uu, vv = (u - .5) / (1 + grow * 2 / w) + .5, (v - .5) / (1 + grow * 2 / h) + .5
            ok = (uu >= 0) & (uu < 1) & (vv >= 0) & (vv < 1) & (nor[..., 1] > .25)
            on = np.zeros(ok.shape, bool)
            if grow:
                on[ok] = True
            else:
                on[ok] = m[(vv[ok] * m.shape[0]).astype(int), (uu[ok] * m.shape[1]).astype(int)] > .5
            cloth[on] = rgb(colour)
    out = raw.copy()
    out[..., :3] = raw[..., :3] * (1 - top) + (cloth * light).clip(0, 1) * top
    if shorts:
        below = (z < .98) & (np.abs(x) < .4) & (top[..., 0] < .5)
        fold = (raw[..., :3].mean(-1, keepdims=True) / max(.05, float(np.median(raw[..., :3].mean(-1)[below])))).clip(.75, 1.25)
        skin = np.median(raw[(np.abs(x) > .57) & (top[..., 0] < .5) & (raw[..., 0] > raw[..., 2] * 1.1)][:, :3], axis=0)
        cloth = rgb(shorts) * fold
        cloth[(z < HEM + .035) & (z > HEM + .015)] = rgb(stripe)
        out[..., :3][below] = cloth[below]
        # Skin warms at the knee and darkens a little inside the leg.
        knee = np.exp(-((z - .5) / .035) ** 2)[..., None] * np.array([.03, -.02, -.02], np.float32)
        out[..., :3][below & (z < HEM)] = (skin * (1 - .05 * np.sin(z * 9)[..., None]) + knee)[below & (z < HEM)].clip(0, 1)
        out[..., :3][below & (z < SOCK)] = (.86, .86, .84)
        out[..., :3][below & (z < SHOE)] = (.2, .22, .26)
        out[..., :3][below & (z < .022)] = (.85, .85, .83)
    out[..., 3] = 1
    return out


def build(key, name, shirt, stripe, number, shorts):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f"{PEOPLE}{name}/{name}.fbx")
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    body = next(o for o in bpy.data.objects if o.type == "MESH")
    for o in list(bpy.data.objects):
        o.animation_data_clear()
        if o not in (arm, body):
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    crowd = key.startswith("public")
    # The face never moves here, nor the crowd's fingers: their weights go to the bone they hang from.
    keep = {"Bip01 " + b for b in BODY_BONES}
    def target(bone):
        if bone.name in keep or (not crowd and "Finger" in bone.name):
            return bone.name
        return target(bone.parent) if bone.parent else "Bip01 Pelvis"
    into = {b.name: target(b) for b in arm.data.bones}
    groups = {g.index: g.name for g in body.vertex_groups}
    for v in body.data.vertices:
        total = {}
        for g in v.groups:
            t = into.get(groups[g.group], "Bip01 Head")
            total[t] = total.get(t, 0) + g.weight
        for g in list(v.groups):
            body.vertex_groups[g.group].remove([v.index])
        for t, w in total.items():
            (body.vertex_groups.get(t) or body.vertex_groups.new(name=t)).add([v.index], w, "REPLACE")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for n, t in into.items():
        if n != t:
            arm.data.edit_bones.remove(arm.data.edit_bones[n])
    bpy.ops.object.mode_set(mode="OBJECT")
    for g in list(body.vertex_groups):
        if g.name not in arm.data.bones:
            body.vertex_groups.remove(g)
    shoulder = arm.matrix_world @ arm.data.bones["Bip01 L UpperArm"].head_local
    if shorts:
        bare_legs(body.data, arm, .9 if name.startswith("Female") else 1)
    for i, slot in enumerate(body.material_slots):
        kind = slot.material.name.split(".")[0].rsplit("_", 1)[-1]
        small = 256 if crowd else 512
        if kind == "opacity":
            px = pixels(f"{PEOPLE}{name}/{name}_Hair.png", small)
        elif kind == "head":
            px = pixels(f"{PEOPLE}{name}/{name}_Head.png", small)
        elif shirt is None:
            px = pixels(f"{RAW}{name}_Body.png", 256)
        else:
            px = jersey(body.data, i, name, shirt, stripe, number, shoulder, shorts)
            if crowd:
                px = px.reshape(256, 4, 256, 4, 4).mean((1, 3))
        m = bpy.data.materials.new(kind)
        m.use_nodes = True
        m.use_backface_culling = kind != "opacity"
        bsdf = m.node_tree.nodes["Principled BSDF"]
        tex = m.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image(kind, px, kind == "opacity")
        m.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if kind == "opacity":
            m.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        bsdf.inputs["Roughness"].default_value = .8
        slot.material = m
    if crowd:
        mod = body.modifiers.new("less", "DECIMATE")
        mod.ratio = .32
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_move_to_index(modifier="less", index=0)
        bpy.ops.object.modifier_apply(modifier="less")
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{key}.glb", export_animations=False, export_yup=True, export_image_format="AUTO", export_def_bones=False, export_skins=True, export_all_influences=False)
    print("BUILT", key, len(body.data.polygons), len(arm.data.bones))


os.makedirs(OUT, exist_ok=True)
for k, v in CAST.items():
    if not ONLY or k in ONLY:
        build(k, *v)
