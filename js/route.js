// 길찾기: 자동차(네이버 키 있으면 네이버, 없으면 OSRM) · 도보(OSRM foot). 지형 위에 굵은 선, A·B 끌어 옮기기.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { serverStatus } from './data.js';

function letterTexture(letter, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(48, 42, 32, 0, Math.PI * 2); g.fillStyle = color; g.fill();
  g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
  g.beginPath(); g.moveTo(34, 68); g.lineTo(62, 68); g.lineTo(48, 94); g.closePath(); g.fill();
  g.fillStyle = '#1d2b2a'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(letter, 48, 44);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class RouteTool {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.group.name = 'route';
    scene.add(this.group);
    this.points = { start: null, goal: null }; // {lon, lat}
    this.mode = 'drive';
    this.color = '#FF8FAB';
    this.width = 6;
    this.lines = [];
    this.result = null;
    this.markers = {};
    for (const [k, letter, color] of [['start', 'A', '#7FD1A0'], ['goal', 'B', '#F28DB2']]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTexture(letter, color), sizeAttenuation: false, depthTest: false }));
      sp.center.set(0.5, 0);
      sp.scale.set(0.05, 0.05, 1);
      sp.renderOrder = 40;
      sp.visible = false;
      sp.userData.routeMarker = k;
      this.group.add(sp);
      this.markers[k] = sp;
    }
  }

  setFrame(frame, heightAt) {
    this.frame = frame;
    this.heightAt = heightAt;
    this.redraw();
  }

  set(which, lonlat) {
    this.points[which] = lonlat;
    this.placeMarker(which);
  }
  placeMarker(which) {
    const m = this.markers[which], p = this.points[which];
    if (!p || !this.frame) { m.visible = false; return; }
    const q = this.frame.toLocal(p.lon, p.lat);
    m.visible = this.frame.contains(q.x, q.z, 5);
    m.position.set(q.x, this.heightAt(q.x, q.z) + 1, q.z);
  }
  swap() {
    [this.points.start, this.points.goal] = [this.points.goal, this.points.start];
    this.placeMarker('start'); this.placeMarker('goal');
  }

  async compute() {
    const { start, goal } = this.points;
    if (!start || !goal) return null;
    if (Math.hypot(start.lon - goal.lon, start.lat - goal.lat) < 1e-5) throw new Error('route.err.same');
    let res;
    const st = await serverStatus();
    if (this.mode === 'drive' && st.naverRoute) {
      const r = await fetch(`/api/route?start=${start.lon},${start.lat}&goal=${goal.lon},${goal.lat}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'route.err.generic');
      res = { coords: j.coords, distance: j.distance, duration: j.duration, toll: j.toll, source: 'naver' };
    } else {
      const base = this.mode === 'walk' ? 'https://routing.openstreetmap.de/routed-foot/route/v1/foot' : 'https://router.project-osrm.org/route/v1/driving';
      const r = await fetch(`${base}/${start.lon},${start.lat};${goal.lon},${goal.lat}?overview=full&geometries=geojson`);
      const j = await r.json();
      if (j.code === 'NoRoute') throw new Error('route.err.noRoute');
      if (j.code !== 'Ok' || !j.routes?.[0]) throw new Error(j.message || 'route.err.generic');
      const rt = j.routes[0];
      res = { coords: rt.geometry.coordinates, distance: rt.distance, duration: rt.duration, toll: null, source: this.mode === 'walk' ? 'osm-foot' : 'osrm' };
    }
    this.result = res;
    this.redraw();
    return res;
  }

  redraw() {
    for (const l of this.lines) { l.geometry.dispose(); l.material.dispose(); l.removeFromParent(); }
    this.lines = [];
    this.placeMarker('start'); this.placeMarker('goal');
    if (!this.result || !this.frame) return;
    // 영역 안 구간만, 5 m 간격으로 지형을 따라 그린다
    const segs = [];
    let cur = [];
    const pts = this.result.coords.map(([lon, lat]) => this.frame.toLocal(lon, lat));
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const inside = this.frame.contains(a.x, a.z);
      if (!inside) { if (cur.length > 1) segs.push(cur); cur = []; continue; }
      const b = pts[i + 1];
      cur.push(a);
      if (b && this.frame.contains(b.x, b.z)) {
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        for (let s = 5; s < d; s += 5) cur.push({ x: a.x + ((b.x - a.x) * s) / d, z: a.z + ((b.z - a.z) * s) / d });
      }
    }
    if (cur.length > 1) segs.push(cur);
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    for (const seg of segs) {
      const g = new LineGeometry();
      g.setPositions(seg.flatMap((p) => [p.x, this.heightAt(p.x, p.z) + 2, p.z]));
      const m = new LineMaterial({ color: this.color, linewidth: this.width, resolution: size, depthTest: false, transparent: true, opacity: 0.95 });
      const line = new Line2(g, m);
      line.computeLineDistances();
      line.renderOrder = 25;
      line.userData.routeLine = true;
      this.group.add(line);
      this.lines.push(line);
    }
  }

  setStyle({ color, width }) {
    if (color) this.color = color;
    if (width) this.width = width;
    for (const l of this.lines) { l.material.color.set(this.color); l.material.linewidth = this.width; }
  }
  resize(w, h) { for (const l of this.lines) l.material.resolution.set(w, h); }
  clear() {
    this.points = { start: null, goal: null };
    this.result = null;
    this.redraw();
  }
  pickables() { return [...this.lines, this.markers.start, this.markers.goal].filter((o) => o.visible !== false); }
}
