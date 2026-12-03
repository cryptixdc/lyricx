/* LYRICX 3D Universe — Three.js WebGL stage (holographic sphere, rings, cubes, particle field) with Canvas 3D fallback */
(function () {
  'use strict';
  var canvas = document.getElementById('scene3d');
  if (!canvas) return;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', function (e) {
    pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  }, { passive: true });

  function getScrollRatio() {
    var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(1, Math.max(0, (window.scrollY || 0) / max));
  }

  function startThreeScene(THREE) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(52, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 100);
    camera.position.set(0, 0.35, 9.2);

    // Dynamic Multicolor Lighting
    scene.add(new THREE.AmbientLight(0xd8c4ff, 0.6));
    var pLight1 = new THREE.PointLight(0x8b5cf6, 18, 28);
    pLight1.position.set(-5, 4, 5);
    scene.add(pLight1);
    var pLight2 = new THREE.PointLight(0x00c8ff, 18, 28);
    pLight2.position.set(5, -2, 5);
    scene.add(pLight2);
    var pLight3 = new THREE.PointLight(0xff3cac, 14, 24);
    pLight3.position.set(0, 5, -4);
    scene.add(pLight3);

    var group = new THREE.Group();
    scene.add(group);

    // Holographic Wireframe Sphere
    var sphereGeo = new THREE.IcosahedronGeometry(1.75, 2);
    var sphereMat = new THREE.MeshStandardMaterial({
      color: 0x00c8ff,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.45,
      wireframe: true,
      transparent: true,
      opacity: 0.36
    });
    var sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(2.3, 0.25, -1.6);
    group.add(sphere);

    // Rotating Neon Rings
    var ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.025, 16, 100),
      new THREE.MeshBasicMaterial({ color: 0xff3cac, transparent: true, opacity: 0.48 })
    );
    ring1.position.copy(sphere.position);
    ring1.rotation.set(1.1, 0.4, 0);
    group.add(ring1);

    var ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.95, 0.02, 16, 100),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.35 })
    );
    ring2.position.copy(sphere.position);
    ring2.rotation.set(-0.8, 0.6, 0.4);
    group.add(ring2);

    // Floating Glass Cubes
    var cubes = [];
    var cubeGeo = new THREE.BoxGeometry(0.52, 0.52, 0.52);
    var cubeSpecs = [
      { pos: [-4.2, 2.1, -1.8], color: 0x8b5cf6 },
      { pos: [-3.4, -2.0, -0.8], color: 0x00f5d4 },
      { pos: [4.5, -2.1, -2.0], color: 0xff8a00 },
      { pos: [0.4, 2.7, -2.8], color: 0xb6ff00 }
    ];
    cubeSpecs.forEach(function (spec, idx) {
      var mesh = new THREE.Mesh(cubeGeo, new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.3,
        wireframe: idx % 2 === 1,
        transparent: true,
        opacity: 0.45,
        roughness: 0.2,
        metalness: 0.7
      }));
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      group.add(mesh);
      cubes.push({ mesh: mesh, baseY: spec.pos[1], speed: 0.7 + idx * 0.25 });
    });

    // Neon Particle Field
    var pCount = 260;
    var positions = new Float32Array(pCount * 3);
    var colors = new Float32Array(pCount * 3);
    var palette = [
      new THREE.Color(0x8b5cf6),
      new THREE.Color(0x00c8ff),
      new THREE.Color(0xff3cac),
      new THREE.Color(0x00f5d4)
    ];
    for (var i = 0; i < pCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
      var c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    var partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    partGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var particles = new THREE.Points(partGeo, new THREE.PointsMaterial({
      size: 0.08,
      vertexColors: true,
      transparent: true,
      opacity: 0.78
    }));
    scene.add(particles);

    window.addEventListener('resize', function () {
      var w = window.innerWidth;
      var h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }, { passive: true });

    function animate(now) {
      var t = now * 0.001;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      var sc = getScrollRatio();

      sphere.rotation.y = t * 0.28 + sc * 2.2;
      sphere.rotation.x = t * 0.16;
      ring1.rotation.z = t * 0.34;
      ring2.rotation.z = -t * 0.24;

      cubes.forEach(function (item, idx) {
        item.mesh.rotation.x = t * 0.45 * item.speed;
        item.mesh.rotation.y = t * 0.55 * item.speed;
        item.mesh.position.y = item.baseY + Math.sin(t * item.speed + idx) * 0.35 + sc * (idx % 2 === 0 ? 1.2 : -1.0);
      });

      particles.rotation.y = t * 0.04 + pointer.x * 0.14;
      particles.rotation.x = pointer.y * 0.1 + sc * 0.4;

      group.rotation.y = pointer.x * 0.22;
      group.rotation.x = -pointer.y * 0.14;
      camera.position.y = 0.35 - sc * 1.4;

      renderer.render(scene, camera);
      if (!reduced) window.requestAnimationFrame(animate);
    }

    window.requestAnimationFrame(animate);
  }

  function startFallback2dScene() {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = 0, h = 0, dpr = 1;
    var pts = [];
    for (var i = 0; i < 110; i++) {
      pts.push({
        x: (Math.random() - 0.5) * 6,
        y: (Math.random() - 0.5) * 4,
        z: Math.random() * 4 - 2,
        c: ['#8B5CF6', '#00C8FF', '#FF3CAC', '#00F5D4'][i % 4]
      });
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize, { passive: true });
    resize();
    function tick(now) {
      var t = now * 0.0005;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      var sc = getScrollRatio();
      ctx.clearRect(0, 0, w, h);
      var fov = Math.min(w, h) * 0.6;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var ang = t + pointer.x * 0.4 + sc * 1.5;
        var x = p.x * Math.cos(ang) - p.z * Math.sin(ang);
        var z = p.x * Math.sin(ang) + p.z * Math.cos(ang);
        var denom = Math.max(0.8, 4.8 - z);
        var sx = w * 0.5 + (x * fov) / denom;
        var sy = h * 0.5 + (p.y * fov) / denom;
        ctx.fillStyle = p.c;
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.2, 2.8 * (1 - z / 5)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduced) window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }

  import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js')
    .then(function (THREE) { startThreeScene(THREE); })
    .catch(function () { startFallback2dScene(); });
})();
