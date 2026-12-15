// Exports every scroll step of the live scene (geometry + camera + sun + lit rooms) for photo-real rendering in Blender.
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const OUT = process.argv[2];
const only = process.argv[3]?.split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' });
p.on('pageerror', (e) => console.warn('pageerror', e.message));
await p.goto('http://localhost:5178/?export', { waitUntil: 'networkidle' });
await p.waitForFunction(() => window.__modelReady && window.__three, null, { timeout: 60000 });
const steps = await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-step]')].map((e) => e.dataset.step))]);
for (const step of steps) {
  if (only && !only.includes(step)) continue;
  await p.evaluate((s) => { const el = document.querySelector(`[data-step="${s}"]`); scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.25); }, step);
  await p.waitForTimeout(700);
  if (step === 't1115') await p.evaluate(() => window.__three.setLook(316, 'alert')); // the exception, before Manas fixes it
  await p.waitForTimeout(300);
  const res = await p.evaluate(async (step) => {
    const { THREE, scene, camera, sun, core, rooms, live } = window.__three;
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const hidden = [], stripped = [];
    scene.traverse((o) => {
      const w = o.geometry?.parameters?.width;
      const isSky = o.material?.isShaderMaterial;
      const isCar = o.isInstancedMesh && (w === 0.86 || w === 0.76);
      if ((isSky || isCar) && o.visible) { o.visible = false; hidden.push(o); }
      if (o.geometry?.attributes.glow) { stripped.push([o.geometry, o.geometry.attributes.glow]); o.geometry.deleteAttribute('glow'); } // per-instance data, not per-vertex
    });
    const glb = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true });
    hidden.forEach((o) => (o.visible = true));
    stripped.forEach(([g, a]) => g.setAttribute('glow', a));
    const v = new THREE.Vector3();
    const lit = rooms.filter((r) => r.glow.r + r.glow.g + r.glow.b > 0.02).map((r) => {
      v.copy(r.local); if (r.group) v.y += r.group.position.y;
      return { n: r.n, c: v.toArray(), col: [r.glow.r, r.glow.g, r.glow.b] };
    });
    const bytes = new Uint8Array(glb); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    camera.updateMatrixWorld();
    return {
      glb: btoa(bin),
      meta: {
        step, camera: { matrix: camera.matrixWorld.elements, fov: camera.fov, aspect: camera.aspect, view: camera.view },
        sun: { pos: sun.position.toArray(), target: sun.target.position.toArray(), color: sun.color.toArray(), intensity: sun.intensity },
        sky: '#' + live.sky.getHexString(), sunI: live.sunI, lines: live.lines, explode: live.explode,
        core: core.getWorldPosition(v).toArray(), lit,
      },
    };
  }, step);
  writeFileSync(`${OUT}/${step}.glb`, Buffer.from(res.glb, 'base64'));
  writeFileSync(`${OUT}/${step}.json`, JSON.stringify(res.meta));
  console.warn(step, (res.glb.length * 0.75 / 1e6).toFixed(1) + ' MB', res.meta.lit.length + ' lit rooms');
}
await b.close();
