// 핀 메모: 지도를 두 번 눌러 꽂고, 풍선 글을 바로 고친다. 오른쪽 클릭으로 색·크기·지우기. 브라우저에 저장.
import * as THREE from 'three';

const KEY = 'rea3d.memos.v1';
export const MEMO_LIMIT = 50;
export const MEMO_COLORS = ['#FFF1A6', '#FFCBA4', '#F9B9D2', '#D5BDF4', '#AFCBF5', '#A8E3D8', '#BFE6B0', '#FFFFFF'];

export class Memos {
  constructor(overlay, { onContext, onChange, placeholder }) {
    this.overlay = overlay;
    this.onContext = onContext;
    this.onChange = onChange || (() => {});
    this.placeholder = placeholder;
    this.list = [];
    this.items = new Map();
    this.visible = true;
    try { this.list = JSON.parse(localStorage.getItem(KEY) || '[]').filter((m) => Number.isFinite(m.lon)); } catch { this.list = []; }
    this.nextId = this.list.reduce((a, m) => Math.max(a, m.id), 0) + 1;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.list)); } catch {} this.onChange(); }

  setFrame(frame, heightAt) {
    this.frame = frame; this.heightAt = heightAt;
    for (const it of this.items.values()) this.overlay.remove(it);
    this.items.clear();
    for (const m of this.list) this.spawn(m);
  }
  spawn(m) {
    const q = this.frame.toLocal(m.lon, m.lat);
    if (!this.frame.contains(q.x, q.z, 20)) return;
    const el = document.createElement('div');
    el.className = `memo size-${m.size || 'normal'}`;
    el.style.setProperty('--mc', m.color || MEMO_COLORS[0]);
    el.innerHTML = '<div class="memo-bubble" spellcheck="false"></div><i class="memo-pin"></i>';
    const bubble = el.querySelector('.memo-bubble');
    bubble.textContent = m.text || '';
    bubble.dataset.ph = this.placeholder();
    bubble.addEventListener('click', (e) => { e.stopPropagation(); this.edit(m.id); });
    bubble.addEventListener('blur', () => {
      bubble.contentEditable = 'false';
      m.text = bubble.textContent.trim().slice(0, 300);
      this.save();
    });
    bubble.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); bubble.blur(); } if (e.key === 'Escape') bubble.blur(); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); this.onContext(m, e); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('dblclick', (e) => e.stopPropagation());
    const pos = new THREE.Vector3(q.x, this.heightAt(q.x, q.z) + (m.alt || 0), q.z);
    const it = this.overlay.add(el, pos);
    it.hidden = !this.visible;
    it.memoId = m.id;
    this.items.set(m.id, it);
  }
  add(x, z, alt) {
    if (this.list.length >= MEMO_LIMIT) return null;
    const ll = this.frame.toLonLat(x, z);
    const last = this.list[this.list.length - 1];
    const m = { id: this.nextId++, lon: ll.lon, lat: ll.lat, alt: alt || 0, text: '', color: last?.color || MEMO_COLORS[0], size: last?.size || 'normal' };
    this.list.push(m);
    this.spawn(m);
    this.save();
    this.edit(m.id);
    return m;
  }
  edit(id) {
    const it = this.items.get(id);
    if (!it) return;
    const b = it.el.querySelector('.memo-bubble');
    b.contentEditable = 'true';
    b.focus();
    const r = document.createRange(); r.selectNodeContents(b); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  setStyle(id, { color, size }) {
    const m = this.list.find((x) => x.id === id);
    if (!m) return;
    if (color) m.color = color;
    if (size) m.size = size;
    const it = this.items.get(id);
    if (it) { it.el.style.setProperty('--mc', m.color); it.el.className = `memo size-${m.size}`; }
    this.save();
  }
  applyAll(from) {
    for (const m of this.list) this.setStyle(m.id, { color: from.color, size: from.size });
  }
  remove(id) {
    const it = this.items.get(id);
    if (it) { this.overlay.remove(it); this.items.delete(id); }
    this.list = this.list.filter((m) => m.id !== id);
    this.save();
  }
  removeAll() { for (const m of [...this.list]) this.remove(m.id); }
  setVisible(v) { this.visible = v; for (const it of this.items.values()) it.hidden = !v; }
}
