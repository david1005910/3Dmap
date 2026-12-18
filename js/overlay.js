// 3D 위치를 따라다니는 HTML 이름표(칠한 건물 번호, 핀 메모, 이름 풍선)
import * as THREE from 'three';

const v = new THREE.Vector3();

export class Overlay {
  constructor(container) {
    this.container = container;
    this.items = new Set();
  }
  /** el: HTMLElement, pos: THREE.Vector3 (계속 바뀌어도 된다) */
  add(el, pos, { anchor = 'bottom' } = {}) {
    el.classList.add('ov');
    el.dataset.anchor = anchor;
    this.container.append(el);
    const it = { el, pos, hidden: false };
    this.items.add(it);
    return it;
  }
  remove(it) { it.el.remove(); this.items.delete(it); }
  clear(filter = () => true) { for (const it of [...this.items]) if (filter(it)) this.remove(it); }
  update(camera, w, h) {
    for (const it of this.items) {
      if (it.hidden) { it.el.style.display = 'none'; continue; }
      v.copy(it.pos).project(camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { it.el.style.display = 'none'; continue; }
      it.el.style.display = '';
      it.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
      it.el.style.zIndex = String(1000 - Math.round(v.z * 500));
    }
  }
}
