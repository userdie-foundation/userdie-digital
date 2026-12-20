/* ARBOR TREE — procedural WebGL scene.
 * Progressive enhancement: the existing SVG remains the fallback if WebGL/CDN is unavailable.
 * Geometry follows the established ARBOR identity: sculptural trunk, exposed roots,
 * six district limbs, layered emerald canopy and restrained gold connection nodes.
 */
(async () => {
  const host = document.querySelector(".arbor-tree");
  const fallback = host?.querySelector(".arbor-tree-art");
  if (!host || !fallback || !("WebGLRenderingContext" in window)) return;

  try {
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    camera.position.set(9.5, 7.7, 12.5);
    camera.lookAt(0, 4.0, 0);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-hidden", "true");
    Object.assign(renderer.domElement.style, {
      position: "absolute", inset: "0", width: "100%", height: "100%",
      display: "block", zIndex: "1", pointerEvents: "none"
    });
    host.append(renderer.domElement);

    const tree = new THREE.Group();
    scene.add(tree);

    scene.add(new THREE.HemisphereLight(0xdff0d4, 0x172d22, 2.0));
    const key = new THREE.DirectionalLight(0xffedc4, 3.0);
    key.position.set(5, 10, 7);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x72bd88, 1.65);
    fill.position.set(-7, 5, -4);
    scene.add(fill);
    const rim = new THREE.PointLight(0xd5b66c, 28, 15, 2);
    rim.position.set(0, 4.8, -4);
    scene.add(rim);

    const bark = new THREE.MeshStandardMaterial({ color: 0x765033, roughness: 0.88 });
    const barkLight = new THREE.MeshStandardMaterial({ color: 0xa47b4a, roughness: 0.82 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9bd78, metalness: 0.68, roughness: 0.3, emissive: 0x5b4319, emissiveIntensity: 0.35 });
    const greens = [
      new THREE.MeshStandardMaterial({ color: 0x174a32, roughness: 0.92 }),
      new THREE.MeshStandardMaterial({ color: 0x286b43, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x4b9258, roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: 0x8dbb72, roughness: 0.82 })
    ];

    const yAxis = new THREE.Vector3(0, 1, 0);
    function taperedSegment(parent, start, end, rBottom, rTop, material, radial = 9) {
      const a = new THREE.Vector3(...start);
      const b = new THREE.Vector3(...end);
      const delta = new THREE.Vector3().subVectors(b, a);
      const length = delta.length();
      if (length < 0.001) return null;
      const geometry = new THREE.CylinderGeometry(rTop, rBottom, length, radial, 1, false);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(yAxis, delta.normalize());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function sphere(parent, position, scale, material, detail = 1) {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), material);
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    }

    // Tapered, slightly twisting trunk.
    const trunk = [[0,0.08,0],[0.035,0.92,0],[-0.035,1.82,0.025],[0.055,2.78,0],[0.02,3.72,0.025],[0,4.65,0],[0.025,5.45,0]];
    for (let i = 0; i < trunk.length - 1; i++) {
      taperedSegment(tree, trunk[i], trunk[i + 1], 0.43 - i * 0.052, 0.38 - i * 0.052, i < 4 ? bark : barkLight, 14);
    }

    const districtGroups = [];
    const districtAngles = [25, 85, 145, 205, 265, 325];
    function growBranch(parent, start, direction, length, radius, depth, rng) {
      const d = direction.clone().normalize();
      const bend = new THREE.Vector3((rng() - 0.5) * 0.28, (rng() - 0.5) * 0.2, 0.12 + rng() * 0.18);
      const mid = new THREE.Vector3(...start).addScaledVector(d, length * 0.52).addScaledVector(bend, length * 0.34);
      const end = new THREE.Vector3(...start).addScaledVector(d, length).addScaledVector(bend, length);
      taperedSegment(parent, start, mid.toArray(), radius, radius * 0.74, bark, 9);
      taperedSegment(parent, mid.toArray(), end.toArray(), radius * 0.74, Math.max(0.018, radius * 0.28), depth < 2 ? barkLight : bark, 8);
      if (depth <= 0) {
        for (let i = 0; i < 4; i++) {
          const offset = new THREE.Vector3((rng() - 0.5) * 0.7, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.7);
          sphere(parent, end.clone().add(offset).toArray(), [0.22 + rng() * 0.12, 0.18 + rng() * 0.1, 0.2 + rng() * 0.1], greens[Math.floor(rng() * greens.length)], 1);
        }
        return end;
      }
      for (const side of [-1, 1]) {
        const child = d.clone().add(new THREE.Vector3(side * 0.48 + (rng() - 0.5) * 0.18, (rng() - 0.5) * 0.3, 0.15 + rng() * 0.25));
        growBranch(parent, end.toArray(), child, length * (0.55 + rng() * 0.12), radius * 0.62, depth - 1, rng);
      }
      if (depth === 1) {
        for (let i = 0; i < 3; i++) sphere(parent, end.clone().add(new THREE.Vector3((rng()-.5)*.65,(rng()-.5)*.45,(rng()-.5)*.65)).toArray(), [.25,.22,.24], greens[i % greens.length], 1);
      }
      return end;
    }

    function seeded(seed) {
      let value = seed >>> 0;
      return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
    }

    districtAngles.forEach((degrees, index) => {
      const group = new THREE.Group();
      tree.add(group);
      const angle = degrees * Math.PI / 180;
      const direction = new THREE.Vector3(Math.cos(angle) * 0.83, 0.68, Math.sin(angle) * 0.72);
      const start = [0.02, 2.85 + (index % 3) * 0.43, 0];
      growBranch(group, start, direction, 2.25, 0.18, 3, seeded(20261221 + index * 31));
      const nodePosition = [Math.cos(angle) * 0.68, 3.25 + (index % 3) * 0.43, Math.sin(angle) * 0.58];
      const districtGold = gold.clone();\n      districtGold.userData.arborDistrictNode = true;\n      sphere(group, nodePosition, [0.105,0.105,0.105], districtGold, 2);
      districtGroups.push(group);
    });

    // Fourteen exposed roots with visible taper and secondary rootlets.
    for (let i = 0; i < 14; i++) {
      const angle = Math.PI * 2 * i / 14;
      const d = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const p0 = [0, 0.55, 0];
      const p1 = d.clone().multiplyScalar(0.82).add(new THREE.Vector3(0,0.19,0)).toArray();
      const p2 = d.clone().multiplyScalar(1.75 + (i % 4) * 0.13).add(new THREE.Vector3(0,0.035,0)).toArray();
      taperedSegment(tree, p0, p1, 0.17, 0.105, barkLight, 9);
      taperedSegment(tree, p1, p2, 0.105, 0.012, bark, 8);
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(i % 2 ? 0.22 : -0.22);
      const q1 = new THREE.Vector3(...p1).addScaledVector(d, 0.48).add(side);
      const q2 = new THREE.Vector3(...p2).addScaledVector(d, 0.18).addScaledVector(side, 1.7);
      taperedSegment(tree, q1.toArray(), q2.toArray(), 0.048, 0.006, barkLight, 7);
    }

    // Layered crown: large organic masses plus fine foliage clusters.
    const crown = [
      [0,0,5.55,[1.35,1.05,1.12],2],
      [-1.12,0.02,5.08,[1.05,.9,.88],1],
      [1.12,.02,5.12,[1.06,.9,.9],2],
      [0,-.82,5.16,[.98,.88,.82],1],
      [0,.82,5.2,[.98,.88,.82],2],
      [-.7,.05,6.25,[.9,.78,.78],3],
      [.72,.05,6.3,[.9,.78,.78],2],
      [0,0,6.92,[.72,.68,.68],3]
    ];
    crown.forEach(([x,z,y,scale,colorIndex]) => sphere(tree,[x,y,z],scale,greens[colorIndex],2));
    const random = seeded(20261221);
    for (let i = 0; i < 56; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 0.55 + random() * 1.72;
      const y = 4.75 + random() * 2.4;
      const size = 0.14 + random() * 0.16;
      sphere(tree,[Math.cos(angle)*radius,y,Math.sin(angle)*radius*.72],[size*1.15,size*.88,size],greens[Math.floor(random()*4)],1);
    }

    // A low, understated forest plinth.
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.5,2.62,0.14,64), new THREE.MeshStandardMaterial({color:0x143a2d,roughness:.82,metalness:.12}));
    plinth.position.y = -0.1;
    plinth.receiveShadow = true;
    tree.add(plinth);

    // Keep the SVG and CSS branches as graceful fallback; reveal WebGL only after setup.
    fallback.style.visibility = "hidden";
    host.querySelectorAll(".arbor-branch").forEach(node => { node.style.display = "none"; });
    host.dataset.arbor3d = "ready";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); }, {threshold:0.05}) : null;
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

    let pointerX = 0;
    let pointerY = 0;
    host.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const rect = host.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.16;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 0.08;
    }, {passive:true});
    host.addEventListener("pointerleave", () => { pointerX = 0; pointerY = 0; }, {passive:true});

    document.querySelectorAll("[data-arbor-district]").forEach((button,index) => {
      button.addEventListener("click", () => {
        districtGroups.forEach((group,i) => {
          const selected = i === index;
          group.children.forEach(mesh => {
            if (mesh.material?.userData?.arborDistrictNode) mesh.material.emissiveIntensity = selected ? 1.35 : 0.35;
          });
          group.scale.setScalar(selected ? 1.035 : 1);
        });
      });
    });

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      if (!visible) return;
      const t = clock.getElapsedTime();
      if (!reducedMotion.matches) {
        tree.rotation.y += (pointerX + Math.sin(t * 0.22) * 0.018 - tree.rotation.y) * 0.025;
        tree.rotation.x += (pointerY - tree.rotation.x) * 0.025;
      }
      renderer.render(scene,camera);
    });
    reducedMotion.addEventListener?.("change", event => {
      if (event.matches) { tree.rotation.set(0,0,0); pointerX = 0; pointerY = 0; }
    });
  } catch (error) {
    // Keep the existing SVG scene visible when WebGL or the external module is unavailable.
    host?.querySelector("canvas")?.remove();\n    if (fallback) fallback.style.visibility = "visible";\n    console.warn("ARBOR 3D enhancement unavailable; SVG fallback remains active.", error);
  }
})();
