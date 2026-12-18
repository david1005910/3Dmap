// 간이 태양 위치 계산 (정밀도 약 ±1°, 그림자 참고용)
const RAD = Math.PI / 180;

/** @returns {{az:number, el:number}} az: 북쪽 0° 시계방향, el: 고도(°) */
export function sunPosition(ms, lat, lon) {
  const n = (ms - 946728000000) / 86400000; // J2000 기준 일수
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const H = (gmst * 15 + lon) * RAD - ra;
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { az: (az / RAD + 360) % 360, el: el / RAD };
}

/** 경도로 어림한 현지 표준시 오프셋(시간). 한국은 +9 */
export const tzOffset = (lon) => Math.round(lon / 15);

/** 하루(현지 날짜)의 일출·일몰 시각(분). 없으면 null */
export function riseSet(dateStr, lat, lon) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d) - tzOffset(lon) * 3600000;
  let rise = null, set = null, prev = sunPosition(base, lat, lon).el;
  for (let min = 2; min <= 1440; min += 2) {
    const el = sunPosition(base + min * 60000, lat, lon).el;
    if (prev < -0.83 && el >= -0.83 && rise === null) rise = min;
    if (prev >= -0.83 && el < -0.83) set = min;
    prev = el;
  }
  return { rise, set };
}

export const PRESETS = {
  winter: (y) => `${y}-12-21`,
  equinox: (y) => `${y}-03-20`,
  summer: (y) => `${y}-06-21`,
  today: () => new Date().toISOString().slice(0, 10),
};
