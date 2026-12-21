// Procedural GLB pipeline: models the Redquill quill in Three.js primitives
// and exports a binary GLB (public/models/quill.glb) for useGLTF at runtime.
// Run: node scripts/make-glb.mjs   (regenerates the asset deterministically)
import { writeFileSync, mkdirSync } from 'node:fs';

// Minimal FileReader polyfill (GLTFExporter expects the browser API).
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((ab) => {
      this.result = ab;
      if (this.onload) this.onload();
      if (this.onloadend) this.onloadend();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((ab) => {
      this.result = 'data:application/octet-stream;base64,' + Buffer.from(ab).toString('base64');
      if (this.onload) this.onload();
      if (this.onloadend) this.onloadend();
    });
  }
};
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const quill = new THREE.Group();
quill.name = 'Quill';

const cream = new THREE.MeshStandardMaterial({ name: 'feather', color: 0xf6ecd8, roughness: 0.85, metalness: 0 });
const shaftMat = new THREE.MeshStandardMaterial({ name: 'shaft', color: 0xdcc79f, roughness: 0.6, metalness: 0 });
const nibMat = new THREE.MeshStandardMaterial({ name: 'nib', color: 0xff4633, roughness: 0.4, metalness: 0.1, emissive: 0x5c0d05, emissiveIntensity: 0.6 });

// shaft: tapered cylinder running the full length
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 2.6, 10), shaftMat);
shaft.name = 'Shaft';
shaft.position.y = -0.3;
quill.add(shaft);

// main vane: flattened elongated ellipsoid
const vane = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), cream);
vane.name = 'VaneMain';
vane.scale.set(0.34, 2.9, 0.09);
vane.position.y = 0.78;
quill.add(vane);

// secondary vane, angled for a layered feather read
const vane2 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), cream);
vane2.name = 'VaneInner';
vane2.scale.set(0.24, 2.2, 0.07);
vane2.position.set(0.14, 0.62, 0.015);
vane2.rotation.z = 0.16;
quill.add(vane2);

// nib: red-dipped cone at the shaft tip
const nib = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 12), nibMat);
nib.name = 'Nib';
nib.rotation.x = Math.PI;
nib.position.y = -1.68;
quill.add(nib);

const exporter = new GLTFExporter();
const out = await exporter.parseAsync(quill, { binary: true, trs: true });
mkdirSync('public/models', { recursive: true });
writeFileSync('public/models/quill.glb', Buffer.from(out));
console.log(`Wrote public/models/quill.glb (${(out.byteLength / 1024).toFixed(1)} KB)`);
