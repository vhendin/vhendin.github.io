/*
 * Exports for the finished outline. All inputs are in millimetres:
 *   outline: { rings (mm, y down), width, height, stripMm, allowanceMm }
 *
 *  - PDF: hand-written vector PDF at true 1:1 scale (no library needed).
 *  - PNG: 300 dpi page with a pHYs chunk so print dialogs know the real size.
 *  - SVG: a single path in millimetre units.
 */

const PAGES = {
    a4: { w: 210, h: 297, label: 'A4' },
    letter: { w: 215.9, h: 279.4, label: 'Letter' },
};
const MARGIN = 12; // mm
const FOOTER = 40; // mm reserved at the bottom for the ruler and notes
const PT = 72 / 25.4; // points per mm

export function pageFor(id) {
    return PAGES[id] || PAGES.a4;
}

// Whether the outline fits the printable area of the chosen page.
export function fitsPage(outline, pageId) {
    const p = pageFor(pageId);
    return outline.width <= p.w - MARGIN * 2 && outline.height <= p.h - MARGIN * 2 - FOOTER;
}

function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Places the outline centred in the drawing area of the page (mm, y down).
function layout(outline, page) {
    const areaH = page.h - MARGIN * 2 - FOOTER;
    const ox = (page.w - outline.width) / 2;
    const oy = MARGIN + Math.max(0, (areaH - outline.height) / 2);
    return { ox, oy, rulerY: page.h - MARGIN - FOOTER + 12 };
}

function notes(outline, page) {
    const lines = [
        `Outline ${outline.width.toFixed(1)} x ${outline.height.toFixed(1)} mm  -  printed at 1:1 on ${page.label}`,
        `Outer strip length: ${outline.stripMm.toFixed(1)} mm` +
            (outline.allowanceMm ? `  (+${outline.allowanceMm} mm overlap = ${(outline.stripMm + outline.allowanceMm).toFixed(1)} mm to cut)` : ''),
        'Print at 100% / "Actual size". Check the 50 mm bar with a ruler before bending.',
    ];
    if (outline.innerMm?.length) {
        lines.push(`Inner hole strips: ${outline.innerMm.map((m) => m.toFixed(1)).join(' + ')} mm` +
            (outline.allowanceMm ? ` (+${outline.allowanceMm} mm overlap each)` : ''));
    }
    if (outline.pieces > 1) lines.push(`Note: ${outline.pieces} separate pieces - each needs its own strip.`);
    return lines;
}

// ── PDF ─────────────────────────────────────────────────────────────────────

export function exportPdf(outline, pageId, filename = 'cookie-cutter.pdf') {
    const page = pageFor(pageId);
    const { ox, oy, rulerY } = layout(outline, page);
    const H = page.h * PT;
    const X = (mm) => (mm * PT).toFixed(2);
    const Y = (mm) => (H - mm * PT).toFixed(2);
    const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);

    const ops = [];
    // Outline: 0.5 mm black line, round joins.
    ops.push('0 0 0 RG 0 0 0 rg 1 J 1 j', `${(0.5 * PT).toFixed(2)} w`);
    for (const ring of outline.rings) {
        ring.forEach(([x, y], i) => ops.push(`${X(ox + x)} ${Y(oy + y)} ${i ? 'l' : 'm'}`));
        ops.push('h S');
    }

    // Calibration ruler: 50 mm in 10 mm blocks, alternating filled.
    const rx = MARGIN;
    ops.push(`${(0.25 * PT).toFixed(2)} w`);
    for (let i = 0; i < 5; i++) {
        ops.push(`${X(rx + i * 10)} ${Y(rulerY + 4)} ${X(10)} ${(4 * PT).toFixed(2)} re ${i % 2 ? 'S' : 'B'}`);
    }
    ops.push('BT /F1 7 Tf');
    for (let i = 0; i <= 5; i++) {
        ops.push(`1 0 0 1 ${X(rx + i * 10 - (i ? 1.8 : 0.6))} ${Y(rulerY + 8)} Tm (${i * 10}) Tj`);
    }
    ops.push(`1 0 0 1 ${X(rx + 54)} ${Y(rulerY + 3.6)} Tm (mm calibration bar) Tj ET`);

    // Notes.
    ops.push('BT /F1 9 Tf');
    notes(outline, page).forEach((line, i) => {
        ops.push(`1 0 0 1 ${X(rx)} ${Y(rulerY + 15 + i * 5)} Tm (${esc(line)}) Tj`);
    });
    ops.push('ET');

    const stream = ops.join('\n');
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${X(page.w)} ${(page.h * PT).toFixed(2)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objects.forEach((body, i) => {
        offsets.push(pdf.length);
        pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    download(new Blob([pdf], { type: 'application/pdf' }), filename);
}

// ── PNG ─────────────────────────────────────────────────────────────────────

const DPI = 300;

let crcTable = null;
function crc32(bytes) {
    if (!crcTable) {
        crcTable = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            crcTable[n] = c >>> 0;
        }
    }
    let c = 0xffffffff;
    for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

// Inserts a pHYs chunk (pixels per metre) right after IHDR so the PNG prints 1:1.
function withDpi(buffer, dpi) {
    const src = new Uint8Array(buffer);
    const ppm = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
    view.setUint32(8, ppm);
    view.setUint32(12, ppm);
    chunk[16] = 1; // unit: metre
    view.setUint32(17, crc32(chunk.subarray(4, 17)));
    const at = 33; // 8-byte signature + 25-byte IHDR chunk
    const out = new Uint8Array(src.length + chunk.length);
    out.set(src.subarray(0, at), 0);
    out.set(chunk, at);
    out.set(src.subarray(at), at + chunk.length);
    return out;
}

export function exportPng(outline, pageId, filename = 'cookie-cutter.png') {
    const page = pageFor(pageId);
    const { ox, oy, rulerY } = layout(outline, page);
    const k = DPI / 25.4; // px per mm
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(page.w * k);
    canvas.height = Math.round(page.h * k);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#000';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.5 * k;
    ctx.beginPath();
    for (const ring of outline.rings) {
        ring.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, (ox + x) * k, (oy + y) * k));
        ctx.closePath();
    }
    ctx.stroke();

    const rx = MARGIN;
    ctx.lineWidth = 0.25 * k;
    ctx.fillStyle = '#000';
    for (let i = 0; i < 5; i++) {
        if (i % 2 === 0) ctx.fillRect((rx + i * 10) * k, rulerY * k, 10 * k, 4 * k);
        ctx.strokeRect((rx + i * 10) * k, rulerY * k, 10 * k, 4 * k);
    }
    ctx.font = `${2.6 * k}px Helvetica, Arial, sans-serif`;
    for (let i = 0; i <= 5; i++) ctx.fillText(String(i * 10), (rx + i * 10 - (i ? 1.8 : 0.6)) * k, (rulerY + 7.4) * k);
    ctx.fillText('mm calibration bar', (rx + 54) * k, (rulerY + 3.4) * k);
    ctx.font = `${3.2 * k}px Helvetica, Arial, sans-serif`;
    notes(outline, page).forEach((line, i) => ctx.fillText(line, rx * k, (rulerY + 15 + i * 5) * k));

    canvas.toBlob(async (blob) => {
        const bytes = withDpi(await blob.arrayBuffer(), DPI);
        download(new Blob([bytes], { type: 'image/png' }), filename);
    }, 'image/png');
}

// ── SVG ─────────────────────────────────────────────────────────────────────

export function exportSvg(outline, filename = 'cookie-cutter.svg') {
    const w = outline.width.toFixed(2);
    const h = outline.height.toFixed(2);
    const d = outline.rings
        .map((r) => 'M' + r.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L') + ' Z')
        .join(' ');
    const svg =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n` +
        `  <!-- Cookie cutter outline. Strip length ${outline.stripMm.toFixed(1)} mm. -->\n` +
        `  <path d="${d}" fill="none" stroke="#000" stroke-width="0.3" stroke-linejoin="round"/>\n` +
        `</svg>\n`;
    download(new Blob([svg], { type: 'image/svg+xml' }), filename);
}
