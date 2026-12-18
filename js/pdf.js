// PDF 저장: 한 쪽(A4 가로)을 캔버스에 그려(한글 글꼴 문제 없이) jsPDF에 그림으로 넣는다. 목록이 길면 다음 쪽.
let jspdfPromise = null;
function loadJsPDF() {
  return (jspdfPromise ??= new Promise((res, rej) => {
    if (window.jspdf) return res(window.jspdf);
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
    s.onload = () => res(window.jspdf);
    s.onerror = () => { jspdfPromise = null; rej(new Error('jsPDF를 불러오지 못했습니다')); };
    document.head.append(s);
  }));
}

const PW = 2339, PH = 1654; // A4 가로 200 dpi
const FONT = '"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

function page() {
  const c = document.createElement('canvas');
  c.width = PW; c.height = PH;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH);
  g.textBaseline = 'top';
  return { c, g };
}
function wrap(g, text, x, y, maxW, lh) {
  let line = '';
  for (const ch of String(text)) {
    if (g.measureText(line + ch).width > maxW && line) { g.fillText(line, x, y); y += lh; line = ''; }
    line += ch;
  }
  if (line) { g.fillText(line, x, y); y += lh; }
  return y;
}

/**
 * doc: { title, subtitle, map: HTMLCanvasElement, info: [[k,v]], legends: [{title, items:[{color,label,count}]}],
 *        lists: [{title, rows:[{color, n, text}]}], credit, filename }
 */
export async function exportPdf(doc) {
  const { jsPDF } = await loadJsPDF();
  const pages = [];
  let { c, g } = page();
  pages.push(c);
  const M = 70;
  g.fillStyle = '#17201f';
  g.font = `bold 52px ${FONT}`;
  g.fillText(doc.title, M, M);
  g.font = `28px ${FONT}`;
  g.fillStyle = '#556';
  g.fillText(doc.subtitle, M, M + 68);
  // 지도 그림 (왼쪽, 비율 유지)
  const mapW = 1480, mapH = PH - M * 2 - 120;
  const s = Math.min(mapW / doc.map.width, mapH / doc.map.height);
  const dw = doc.map.width * s, dh = doc.map.height * s;
  g.drawImage(doc.map, M, M + 120, dw, dh);
  g.strokeStyle = '#ccd'; g.lineWidth = 2; g.strokeRect(M, M + 120, dw, dh);
  // 오른쪽 정보
  let x = M + mapW + 50, y = M + 120;
  const colW = PW - x - M;
  g.fillStyle = '#17201f';
  for (const [k, v] of doc.info) {
    g.font = `bold 24px ${FONT}`; g.fillText(k, x, y);
    g.font = `24px ${FONT}`; y = wrap(g, v, x + 170, y, colW - 170, 32) + 6;
  }
  const flow = (need) => {
    if (y + need < PH - M - 40) return;
    ({ c, g } = page()); pages.push(c);
    x = M; y = M;
  };
  for (const lg of doc.legends) {
    y += 20; flow(80);
    g.fillStyle = '#17201f'; g.font = `bold 28px ${FONT}`; g.fillText(lg.title, x, y); y += 44;
    for (const it of lg.items) {
      flow(34);
      g.fillStyle = it.color; g.fillRect(x, y + 4, 26, 26);
      g.strokeStyle = '#888'; g.strokeRect(x, y + 4, 26, 26);
      g.fillStyle = '#222'; g.font = `24px ${FONT}`;
      g.fillText(`${it.icon ? it.icon + ' ' : ''}${it.label}${it.count != null ? ` (${it.count})` : ''}`, x + 40, y + 2);
      y += 36;
    }
  }
  for (const ls of doc.lists) {
    y += 20; flow(80);
    g.fillStyle = '#17201f'; g.font = `bold 28px ${FONT}`; g.fillText(ls.title, x, y); y += 44;
    for (const r of ls.rows) {
      flow(36);
      if (r.color) {
        g.fillStyle = r.color; g.beginPath(); g.arc(x + 16, y + 17, 16, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#000'; g.font = `bold 20px ${FONT}`; g.textAlign = 'center'; g.fillText(String(r.n ?? ''), x + 16, y + 6); g.textAlign = 'left';
      }
      g.fillStyle = '#222'; g.font = `23px ${FONT}`;
      y = wrap(g, r.text, x + 44, y + 2, (pages.length > 1 ? PW - M * 2 : colW) - 44, 32) + 4;
    }
  }
  for (const [i, pc] of pages.entries()) {
    const pg = pc.getContext('2d');
    pg.fillStyle = '#778'; pg.font = `18px ${FONT}`; pg.textBaseline = 'bottom';
    pg.fillText(doc.credit, M, PH - 24);
    pg.textAlign = 'right'; pg.fillText(`${i + 1} / ${pages.length}`, PW - M, PH - 24); pg.textAlign = 'left';
  }
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pages.forEach((pc, i) => {
    if (i) pdf.addPage();
    pdf.addImage(pc.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 297, 210);
  });
  pdf.save(doc.filename);
}
