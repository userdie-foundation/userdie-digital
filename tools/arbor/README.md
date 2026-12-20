# ARBOR TREE — procedural 3D source

This directory contains the first non-SVG tree-generation route for ARBOR AI CITY.

## Why this route

The current website has a carefully styled SVG tree. This generator takes a different path: it creates actual Blender geometry — a sculptural trunk, recursive branch network, exposed roots, clustered low-poly foliage, six golden district connection nodes, and presentation lighting.

## Generate the model

Install Blender 4.x, then run from the repository root:

```bash
blender --background --python tools/arbor/generate_arbor_tree.py
```

The script exports:

`website/assets/arbor-tree-3d.glb`

The output is a real GLB scene asset, not a rendered illustration. It can be inspected in Blender and later loaded into the ARBOR page through a Three.js viewer. The current HTML page is intentionally not switched to this asset yet: the model must first be generated and visually reviewed so the existing page, mobile layout, six district controls, robot, and film are not put at risk.

## Design requirements

- A monumental central tree, not a small decorative icon.
- Natural trunk, visible roots, layered canopy, and readable branch structure.
- Six primary limbs representing HUMANITY, RESEARCH, ASSETS, PARTNERS, EDUCATION, and CREATIVE.
- Emerald foliage, warm bark, restrained gold connection nodes.
- Deterministic generation seed for repeatable output.

## Current boundary

The source script is committed. A GLB is not claimed to exist until Blender actually runs the generator. Three.js integration and browser visual QA are subsequent steps.
