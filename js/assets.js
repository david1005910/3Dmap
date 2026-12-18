// 지도 위에 놓는 3D 에셋: 종류 정의, 절차적 모델 생성, 배치·저장 관리
import * as THREE from 'three';

import { ASSET_TYPES } from './types.js';
export { ASSET_TYPES };

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const at = (o, x, y, z) => (o.position.set(x, y, z), o);

function textCanvas(text, { fg = '#fff', bg = null, font = 'bold 72px "Noto Sans KR", sans-serif', pad = 28 } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.width = Math.min(Math.max(w, 64), 2048);
  c.height = 120;
  ctx.font = font;
  if (bg) { ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(0, 0, c.width, c.height, 22); ctx.fill(); }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!bg) { ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(text, c.width / 2, c.height / 2 + 4); }
  ctx.fillText(text, c.width / 2, c.height / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { tex: t, aspect: c.width / c.height };
}

/** 기록(rec) → THREE.Group. 크기는 실제 미터 기준 */
function buildModel(rec) {
  const g = new THREE.Group();
  const c = rec.color || ASSET_TYPES[rec.type]?.color || '#cccccc';
  const H = rec.height;
  switch (rec.type) {
    case 'tree': {
      g.add(at(cyl(0.22, 0.32, 2.6, mat('#6b4a2b')), 0, 1.3, 0));
      g.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), mat(c, { flatShading: true })), 0, 4.0, 0));
      g.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), mat(c, { flatShading: true })), 0.8, 5.3, 0.4));
      break;
    }
    case 'pine': {
      g.add(at(cyl(0.2, 0.3, 2, mat('#5b3d22')), 0, 1, 0));
      [[2.4, 3, 2.6], [1.9, 2.6, 4.2], [1.3, 2.2, 5.7]].forEach(([r, h, y]) => g.add(at(new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), mat(c, { flatShading: true })), 0, y, 0)));
      break;
    }
    case 'car': {
      const body = mat(c, { metalness: 0.4, roughness: 0.4 });
      g.add(at(box(4.4, 0.9, 1.85, body), 0, 0.75, 0));
      g.add(at(box(2.3, 0.75, 1.65, body), -0.2, 1.55, 0));
      g.add(at(box(2.32, 0.5, 1.67, mat('#1c2630', { metalness: 0.6, roughness: 0.2 })), -0.2, 1.6, 0));
      const wm = mat('#111');
      for (const [x, z] of [[1.4, 0.85], [1.4, -0.85], [-1.4, 0.85], [-1.4, -0.85]]) {
        const w = cyl(0.36, 0.36, 0.28, wm, 14); w.rotation.x = Math.PI / 2; g.add(at(w, x, 0.36, z));
      }
      break;
    }
    case 'bus': {
      g.add(at(box(11, 2.6, 2.5, mat(c)), 0, 1.75, 0));
      g.add(at(box(10.4, 0.9, 2.52, mat('#1c2630', { metalness: 0.5, roughness: 0.25 })), 0.1, 2.25, 0));
      const wm = mat('#111');
      for (const [x, z] of [[3.6, 1.15], [3.6, -1.15], [-3.6, 1.15], [-3.6, -1.15]]) {
        const w = cyl(0.5, 0.5, 0.3, wm, 14); w.rotation.x = Math.PI / 2; g.add(at(w, x, 0.5, z));
      }
      break;
    }
    case 'person': {
      g.add(at(cyl(0.12, 0.14, 0.85, mat('#2b3440')), 0, 0.43, 0));
      g.add(at(cyl(0.2, 0.17, 0.65, mat(c)), 0, 1.18, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), mat('#f1c8a0')), 0, 1.68, 0));
      break;
    }
    case 'bench': {
      const wood = mat(c), iron = mat('#333');
      g.add(at(box(1.8, 0.08, 0.45, wood), 0, 0.45, 0));
      const back = at(box(1.8, 0.4, 0.06, wood), 0, 0.75, -0.22); back.rotation.x = -0.15; g.add(back);
      for (const x of [-0.8, 0.8]) g.add(at(box(0.06, 0.45, 0.45, iron), x, 0.22, 0));
      break;
    }
    case 'lamp': {
      const m = mat(c, { metalness: 0.6, roughness: 0.4 });
      g.add(at(cyl(0.08, 0.12, 6, m), 0, 3, 0));
      g.add(at(box(1.2, 0.08, 0.08, m), 0.55, 5.95, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffd77a', emissiveIntensity: 2 })), 1.1, 5.8, 0));
      break;
    }
    case 'house': {
      const h = H ?? 5;
      g.add(at(box(8, h, 7, mat(c)), 0, h / 2, 0));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3, 4), mat('#a8452f', { flatShading: true }));
      roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.88);
      g.add(at(roof, 0, h + 1.5, 0));
      g.add(at(box(1.2, 2.1, 0.1, mat('#5a3b22')), 0, 1.05, 3.52));
      break;
    }
    case 'building': {
      const h = H ?? 40;
      g.add(at(box(18, h, 18, mat(c, { metalness: 0.35, roughness: 0.3 })), 0, h / 2, 0));
      const floors = Math.max(1, Math.floor(h / 3.5));
      const band = mat('#dfe6ea');
      for (let i = 1; i < floors; i += 2) g.add(at(box(18.2, 0.35, 18.2, band), 0, i * 3.5, 0));
      g.add(at(box(6, 2.5, 6, mat('#8a9399')), 0, h + 1.25, 0));
      break;
    }
    case 'tower': {
      const h = H ?? 80;
      const m = mat(c, { metalness: 0.3, roughness: 0.5 });
      g.add(at(cyl(2.2, 4, h * 0.82, m, 16), 0, h * 0.41, 0));
      g.add(at(cyl(6, 5, h * 0.06, mat('#6e8ea8', { metalness: 0.5, roughness: 0.2 }), 20), 0, h * 0.85, 0));
      g.add(at(cyl(0.3, 0.6, h * 0.14, m, 8), 0, h * 0.95, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff3b3b', emissive: '#ff2020', emissiveIntensity: 1.5 })), 0, h * 1.02, 0));
      break;
    }
    case 'crane': {
      const h = H ?? 45;
      const m = mat(c, { metalness: 0.4, roughness: 0.5 });
      g.add(at(box(2, h, 2, m), 0, h / 2, 0));
      g.add(at(box(40, 1.4, 1.4, m), 12, h + 0.7, 0));
      g.add(at(box(6, 3, 3, mat('#555')), -9, h - 0.8, 0));
      g.add(at(box(3, 2.4, 2.4, mat('#334')), 0, h - 2, 0));
      g.add(at(cyl(0.05, 0.05, h * 0.5, mat('#222'), 4), 26, h * 0.75, 0));
      break;
    }
    case 'flag': {
      g.add(at(cyl(0.06, 0.08, 8, mat('#ddd', { metalness: 0.7, roughness: 0.3 })), 0, 4, 0));
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6, 8, 4), mat(c, { side: THREE.DoubleSide }));
      const p = cloth.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 1.2) * 2.2) * 0.15);
      cloth.geometry.computeVertexNormals();
      g.add(at(cloth, 1.25, 7.1, 0));
      break;
    }
    case 'sign': {
      const txt = rec.text || '안내';
      const { tex, aspect } = textCanvas(txt, { fg: '#fff', bg: c });
      const w = Math.min(Math.max(1.6 * aspect, 2), 14);
      g.add(at(cyl(0.07, 0.07, 3, mat('#777')), -w / 2 + 0.2, 1.5, 0));
      g.add(at(cyl(0.07, 0.07, 3, mat('#777')), w / 2 - 0.2, 1.5, 0));
      const board = box(w, 1.6, 0.12, mat(c));
      g.add(at(board, 0, 3, 0));
      for (const s of [1, -1]) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
        if (s < 0) face.rotation.y = Math.PI;
        g.add(at(face, 0, 3, 0.065 * s));
      }
      break;
    }
    case 'label': {
      const txt = rec.text || '라벨';
      const { tex, aspect } = textCanvas(txt, { fg: c });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
      const hgt = 7;
      sp.scale.set(hgt * aspect, hgt, 1);
      sp.position.y = 16;
      sp.renderOrder = 10;
      g.add(sp);
      g.add(at(cyl(0.08, 0.08, 12, mat('#ffffff', { transparent: true, opacity: 0.6 }), 6), 0, 6, 0));
      break;
    }
    case 'cone': {
      g.add(at(box(0.5, 0.05, 0.5, mat('#222')), 0, 0.025, 0));
      g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 16), mat(c)), 0, 0.42, 0));
      g.add(at(cyl(0.12, 0.155, 0.12, mat('#fff'), 16), 0, 0.45, 0));
      break;
    }
    case 'balloon': {
      const s = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 16), mat(c, { roughness: 0.35 }));
      s.scale.y = 1.15;
      g.add(at(s, 0, 2.5, 0));
      g.add(at(cyl(0.02, 0.02, 25, mat('#eee'), 4), 0, -12.5, 0));
      break;
    }
    case 'fountain': {
      g.add(at(cyl(4, 4.3, 0.7, mat('#bdb7aa'), 28), 0, 0.35, 0));
      g.add(at(cyl(3.6, 3.6, 0.1, mat(c, { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }), 28), 0, 0.62, 0));
      g.add(at(cyl(0.5, 0.7, 1.6, mat('#bdb7aa'), 12), 0, 1.2, 0));
      g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 14, 1, true), mat('#d8f0ff', { transparent: true, opacity: 0.55 })), 0, 2.9, 0));
      break;
    }
    case 'pin':
    default: {
      const m = mat(c, { roughness: 0.4 });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5, 20), m);
      tip.rotation.x = Math.PI;
      g.add(at(tip, 0, 2.5, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(2, 20, 14), m), 0, 5.6, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), mat('#fff')), 0, 5.6, 1.4));
      break;
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

const STORE_KEY = 'rea3d.assets.v1';

export class AssetManager {
  constructor(group) {
    this.group = group;
    this.records = [];
    this.objects = new Map(); // id → Object3D
    this.nextId = 1;
    this.frame = null;
    this.heightAt = () => 0;
    this.onChange = () => {};
    this.load();
  }

  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      if (Array.isArray(saved)) {
        this.records = saved.filter((r) => r && ASSET_TYPES[r.type]);
        this.nextId = this.records.reduce((m, r) => Math.max(m, r.id), 0) + 1;
      }
    } catch { this.records = []; }
  }
  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.records)); } catch {}
    this.onChange();
  }

  label(rec) {
    const t = ASSET_TYPES[rec.type];
    return `${t.name}${rec.text ? ` “${rec.text}”` : ''} #${rec.id}`;
  }

  /** 새 지역(frame)이 만들어지면 모든 에셋을 다시 놓는다 */
  setFrame(frame, heightAt) {
    this.frame = frame;
    this.heightAt = heightAt;
    for (const o of this.objects.values()) this.disposeObject(o);
    this.objects.clear();
    for (const r of this.records) this.spawn(r);
    this.onChange();
  }

  spawn(rec) {
    if (!this.frame) return null;
    const p = this.frame.toLocal(rec.lon, rec.lat);
    if (!this.frame.contains(p.x, p.z, 50)) return null; // 영역 밖은 그리지 않는다(기록은 남김)
    const o = buildModel(rec);
    o.userData.assetId = rec.id;
    o.name = this.label(rec);
    this.place(o, rec, p);
    this.group.add(o);
    this.objects.set(rec.id, o);
    return o;
  }

  place(o, rec, p = this.frame.toLocal(rec.lon, rec.lat)) {
    const s = rec.scale ?? 1;
    o.position.set(p.x, this.heightAt(p.x, p.z) + (rec.alt ?? 0), p.z);
    o.rotation.set(0, ((rec.rot ?? 0) * Math.PI) / 180, 0);
    o.scale.setScalar(s);
  }

  rebuild(rec) {
    const old = this.objects.get(rec.id);
    if (old) { this.disposeObject(old); this.objects.delete(rec.id); }
    return this.spawn(rec);
  }

  disposeObject(o) {
    o.removeFromParent();
    o.traverse((c) => {
      c.geometry?.dispose();
      const ms = Array.isArray(c.material) ? c.material : c.material ? [c.material] : [];
      ms.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
  }

  /** 에셋 추가. pos: {x, z, alt} 지역 좌표 */
  add({ type, color, scale, height, text, rot }, pos) {
    const t = ASSET_TYPES[type];
    if (!t) throw new Error(`알 수 없는 에셋 종류: ${type}`);
    const ll = this.frame.toLonLat(pos.x, pos.z);
    const defaultAlt = type === 'balloon' ? 25 : 0;
    const rec = {
      id: this.nextId++, type,
      color: color || null,
      scale: scale ?? 1,
      height: height ?? null,
      text: text || null,
      lon: ll.lon, lat: ll.lat,
      alt: (pos.alt ?? 0) + defaultAlt,
      rot: rot ?? (['tree', 'pine', 'person', 'car', 'bus', 'cone'].includes(type) ? Math.round(Math.random() * 360) : 0),
    };
    this.records.push(rec);
    this.spawn(rec);
    return rec;
  }

  remove(ids) {
    const set = new Set(ids);
    for (const id of set) {
      const o = this.objects.get(id);
      if (o) { this.disposeObject(o); this.objects.delete(id); }
    }
    this.records = this.records.filter((r) => !set.has(r.id));
    this.save();
  }

  get(id) { return this.records.find((r) => r.id === id); }

  update(id, patch, rebuildModel = false) {
    const rec = this.get(id);
    if (!rec) return;
    Object.assign(rec, patch);
    const o = this.objects.get(id);
    if (rebuildModel || !o) this.rebuild(rec);
    else this.place(o, rec);
    this.save();
  }

  /** 개체를 끌어 옮긴 뒤 기록을 맞춘다 */
  syncFromObject(id) {
    const o = this.objects.get(id), rec = this.get(id);
    if (!o || !rec) return;
    const ll = this.frame.toLonLat(o.position.x, o.position.z);
    rec.lon = ll.lon; rec.lat = ll.lat;
    o.position.y = this.heightAt(o.position.x, o.position.z) + (rec.alt ?? 0);
    this.save();
  }

  /** 대상 해석: 'last' | 'selected' | 'all' | 종류 | '#id' */
  resolve(target, selectedId, count) {
    const visible = this.records;
    let list = [];
    if (!target || target === 'last') list = visible.length ? [visible[visible.length - 1]] : [];
    else if (target === 'selected') list = selectedId ? visible.filter((r) => r.id === selectedId) : [];
    else if (target === 'all') list = [...visible];
    else if (/^#?\d+$/.test(target)) list = visible.filter((r) => r.id === Number(target.replace('#', '')));
    else if (ASSET_TYPES[target]) list = visible.filter((r) => r.type === target);
    if (count && count > 0 && list.length > count) list = list.slice(-count);
    return list;
  }

  summary() {
    const counts = {};
    for (const r of this.records) counts[r.type] = (counts[r.type] || 0) + 1;
    return counts;
  }
}
