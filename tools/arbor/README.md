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

The export is checked immediately: the script validates the GLB 2.0 header and JSON chunk, mesh/accessor/material data, the central trunk, compacted canopy, six district nodes and at least fourteen exposed roots. The tree-only export is rejected if camera or lighting objects leak into the model.

Before export, Blender curve geometry (trunk, limbs and roots) is converted to meshes for glTF compatibility. Generated leaf-cluster objects are then joined into a single multi-material canopy mesh, reducing scene-object overhead while preserving separate emerald material assignments. The exporter rebuilds an explicit tree-only selection and aborts if unsupported geometry remains.

The website now has a progressive WebGL scene in `website/assets/arbor-tree-3d.js`. It builds real Three.js geometry in the browser (trunk, recursive branches, exposed roots, layered canopy and six gold district nodes). The existing SVG remains visible as a fallback if WebGL or the CDN module is unavailable. The original city film and all six district controls sit in a separate responsive grid below the tree. The Blender script below remains the separate GLB-export route. The dedicated GitHub Actions workflow installs Blender 4.x, generates and validates the GLB, and publishes it as a downloadable workflow artifact. It also launches the city page in Chromium desktop and iPhone-sized WebKit emulation, checks WebGL rendering and all six district controls, and publishes screenshots for review.

## Design requirements

- A monumental central tree, not a small decorative icon.
- Natural trunk, visible roots, layered canopy, and readable branch structure.
- Six primary limbs representing HUMANITY, RESEARCH, ASSETS, PARTNERS, EDUCATION, and CREATIVE.
- Emerald foliage, warm bark, restrained gold connection nodes.
- Deterministic generation seed for repeatable output.

## Current boundary

The browser-side WebGL implementation is committed. The new ARBOR validation workflow now provides repeatable Blender GLB generation and structural checks plus desktop and iPhone-sized WebKit browser previews. The browser run is an emulated mobile-browser check, not a physical iPhone hardware certification; inspect the generated artifacts before merge. The remote city film remains unchanged and is not represented as a 3D source capture.
