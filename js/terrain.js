// 지형 높이(AWS Terrarium DEM)
import { fetchBitmap } from './geo.js';

const TERRARIUM = (z, x, y) => `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${x}/${y}.png`;

/** 영역 전체 DEM을 받아 raw(x, z) → 해발 고도(m) 함수를 돌려준다 */
export async function loadHeights(frame, signal) {
  const Z = frame.size <= 1500 ? 15 : 14; // AWS Terrarium 최대 z15
  const tr = frame.tileRange(Z);
  const cols = tr.tx2 - tr.tx1 + 1, rows = tr.ty2 - tr.ty1 + 1;
  const W = cols * 256, H = rows * 256;
  const data = new Float32Array(W * H);
  const cv = new OffscreenCanvas(256, 256);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const jobs = [];
  let failed = 0;
  for (let ty = tr.ty1; ty <= tr.ty2; ty++)
    for (let tx = tr.tx1; tx <= tr.tx2; tx++)
      jobs.push(fetchBitmap(TERRARIUM(Z, tx, ty), signal).then((bmp) => {
        ctx.clearRect(0, 0, 256, 256);
        ctx.drawImage(bmp, 0, 0);
        const px = ctx.getImageData(0, 0, 256, 256).data;
        const ox = (tx - tr.tx1) * 256, oy = (ty - tr.ty1) * 256;
        for (let j = 0; j < 256; j++)
          for (let i = 0; i < 256; i++) {
            const p = (j * 256 + i) * 4;
            data[(oy + j) * W + ox + i] = px[p] * 256 + px[p + 1] + px[p + 2] / 256 - 32768;
          }
      }).catch((e) => { if (e.name === 'AbortError') throw e; failed++; }));
  await Promise.all(jobs);
  // 지면 만들기: Terrarium은 한국에서 건물·숲 높이가 섞인 '표면' 고도라 도심이 울퉁불퉁하다 → 지면(DTM)으로 거른다
  const mpp = (156543.03 * Math.cos((frame.lat * Math.PI) / 180)) / 2 ** Z;
  dsmToDtm(data, W, H, mpp);
  const scale = tr.n * 256;
  const raw = (x, z) => {
    let px = (frame.gx0 + x / frame.k) * scale - tr.tx1 * 256 - 0.5;
    let py = (frame.gy0 + z / frame.k) * scale - tr.ty1 * 256 - 0.5;
    px = Math.min(Math.max(px, 0), W - 1.001);
    py = Math.min(Math.max(py, 0), H - 1.001);
    const i = Math.floor(px), j = Math.floor(py), fx = px - i, fy = py - j;
    const a = data[j * W + i], b = data[j * W + i + 1], c = data[(j + 1) * W + i], d = data[(j + 1) * W + i + 1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  return { raw, base: raw(0, 0), failed, total: jobs.length };
}


/**
 * 표면 고도(DSM) → 지면 고도(DTM)
 * 1) 3×3 중앙값: 구멍·바늘 같은 튀는 값 제거
 * 2) 열림(최소→최대, 반경 약 45 m): 그보다 좁게 솟은 건물·나무 덩어리를 깎는다 (산처럼 넓은 지형은 남는다)
 * 3) 상자 흐림 3번(≈ 가우시안, 약 20 m): 열림이 남긴 각진 평면을 매끈한 비탈로
 */
export function dsmToDtm(data, W, H, mpp) {
  const tmp = new Float32Array(W * H);
  const win = new Float32Array(9);
  tmp.set(data);
  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      let k = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) win[k++] = data[(j + b) * W + i + a];
      win.sort();
      tmp[j * W + i] = win[4];
    }
  data.set(tmp);
  const sweep = (src, dst, horiz, r, op) => {
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let v = src[j * W + i], s = 0, n = 0;
        for (let d = -r; d <= r; d++) {
          const x = horiz ? i + d : i, y = horiz ? j : j + d;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const u = src[y * W + x];
          if (op === 0) v = u < v ? u : v; else if (op === 1) v = u > v ? u : v; else { s += u; n++; }
        }
        dst[j * W + i] = op === 2 ? s / n : v;
      }
  };
  const r = Math.max(2, Math.round(45 / mpp));
  sweep(data, tmp, true, r, 0); sweep(tmp, data, false, r, 0);
  sweep(data, tmp, true, r, 1); sweep(tmp, data, false, r, 1);
  const br = Math.max(1, Math.round(20 / mpp));
  for (let it = 0; it < 3; it++) { sweep(data, tmp, true, br, 2); sweep(tmp, data, false, br, 2); }
  return data;
}
