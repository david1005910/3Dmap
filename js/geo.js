// 좌표 변환: 경위도 ↔ Web Mercator 정규좌표(0..1) ↔ 지역 미터 좌표(x: 동쪽 +, z: 남쪽 +)
export const EARTH_C = 40075016.686;

export function norm(lon, lat) {
  const s = Math.sin((lat * Math.PI) / 180);
  return { gx: (lon + 180) / 360, gy: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
}

export function unnorm(gx, gy) {
  const lon = gx * 360 - 180;
  const n = Math.PI * (1 - 2 * gy);
  return { lon, lat: (180 / Math.PI) * Math.atan(Math.sinh(n)) };
}

/** 중심(lat, lon)과 한 변 size(m)인 정사각형 영역 */
export class Frame {
  constructor(lat, lon, size) {
    this.lat = lat;
    this.lon = lon;
    this.size = size;
    this.half = size / 2;
    const n = norm(lon, lat);
    this.gx0 = n.gx;
    this.gy0 = n.gy;
    this.k = EARTH_C * Math.cos((lat * Math.PI) / 180); // 정규좌표 1 = k 미터
  }
  toLocal(lon, lat) {
    const n = norm(lon, lat);
    return { x: (n.gx - this.gx0) * this.k, z: (n.gy - this.gy0) * this.k };
  }
  toLonLat(x, z) {
    return unnorm(this.gx0 + x / this.k, this.gy0 + z / this.k);
  }
  /** 정규좌표 경계 */
  nb() {
    const d = this.half / this.k;
    return { gx1: this.gx0 - d, gx2: this.gx0 + d, gy1: this.gy0 - d, gy2: this.gy0 + d };
  }
  tileRange(z) {
    const n = 2 ** z;
    const b = this.nb();
    return {
      z, n,
      tx1: Math.floor(b.gx1 * n), tx2: Math.floor(b.gx2 * n),
      ty1: Math.floor(b.gy1 * n), ty2: Math.floor(b.gy2 * n),
    };
  }
  contains(x, z, margin = 0) {
    return Math.abs(x) <= this.half + margin && Math.abs(z) <= this.half + margin;
  }
}

/** URL을 받아 ImageBitmap으로 (CORS fetch라 캔버스가 오염되지 않는다) */
export async function fetchBitmap(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return createImageBitmap(await r.blob());
}
