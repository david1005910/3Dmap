// 지점 표시(관광·상가·의료·버스): 화면 크기가 일정한 아이콘 스프라이트
import * as THREE from 'three';

const texCache = new Map();
function iconTexture(icon, color) {
  const key = `${icon}|${color}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(48, 44, 34, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
  g.beginPath(); g.moveTo(36, 74); g.lineTo(60, 74); g.lineTo(48, 94); g.closePath(); g.fillStyle = color; g.fill();
  g.font = '38px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (icon.length <= 2 && /[0-9A-Za-z]/.test(icon)) { g.fillStyle = '#fff'; g.font = 'bold 36px sans-serif'; }
  g.fillText(icon, 48, 46);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

export class PoiLayer {
  constructor(scene, kind) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = `poi-${kind}`;
    scene.add(this.group);
    this.items = [];
    this.enabled = null; // 카테고리 Set (null=전부)
  }
  /** list: 지점들, style(p) → { icon, color, cat } */
  set(list, style, heightAt, topAt) {
    this.clear();
    for (const p of list) {
      const s = style(p);
      if (!s) continue;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(s.icon, s.color), sizeAttenuation: false, depthTest: false, transparent: true }));
      sp.center.set(0.5, 0);
      sp.scale.set(0.034, 0.034, 1);
      const y = Math.max(heightAt(p.x, p.z), topAt?.(p) ?? -Infinity) + 1.5;
      sp.position.set(p.x, y, p.z);
      sp.renderOrder = 30;
      sp.userData.poi = p;
      sp.userData.cat = s.cat;
      sp.visible = !this.enabled || this.enabled.has(s.cat);
      this.group.add(sp);
      this.items.push(sp);
    }
  }
  setEnabled(set) {
    this.enabled = set;
    for (const sp of this.items) sp.visible = !set || set.has(sp.userData.cat);
  }
  setVisible(v) { this.group.visible = v; }
  counts() {
    const c = {};
    for (const sp of this.items) c[sp.userData.cat] = (c[sp.userData.cat] || 0) + 1;
    return c;
  }
  clear() {
    for (const sp of this.items) { sp.material.dispose(); sp.removeFromParent(); }
    this.items = [];
  }
}
