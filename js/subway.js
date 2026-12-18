// 지하철 노선: 지면 위에 노선 색 선 (지하 구간이라 점선, 지상 철도는 실선)
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';

export class SubwayLines {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'subway-lines';
    this.group.visible = false;
    scene.add(this.group);
    this.mats = [];
    this.res = new THREE.Vector2(1, 1);
  }
  set(lines, frame, heightAt) {
    this.clear();
    lines.forEach((l, li) => {
      const under = l.route === 'subway';
      const mat = new LineMaterial({ color: new THREE.Color(l.color).getHex(), linewidth: under ? 4 : 5, dashed: under, dashSize: 14, gapSize: 7, transparent: true, opacity: 0.9, depthTest: true });
      mat.resolution.copy(this.res);
      this.mats.push(mat);
      for (const path of l.paths) {
        const pos = [];
        let prev = null;
        for (const [lon, lat] of path) {
          const p = frame.toLocal(lon, lat);
          // 긴 구간은 잘게 나눠 지형을 따라가게
          if (prev) {
            const d = Math.hypot(p.x - prev.x, p.z - prev.z), n = Math.ceil(d / 12);
            for (let i = 1; i < n; i++) { const x = prev.x + (p.x - prev.x) * i / n, z = prev.z + (p.z - prev.z) * i / n; pos.push(x, heightAt(x, z) + 2.5 + li * 0.3, z); }
          }
          pos.push(p.x, heightAt(p.x, p.z) + 2.5 + li * 0.3, p.z);
          prev = p;
        }
        if (pos.length < 6) continue;
        const g = new LineGeometry();
        g.setPositions(pos);
        const line = new Line2(g, mat);
        line.computeLineDistances();
        line.renderOrder = 20;
        line.userData.subwayLine = l.label;
        this.group.add(line);
      }
    });
  }
  resize(w, h) { this.res.set(w, h); for (const m of this.mats) m.resolution.set(w, h); }
  setVisible(v) { this.group.visible = v; }
  clear() {
    for (const o of [...this.group.children]) { o.geometry.dispose(); o.removeFromParent(); }
    for (const m of this.mats) m.dispose();
    this.mats = [];
  }
}
