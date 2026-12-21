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

Before export, Blender curve geometry (trunk, limbs and roots) is converted to meshes for glTF compatibility. Generated leaf-cluster objects are then joined into a single multi-material canopy mesh, reducing scene-object overhead while preserving separate emerald material assignments. The exporter rebuilds an explicit tree-only selection and aborts if unsupported geometry remains.

The website now has a progressive WebGL scene in `website/assets/arbor-tree-3d.js`. It builds real Three.js geometry in the browser (trunk, recursive branches, exposed roots, layered canopy and six gold district nodes). The existing SVG remains visible as a fallback if WebGL or the CDN module is unavailable. The original city film and all six district controls remain in place. The Blender script below remains the separate offline GLB-export route.

## Design requirements

- A monumental central tree, not a small decorative icon.
- Natural trunk, visible roots, layered canopy, and readable branch structure.
- Six primary limbs representing HUMANITY, RESEARCH, ASSETS, PARTNERS, EDUCATION, and CREATIVE.
- Emerald foliage, warm bark, restrained gold connection nodes.
- Deterministic generation seed for repeatable output.

## Current boundary

The browser-side WebGL implementation is committed. The Blender generator now compacts its procedural foliage before export, but the Blender-generated GLB has not yet been produced or validated. Browser visual QA on desktop and mobile is still required before merge. The remote city film remains unchanged and is not represented as a 3D source capture.
