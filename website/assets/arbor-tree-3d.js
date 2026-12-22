/* ARBOR TREE — botanical WebGL scene.
 * Smooth tapered branch geometry and instanced leaf blades replace the first low-poly foliage pass.
 * Progressive enhancement: the accessible SVG remains the fallback if WebGL/CDN is unavailable.
 */
(async () => {
  const host = document.querySelector(".arbor-tree");
  const fallback = host?.querySelector(".arbor-tree-art");
  if (!host || !fallback || !("WebGLRenderingContext" in window)) return;

  let renderer;
  try {
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 90);
    camera.position.set(9.4, 7.6, 13.2);
    camera.lookAt(0, 4.0, 0);

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-hidden", "true");
    Object.assign(renderer.domElement.style, {
      position: "absolute", inset: "0", width: "100%", height: "100%",
      display: "block", zIndex: "1", pointerEvents: "none"
    });
    host.append(renderer.domElement);

    const tree = new THREE.Group();
    scene.add(tree);
    scene.add(new THREE.HemisphereLight(0xe8f2d8, 0x172b20, 2.05));
    const key = new THREE.DirectionalLight(0xffedc8, 3.1);
    key.position.set(5, 11, 7);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x76bd86, 1.7);
    fill.position.set(-7, 5, -4);
    scene.add(fill);
    const rim = new THREE.PointLight(0xe0c47b, 24, 17, 2);
    rim.position.set(0, 5.1, -4);
    scene.add(rim);

    const bark = new THREE.MeshStandardMaterial({ color: 0x704a30, roughness: 0.9 });
    const barkLight = new THREE.MeshStandardMaterial({ color: 0xa77d4d, roughness: 0.82 });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xe0c47b, metalness: 0.62, roughness: 0.28,
      emissive: 0x6c4c18, emissiveIntensity: 0.42
    });
    const leafMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.84, side: THREE.DoubleSide
    });

    function seeded(seed) {
      let value = seed >>> 0;
      return () => {
        value = (value * 1664525 + 1013904223) >>> 0;
        return value / 4294967296;
      };
    }
    const random = seeded(20261221);

    // A custom tapered tube follows a smooth curve and narrows continuously at the tips.
    function taperedCurve(parent, points, startRadius, endRadius, material, radial = 10, segments = 14) {
      const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
      const frames = curve.computeFrenetFrames(segments, false);
      const positions = [];
      const indices = [];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const center = curve.getPointAt(t);
        const radius = startRadius + (endRadius - startRadius) * t;
        for (let j = 0; j <= radial; j++) {
          const angle = (j / radial) * Math.PI * 2;
          const normal = frames.normals[i].clone().multiplyScalar(Math.cos(angle))
            .addScaledVector(frames.binormals[i], Math.sin(angle));
          const vertex = center.clone().addScaledVector(normal, Math.max(0.004, radius));
          positions.push(vertex.x, vertex.y, vertex.z);
        }
      }
      for (let i = 0; i < segments; i++) {
        for (let j = 0; j < radial; j++) {
          const a = i * (radial + 1) + j;
          const b = a + radial + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      // Close both tube ends so branches and roots finish as solid forms,
      // not hollow, needle-like open rings.
      const startCapIndex = positions.length / 3;
      positions.push(points[0][0], points[0][1], points[0][2]);
      const endCapIndex = positions.length / 3;
      const finalRing = segments * (radial + 1);
      const lastPoint = points[points.length - 1];
      positions.push(lastPoint[0], lastPoint[1], lastPoint[2]);
      for (let j = 0; j < radial; j++) {
        indices.push(startCapIndex, j + 1, j);
        indices.push(endCapIndex, finalRing + j, finalRing + j + 1);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function makeLeafGeometry() {
      // A softly cupped leaf blade with a rounded shoulder and tapered tip.
      // A small curved surface reads more naturally than a flat diamond at phone scale.
      const geometry = new THREE.BufferGeometry();
      const positions = [];
      const indices = [];
      const rows = 12;
      const columns = 8;
      for (let row = 0; row <= rows; row++) {
        const t = row / rows;
        const width = 0.145 * Math.pow(Math.sin(Math.PI * t), 0.82);
        for (let column = 0; column <= columns; column++) {
          const across = (column / columns) * 2 - 1;
          const x = across * width;
          const y = 0.66 * t;
          const z = 0.035 * Math.sin(Math.PI * t) * (1 - across * across);
          positions.push(x, y, z);
        }
      }
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const a = row * (columns + 1) + column;
          const b = a + columns + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    }

    // Main trunk: a continuous sculptural form rather than stacked straight cylinders.
    taperedCurve(tree, [
      [0, 0.08, 0], [0.04, 0.9, 0], [-0.035, 1.85, 0.02],
      [0.055, 2.8, 0], [0.02, 3.75, 0.025], [0, 4.65, 0], [0.025, 5.5, 0]
    ], 0.48, 0.105, bark, 18, 36);

    const districtGroups = [];
    const districtAngles = [25, 85, 145, 205, 265, 325];
    function growBranch(parent, start, direction, length, radius, depth, rng) {
      const d = direction.clone().normalize();
      const bend = new THREE.Vector3(
        (rng() - 0.5) * 0.24,
        (rng() - 0.5) * 0.16,
        0.08 + rng() * 0.16
      );
      const origin = new THREE.Vector3(...start);
      const mid = origin.clone().addScaledVector(d, length * 0.48).addScaledVector(bend, length * 0.24);
      const end = origin.clone().addScaledVector(d, length * 0.92).addScaledVector(bend, length * 0.7);
      taperedCurve(parent, [origin.toArray(), mid.toArray(), end.toArray()],
        radius, Math.max(0.012, radius * 0.2), depth < 2 ? barkLight : bark, 9, 12);
      if (depth <= 0) return end;
      for (const side of [-1, 1]) {
        const childDirection = d.clone().add(new THREE.Vector3(
          side * (0.20 + rng() * 0.07),
          (rng() - 0.5) * 0.20,
          0.20 + rng() * 0.22
        ));
        growBranch(parent, end.toArray(), childDirection,
          length * (0.42 + rng() * 0.08), radius * 0.62, depth - 1, rng);
      }
      return end;
    }

    districtAngles.forEach((degrees, index) => {
      const group = new THREE.Group();
      tree.add(group);
      const angle = degrees * Math.PI / 180;
      const direction = new THREE.Vector3(Math.cos(angle) * 0.48, 1.05, Math.sin(angle) * 0.44);
      const start = [0.02, 3.15 + (index % 3) * 0.3, 0];
      growBranch(group, start, direction, 1.62, 0.18, 2, seeded(20261221 + index * 37));
      const nodePosition = [
        Math.cos(angle) * 1.38,
        4.45 + (index % 3) * 0.22,
        Math.sin(angle) * 1.08
      ];
      const node = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 2), gold.clone());
      node.position.set(...nodePosition);
      node.material.userData.arborDistrictNode = true;
      node.castShadow = true;
      group.add(node);
      districtGroups.push(group);
    });

    // Fourteen primary roots and secondary rootlets radiate from the root flare.
    for (let i = 0; i < 14; i++) {
      const angle = Math.PI * 2 * i / 14;
      const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const reach = 1.65 + (i % 4) * 0.16;
      const p1 = direction.clone().multiplyScalar(0.78).add(new THREE.Vector3(0, 0.2, 0));
      const p2 = direction.clone().multiplyScalar(reach).add(new THREE.Vector3(0, 0.025, 0));
      const side = new THREE.Vector3(-direction.z, 0, direction.x).multiplyScalar(i % 2 ? 0.22 : -0.22);
      const fork = p1.clone().addScaledVector(direction, 0.58).add(side);
      const tip = p2.clone().addScaledVector(side, 1.35);
      taperedCurve(tree, [[0, 0.52, 0], p1.toArray(), p2.toArray()],
        0.19, 0.014, bark, 10, 18);
      taperedCurve(tree, [fork.toArray(), tip.toArray()],
        0.058, 0.008, barkLight, 8, 11);
    }

    // Five fine golden root pathways visually connect the root flare with the
    // shared foundations described in the product model. They are a metaphor,
    // not live data channels or permission-bearing connections.
    const rootTrace = new THREE.MeshStandardMaterial({
      color: 0xd9bd78, metalness: 0.58, roughness: 0.34,
      emissive: 0x6b4e1b, emissiveIntensity: 0.22,
      transparent: true, opacity: 0.78, depthWrite: false
    });
    const rootNodeMaterial = new THREE.MeshStandardMaterial({
      color: 0xe7cf91, metalness: 0.48, roughness: 0.3,
      emissive: 0x8a6428, emissiveIntensity: 0.32
    });
    const rootDirections = [18, 90, 162, 234, 306];
    rootDirections.forEach((degrees, index) => {
      const angle = degrees * Math.PI / 180;
      const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const lateral = new THREE.Vector3(-direction.z, 0, direction.x);
      const reach = 1.72 + (index % 2) * 0.24;
      const shoulder = direction.clone().multiplyScalar(0.72).add(new THREE.Vector3(0, 0.17, 0));
      const mid = direction.clone().multiplyScalar(1.2).addScaledVector(lateral, index % 2 ? 0.12 : -0.12);
      mid.y = 0.085;
      const tip = direction.clone().multiplyScalar(reach);
      tip.y = 0.035;
      taperedCurve(tree, [[0, 0.3, 0], shoulder.toArray(), mid.toArray(), tip.toArray()],
        0.052, 0.009, rootTrace, 7, 22);
      const junction = mid.clone().addScaledVector(lateral, index % 2 ? -0.34 : 0.34);
      const forkTip = direction.clone().multiplyScalar(reach * 0.82).addScaledVector(lateral, index % 2 ? -0.52 : 0.52);
      forkTip.y = 0.028;
      taperedCurve(tree, [mid.toArray(), junction.toArray(), forkTip.toArray()],
        0.022, 0.0045, rootTrace, 6, 14);
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), rootNodeMaterial);
      node.position.copy(mid);
      tree.add(node);
    });

    // Layered canopy masses provide depth; individual instanced leaves add botanical detail.
    const canopyLobes = [
      [0, 5.58, 0, 1.42, 1.06, 1.06],
      [-0.78, 5.2, 0.08, 1.16, 0.96, 0.92],
      [0.8, 5.22, 0.04, 1.16, 0.96, 0.94],
      [0, 5.12, -0.62, 1.16, 0.92, 0.96],
      [0, 5.16, 0.64, 1.16, 0.92, 0.96],
      [-0.55, 6.22, 0.04, 0.98, 0.86, 0.86],
      [0.58, 6.24, 0.02, 0.98, 0.86, 0.86],
      [0, 6.82, 0, 0.82, 0.74, 0.76]
    ];
    const canopyMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x245c3c, roughness: 0.94 }),
      new THREE.MeshStandardMaterial({ color: 0x286b43, roughness: 0.92 }),
      new THREE.MeshStandardMaterial({ color: 0x31764a, roughness: 0.9 })
    ];
    canopyLobes.forEach(([x, y, z, sx, sy, sz], index) => {
      const lobe = new THREE.Mesh(
        new THREE.SphereGeometry(1, 32, 24),
        canopyMaterials[index % canopyMaterials.length]
      );
      lobe.position.set(x, y, z);
      lobe.scale.set(sx, sy, sz);
      lobe.castShadow = true;
      tree.add(lobe);
    });

    const leafGeometry = makeLeafGeometry();
    const leafCount = 3600;
    const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, leafCount);
    const dummy = new THREE.Object3D();
    const leafColors = [0x78a95e, 0x639b52, 0x4c8748, 0x91b96b, 0x3d7442];
    for (let i = 0; i < leafCount; i++) {
      const lobe = canopyLobes[i % canopyLobes.length];
      const spread = 0.94 + random() * 0.14;
      const theta = random() * Math.PI * 2;
      const vertical = (random() * 2 - 1);
      const radial = Math.sqrt(Math.max(0, 1 - vertical * vertical));
      const position = new THREE.Vector3(
        lobe[0] + Math.cos(theta) * radial * lobe[3] * spread,
        lobe[1] + vertical * lobe[4] * spread,
        lobe[2] + Math.sin(theta) * radial * lobe[5] * spread
      );
      const direction = new THREE.Vector3(
        (random() - 0.5) * 0.9,
        0.35 + random() * 0.95,
        (random() - 0.5) * 0.9
      ).normalize();
      dummy.position.copy(position);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      dummy.rotateY(random() * Math.PI * 2);
      const size = 0.34 + random() * 0.22;
      dummy.scale.set(size * 0.88, size * 1.08, size * 0.82);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      leaves.setColorAt(i, new THREE.Color(leafColors[Math.floor(random() * leafColors.length)]));
    }
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.castShadow = true;
    tree.add(leaves);

    // Restrained golden base ring anchors the roots without turning the tree into a logo.
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.45, 2.58, 0.12, 72),
      new THREE.MeshStandardMaterial({ color: 0x153b2e, roughness: 0.82, metalness: 0.12 })
    );
    plinth.position.y = -0.12;
    plinth.receiveShadow = true;
    tree.add(plinth);

    // Reveal WebGL only after successful scene construction; otherwise retain the SVG.
    fallback.style.visibility = "hidden";
    host.querySelectorAll(".arbor-branch").forEach(node => { node.style.display = "none"; });
    host.dataset.arbor3d = "ready";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); }, { threshold: 0.05 })
      : null;
    observer?.observe(host);

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    // If mobile Safari or another browser loses its WebGL context, restore the
    // accessible SVG immediately instead of leaving an empty visual panel.
    renderer.domElement.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      renderer.domElement.remove();
      fallback.style.visibility = "visible";
      host.dataset.arbor3d = "fallback";
    }, { once: true });

    // Release observers and GPU resources when the visitor leaves this page.
    window.addEventListener("pagehide", () => {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      observer?.disconnect();
      renderer.dispose();
    }, { once: true });

    let pointerX = 0;
    let pointerY = 0;
    host.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const rect = host.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.14;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 0.07;
    }, { passive: true });
    host.addEventListener("pointerleave", () => { pointerX = 0; pointerY = 0; }, { passive: true });

    document.querySelectorAll("[data-arbor-district]").forEach((button, index) => {
      button.addEventListener("click", () => {
        districtGroups.forEach((group, groupIndex) => {
          const selected = groupIndex === index;
          group.children.forEach(mesh => {
            if (mesh.material?.userData?.arborDistrictNode) {
              mesh.material.emissiveIntensity = selected ? 1.45 : 0.35;
            }
          });
          group.scale.setScalar(selected ? 1.035 : 1);
        });
      });
    });

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      if (!visible) return;
      const time = clock.getElapsedTime();
      if (!reducedMotion.matches) {
        tree.rotation.y += (pointerX + Math.sin(time * 0.2) * 0.012 - tree.rotation.y) * 0.022;
        tree.rotation.x += (pointerY - tree.rotation.x) * 0.022;
        leaves.rotation.z = Math.sin(time * 0.42) * 0.004;
      }
      renderer.render(scene, camera);
    });
    reducedMotion.addEventListener?.("change", event => {
      if (event.matches) {
        tree.rotation.set(0, 0, 0);
        leaves.rotation.set(0, 0, 0);
        pointerX = 0;
        pointerY = 0;
      }
    });
  } catch (error) {
    renderer?.dispose();
    host?.querySelector("canvas")?.remove();
    if (fallback) fallback.style.visibility = "visible";
    console.warn("ARBOR 3D enhancement unavailable; SVG fallback remains active.", error);
  }
})();
