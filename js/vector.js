// OpenFreeMap(OpenMapTiles) 벡터 타일 z14 → 건물·지점(POI)·토지이용 + 건물 레이어(건물마다 색을 바꿀 수 있는 합친 메시)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { usageFromPoi, usageFromLanduse, classifyPoi, USAGE_BY_ID, paintColor } from './categories.js';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let tplPromise = null;
const getTemplate = () =>
  (tplPromise ??= fetch(TILEJSON).then((r) => r.json()).then((j) => {
    if (!j.tiles?.[0]) throw new Error('타일 주소를 받지 못했습니다');
    return j.tiles[0];
  }).catch((e) => { tplPromise = null; throw e; }));

const LANDUSE_KEEP = new Set(['residential', 'commercial', 'retail', 'industrial', 'school', 'university', 'college', 'kindergarten', 'hospital', 'military', 'railway', 'cemetery']);

export function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
const inPoly = (x, z, rings) => pointInRing(x, z, rings[0]) && !rings.slice(1).some((h) => pointInRing(x, z, h));

/** 영역 안 벡터 데이터 */
export async function loadVector(frame, signal) {
  const tpl = await getTemplate();
  const tr = frame.tileRange(14);
  const buildings = [], pois = [], landuse = [];
  const ringsOf = (geom) => {
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
    return polys.map((poly) => poly.map((ring) => {
      const pts = ring.map(([lon, lat]) => frame.toLocal(lon, lat));
      const a = pts[0], b = pts[pts.length - 1];
      if (pts.length > 1 && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6) pts.pop();
      return pts;
    }).filter((r) => r.length >= 3)).filter((r) => r.length);
  };
  const jobs = [];
  for (let ty = tr.ty1; ty <= tr.ty2; ty++)
    for (let tx = tr.tx1; tx <= tr.tx2; tx++)
      jobs.push((async () => {
        const url = tpl.replace('{z}', 14).replace('{x}', tx).replace('{y}', ty);
        const r = await fetch(url, { signal });
        if (!r.ok) return;
        const vt = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
        const gx1 = tx / tr.n, gx2 = (tx + 1) / tr.n, gy1 = ty / tr.n, gy2 = (ty + 1) / tr.n;
        const ownTile = (x, z) => {
          const gx = frame.gx0 + x / frame.k, gy = frame.gy0 + z / frame.k;
          return gx >= gx1 && gx < gx2 && gy >= gy1 && gy < gy2;
        };
        const B = vt.layers.building;
        for (let i = 0; B && i < B.length; i++) {
          const f = B.feature(i), p = f.properties;
          if (p.hide_3d === true || p.hide_3d === 'true') continue;
          const h = Number(p.render_height) || 8, mh = Number(p.render_min_height) || 0;
          for (const rings of ringsOf(f.toGeoJSON(tx, ty, 14).geometry)) {
            let cx = 0, cz = 0;
            for (const q of rings[0]) { cx += q.x; cz += q.z; }
            cx /= rings[0].length; cz /= rings[0].length;
            if (!frame.contains(cx, cz) || !ownTile(cx, cz)) continue;
            buildings.push({ rings, h: Math.max(h, mh + 1), mh, cx, cz, pois: [] });
          }
        }
        const P = vt.layers.poi;
        for (let i = 0; P && i < P.length; i++) {
          const f = P.feature(i), p = f.properties;
          const g = f.toGeoJSON(tx, ty, 14).geometry;
          if (g.type !== 'Point') continue;
          const [lon, lat] = g.coordinates;
          const q = frame.toLocal(lon, lat);
          if (!frame.contains(q.x, q.z) || !ownTile(q.x, q.z)) continue;
          const name = p['name:nonlatin'] || p.name || '';
          pois.push({
            id: `omt:${tx}/${ty}/${i}`, name, names: { ko: p['name:ko'] || name, en: p['name:en'] || p.name_en || p['name:latin'] || '', ja: p['name:ja'] || '', zh: p['name:zh'] || '' },
            cls: p.class, sub: p.subclass, x: q.x, z: q.z, lon, lat, layers: classifyPoi(p.class, p.subclass, name), source: 'osm',
          });
        }
        const LU = vt.layers.landuse;
        for (let i = 0; LU && i < LU.length; i++) {
          const f = LU.feature(i), cls = f.properties.class;
          if (!LANDUSE_KEEP.has(cls)) continue;
          for (const rings of ringsOf(f.toGeoJSON(tx, ty, 14).geometry)) landuse.push({ cls, rings });
        }
      })().catch((e) => { if (e.name === 'AbortError') throw e; console.warn('vector tile', e); }));
  await Promise.all(jobs);
  // 타일 도착 순서와 상관없이 같은 번호가 되도록 정렬 (공유 링크의 건물 번호가 안정되게)
  buildings.sort((a, b) => a.cz - b.cz || a.cx - b.cx);
  buildings.forEach((b, i) => { b.i = i; });
  const index = new GridIndex(buildings);
  for (const p of pois) {
    const bi = index.find(p.x, p.z);
    if (bi !== null) { p.building = bi; buildings[bi].pois.push(p); }
  }
  const BLDG_NAME = /(빌딩|타워|센터|호텔|플라자|사옥|청사|병원|학교|대학교?|교회|성당|아파트|오피스텔|스퀘어|백화점|은행|미술관|박물관|도서관|극장|회관|본점|본사|역|Tower|Building|Hotel|Center|Centre|Plaza|Museum)$/i;
  for (const b of buildings) {
    // 건물 이름: 건물다운 이름의 지점, 없으면 1층 가게 대신 핵심 시설 이름
    const named = b.pois.find((p) => p.name && BLDG_NAME.test(p.name.trim())) || b.pois.find((p) => p.name && ['lodging', 'hospital', 'school', 'college', 'museum', 'town_hall', 'place_of_worship', 'office', 'attraction', 'theatre'].includes(p.cls));
    if (named) b.name = named.name;
    // 용도: 핵심 시설(호텔·병원·학교·업무…) 1곳 = 1층 가게 4곳
    const votes = {};
    for (const p of b.pois) { const u = usageFromPoi(p.cls, p.sub); if (u) votes[u] = (votes[u] || 0) + (u === 'kZ3' ? 1 : 4); }
    const lu = landuse.find((l) => inPoly(b.cx, b.cz, l.rings));
    const best = Object.entries(votes).sort((a, c) => c[1] - a[1])[0];
    if (best) {
      // 높은 건물의 1층 가게만 보이면 근린생활시설보다 업무(상업지)·공동주택(주거지)일 가능성이 크다
      b.usage = best[0] === 'kZ3' && b.h >= 35 ? (lu?.cls === 'residential' ? 'k02' : 'k14') : best[0];
      b.usageSrc = 'poi';
      continue;
    }
    const u = lu && usageFromLanduse(lu.cls, b.h);
    b.usage = u || 'unknown';
    b.usageSrc = u ? 'landuse' : null;
  }
  return { buildings, pois, landuse, index };
}

/** 건물 찾기용 격자 색인 */
export class GridIndex {
  constructor(list, cell = 40) {
    this.list = list; this.cell = cell; this.map = new Map();
    for (const b of list) {
      let x1 = Infinity, x2 = -Infinity, z1 = Infinity, z2 = -Infinity;
      for (const q of b.rings[0]) { x1 = Math.min(x1, q.x); x2 = Math.max(x2, q.x); z1 = Math.min(z1, q.z); z2 = Math.max(z2, q.z); }
      for (let gx = Math.floor(x1 / cell); gx <= Math.floor(x2 / cell); gx++)
        for (let gz = Math.floor(z1 / cell); gz <= Math.floor(z2 / cell); gz++) {
          const k = `${gx},${gz}`;
          if (!this.map.has(k)) this.map.set(k, []);
          this.map.get(k).push(b.i);
        }
    }
  }
  find(x, z) {
    const ids = this.map.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`) || [];
    for (const i of ids) if (inPoly(x, z, this.list[i].rings)) return i;
    return null;
  }
}

const tmp = new THREE.Color();
const SELECT = new THREE.Color('#9BE7FF');
const WHITE = new THREE.Color('#ffffff');

/** 건물 전체를 하나로 합친 메시. 건물마다 정점 범위를 기억해 색을 따로 바꾼다 */
export class BuildingLayer {
  constructor(list, heightAt) {
    this.list = list;
    this.paint = new Map();      // 건물 번호 → 색 id 또는 CSS 색
    this.paintOrder = [];        // 칠한 순서 (번호 매기기)
    this.selected = new Set();
    this.usageOn = false;
    this.usageEnabled = new Set();
    const geos = [];
    this.starts = [];
    let offset = 0;
    for (const b of list) {
      const shape = new THREE.Shape(b.rings[0].map((q) => new THREE.Vector2(q.x, -q.z)));
      for (let i = 1; i < b.rings.length; i++) shape.holes.push(new THREE.Path(b.rings[i].map((q) => new THREE.Vector2(q.x, -q.z))));
      let base = Infinity;
      for (const q of b.rings[0]) base = Math.min(base, heightAt(q.x, q.z));
      b.base = base;
      b.top = base + b.h;
      let g;
      try { g = new THREE.ExtrudeGeometry(shape, { depth: b.h - b.mh, bevelEnabled: false }); } catch { g = null; }
      if (!g || !g.attributes.position.count) { b.start = offset; b.count = 0; this.starts.push(offset); continue; }
      g.rotateX(-Math.PI / 2);
      g.translate(0, base + b.mh - 0.3, 0);
      g.deleteAttribute('uv');
      const n = g.attributes.position.count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      b.start = offset; b.count = n;
      this.starts.push(offset);
      offset += n;
      geos.push(g);
    }
    this.mesh = null;
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    this.colorAttr = merged.attributes.color;
    this.mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.name = 'buildings';
    this.recolorAll();
  }

  baseColor(b) {
    const t = Math.min(b.h / 120, 1);
    return tmp.setHSL(0.08 - t * 0.03, 0.2 + t * 0.05, 0.86 + t * 0.06);
  }

  colorOf(b) {
    if (this.selected.has(b.i)) return SELECT;
    const p = this.paint.get(b.i);
    // 그늘·톤 매핑에 눌려 진해지지 않도록 흰색 쪽으로 조금 올려 파스텔 느낌을 지킨다
    if (p) return tmp.set(paintColor(p)).lerp(WHITE, 0.18);
    if (this.usageOn && this.usageEnabled.has(b.usage)) return tmp.set(USAGE_BY_ID[b.usage].color).lerp(WHITE, 0.25);
    return this.baseColor(b);
  }

  recolor(i) {
    const b = this.list[i];
    if (!this.colorAttr || !b?.count) return;
    const c = this.colorOf(b);
    const a = this.colorAttr.array;
    for (let v = b.start; v < b.start + b.count; v++) { a[v * 3] = c.r; a[v * 3 + 1] = c.g; a[v * 3 + 2] = c.b; }
    this.colorAttr.needsUpdate = true;
  }
  recolorAll() { for (const b of this.list) this.recolor(b.i); }

  /** 광선이 맞은 삼각형 → 건물 번호 */
  pick(faceIndex) {
    const v = faceIndex * 3;
    let lo = 0, hi = this.list.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.list[mid].start <= v) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  setPaint(i, color) {
    if (color) { this.paint.set(i, color); this.paintOrder = this.paintOrder.filter((x) => x !== i); this.paintOrder.push(i); }
    else { this.paint.delete(i); this.paintOrder = this.paintOrder.filter((x) => x !== i); }
    this.recolor(i);
  }
  clearPaint() { const ids = [...this.paint.keys()]; this.paint.clear(); this.paintOrder = []; ids.forEach((i) => this.recolor(i)); }

  /** 색마다 1, 2, 3 … 번호 */
  numbers() {
    const per = {}, out = [];
    for (const i of this.paintOrder) {
      const c = this.paint.get(i);
      per[c] = (per[c] || 0) + 1;
      out.push({ i, color: c, n: per[c] });
    }
    return out;
  }

  select(ids, add = false) {
    const prev = [...this.selected];
    if (!add) this.selected.clear();
    for (const i of ids) {
      if (add && this.selected.has(i)) this.selected.delete(i); else this.selected.add(i);
    }
    new Set([...prev, ...this.selected]).forEach((i) => this.recolor(i));
  }

  dispose() {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
