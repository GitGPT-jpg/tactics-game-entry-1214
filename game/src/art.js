// Canvas art for Lanternfall Tactics: terrain, unit sprites, sky scenes.
// All vector-drawn at runtime — no image assets, works fully offline.

export const hash = (x, y, s = 0) => {
  let n = (x * 374761393 + y * 668265263 + s * 974634211) | 0;
  n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) >>> 0) / 4294967295;
};
export function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function panel(c, x, y, w, h, fill = 'rgba(24,20,38,0.92)', stroke = '#8a6d3b') {
  rr(c, x, y, w, h, 12); c.fillStyle = fill; c.fill();
  c.strokeStyle = stroke; c.lineWidth = 2; c.stroke();
  rr(c, x + 4, y + 4, w - 8, h - 8, 9); c.strokeStyle = 'rgba(232,182,76,0.25)'; c.lineWidth = 1; c.stroke();
}
export function text(c, s, x, y, size = 16, color = '#f4ead2', align = 'left', weight = '600', font = 'Georgia,serif') {
  c.fillStyle = color; c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(s, x, y);
}

// Dusk sky with drifting cloudsea, floating isles and paper lanterns.
export function skyScene(c, w, h, t, dim = 0) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b1838'); g.addColorStop(0.45, '#3c2a55'); g.addColorStop(0.78, '#8a4a52'); g.addColorStop(1, '#d98a4e');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = hash(i, 3) * w, y = hash(i, 7) * h * 0.5, tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.001 + i));
    c.fillStyle = `rgba(255,244,214,${0.5 * tw})`; c.fillRect(x, y, 2, 2);
  }
  // low sun
  const sg = c.createRadialGradient(w * 0.78, h * 0.72, 8, w * 0.78, h * 0.72, 190);
  sg.addColorStop(0, 'rgba(255,214,140,0.95)'); sg.addColorStop(0.25, 'rgba(255,166,88,0.55)'); sg.addColorStop(1, 'rgba(255,140,70,0)');
  c.fillStyle = sg; c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffd98f'; c.beginPath(); c.arc(w * 0.78, h * 0.72, 34, 0, 7); c.fill();
  // distant floating isles
  for (let i = 0; i < 6; i++) {
    const ix = (hash(i, 11) * w + t * 0.004 * (i % 3 + 1)) % (w + 220) - 110;
    const iy = 90 + hash(i, 13) * h * 0.42 + Math.sin(t * 0.0006 + i * 2) * 5, s = 0.5 + hash(i, 17) * 0.9;
    c.fillStyle = 'rgba(38,30,58,0.85)';
    c.beginPath(); c.moveTo(ix - 70 * s, iy); c.lineTo(ix + 70 * s, iy); c.lineTo(ix + 18 * s, iy + 46 * s);
    c.lineTo(ix - 6 * s, iy + 66 * s); c.lineTo(ix - 34 * s, iy + 34 * s); c.closePath(); c.fill();
    c.fillStyle = 'rgba(84,110,74,0.9)'; c.beginPath(); c.ellipse(ix, iy, 72 * s, 10 * s, 0, 0, 7); c.fill();
    lantern(c, ix + 30 * s, iy - 26 * s, 7 * s, t, i);
  }
  // cloudsea bands
  for (let b = 0; b < 4; b++) {
    c.fillStyle = `rgba(246,205,170,${0.10 + b * 0.05})`;
    for (let i = 0; i < 9; i++) {
      const x = ((hash(i, b * 3 + 1) * (w + 320) + t * (0.008 + b * 0.006)) % (w + 320)) - 160;
      const y = h * (0.62 + b * 0.1) + hash(i, b) * 26;
      c.beginPath(); c.ellipse(x, y, 130, 20 + b * 5, 0, 0, 7); c.fill();
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = hash(i, 23) * w, y = 60 + hash(i, 29) * h * 0.55 + Math.sin(t * 0.0009 + i * 1.7) * 9;
    lantern(c, x, y, 6 + hash(i, 31) * 6, t, i + 20);
  }
  if (dim) { c.fillStyle = `rgba(10,8,24,${dim})`; c.fillRect(0, 0, w, h); }
}
export function lantern(c, x, y, r, t = 0, seed = 0) {
  const flick = 0.85 + 0.15 * Math.sin(t * 0.006 + seed * 2.3);
  const g = c.createRadialGradient(x, y, 1, x, y, r * 4.2);
  g.addColorStop(0, `rgba(255,196,96,${0.75 * flick})`); g.addColorStop(1, 'rgba(255,150,60,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4.2, 0, 7); c.fill();
  c.fillStyle = '#ffdf9e'; c.beginPath(); c.ellipse(x, y, r * 0.72, r, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(150,80,30,0.8)'; c.lineWidth = 1;
  for (const k of [-0.45, 0, 0.45]) { c.beginPath(); c.ellipse(x, y, Math.abs(r * k) + 0.5, r, 0, 0, 7); c.stroke(); }
  c.fillStyle = '#7a4a22'; c.fillRect(x - r * 0.4, y - r - 2, r * 0.8, 3); c.fillRect(x - r * 0.4, y + r - 1, r * 0.8, 3);
}

// One board tile. (x,y) pixel origin, s size, ch terrain char, t ms clock.
export function tile(c, x, y, s, ch, gx, gy, t) {
  const v = hash(gx, gy);
  const base = { '.': ['#7d9b57', '#74914f'], F: ['#4d7345', '#456a3e'], H: ['#9a8a68', '#8f7f5e'],
    W: ['#4a6b9e', '#42628f'], R: ['#8d8578', '#817a6d'], S: ['#a08b5e', '#948052'], B: ['#8a6a45', '#7d5f3d'] }[ch] || ['#777', '#666'];
  c.fillStyle = base[v > 0.5 ? 0 : 1]; c.fillRect(x, y, s, s);
  if (ch === '.' || ch === 'F') { // mown-light patch so plains are not flat
    c.fillStyle = `rgba(255,240,190,${0.05 + v * 0.07})`;
    c.beginPath(); c.ellipse(x + s * (0.3 + v * 0.4), y + s * (0.35 + hash(gy, gx) * 0.3), s * 0.42, s * 0.24, v, 0, 7); c.fill();
  }
  // speckles / grass tufts
  for (let i = 0; i < 7; i++) {
    const px = x + hash(gx, gy, i + 1) * s, py = y + hash(gy, gx, i + 9) * s;
    c.fillStyle = ch === 'W' ? 'rgba(210,230,255,0.35)' : 'rgba(0,0,0,0.13)';
    if (ch === '.' || ch === 'F') { c.fillRect(px, py, 2, 5); c.fillRect(px + 3, py + 2, 2, 4); }
    else c.fillRect(px, py, 3, 2);
  }
  if (ch === 'W') {
    c.strokeStyle = 'rgba(220,238,255,0.55)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 12 + i * 18 + Math.sin(t * 0.002 + gx + i * 2) * 2;
      c.beginPath(); c.arc(x + 14 + i * 16, wy, 8, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
    const cg = c.createLinearGradient(x, y, x, y + s);
    cg.addColorStop(0, 'rgba(255,220,180,0.20)'); cg.addColorStop(1, 'rgba(20,30,70,0.18)');
    c.fillStyle = cg; c.fillRect(x, y, s, s);
  }
  if (ch === 'B') {
    c.fillStyle = '#6e5233';
    for (let i = 0; i < 5; i++) c.fillRect(x + 3, y + 5 + i * 12, s - 6, 8);
    c.strokeStyle = '#4e3820'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 4, y + s); c.moveTo(x + s - 4, y); c.lineTo(x + s - 4, y + s); c.stroke();
  }
  if (ch === 'H') {
    c.fillStyle = '#7c6c4f'; c.beginPath();
    c.moveTo(x + 6, y + s - 8); c.lineTo(x + s / 2, y + 10); c.lineTo(x + s - 6, y + s - 8); c.closePath(); c.fill();
    c.fillStyle = '#c9b992'; c.beginPath();
    c.moveTo(x + s / 2 - 9, y + 24); c.lineTo(x + s / 2, y + 10); c.lineTo(x + s / 2 + 9, y + 24);
    c.lineTo(x + s / 2 + 3, y + 20); c.lineTo(x + s / 2 - 3, y + 26); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(60,48,30,0.5)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + s / 2, y + 10); c.lineTo(x + s / 2 - 8, y + s - 10); c.stroke();
  }
  if (ch === 'F') {
    for (const [ox, oy, sc] of [[16, 40, 1], [42, 34, 0.85], [30, 50, 0.7]]) {
      c.fillStyle = '#4a3826'; c.fillRect(x + ox - 2, y + oy - 6, 4, 12);
      for (let l = 0; l < 3; l++) {
        c.fillStyle = ['#2e5233', '#38663d', '#437a47'][l];
        const w2 = (20 - l * 5) * sc, top = y + oy - 14 - l * 11 * sc;
        c.beginPath(); c.moveTo(x + ox - w2 / 2, top + 14 * sc); c.lineTo(x + ox, top); c.lineTo(x + ox + w2 / 2, top + 14 * sc); c.closePath(); c.fill();
      }
      lantern(c, x + ox + 9 * sc, y + oy - 16 * sc, 3.4, t, gx * 7 + gy + ox);
    }
  }
  if (ch === 'R') {
    c.fillStyle = '#6f695e';
    c.fillRect(x + 10, y + 18, 9, 34); c.fillRect(x + 42, y + 26, 9, 26);
    c.fillStyle = '#9b9484'; c.fillRect(x + 7, y + 13, 15, 6); c.fillRect(x + 39, y + 21, 15, 6);
    c.fillRect(x + 24, y + 46, 16, 7);
    c.strokeStyle = 'rgba(40,36,30,0.55)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x + 14, y + 20); c.lineTo(x + 16, y + 38); c.moveTo(x + 46, y + 28); c.lineTo(x + 44, y + 44); c.stroke();
    c.fillStyle = 'rgba(90,130,70,0.8)'; c.fillRect(x + 9, y + 30, 4, 12); c.fillRect(x + 48, y + 36, 4, 9);
  }
  if (ch === 'S') {
    c.strokeStyle = 'rgba(255,214,130,0.85)'; c.lineWidth = 2;
    c.beginPath(); c.arc(x + s / 2, y + s / 2, 24 + Math.sin(t * 0.003) * 2, 0, 7); c.stroke();
    c.fillStyle = '#5d4a30'; c.fillRect(x + s / 2 - 3, y + 22, 6, 32);
    c.fillRect(x + s / 2 - 15, y + 16, 30, 5);
    lantern(c, x + s / 2, y + 34, 10, t, 99);
    c.fillStyle = '#77643f'; c.fillRect(x + 14, y + 52, s - 28, 6);
  }
  c.strokeStyle = 'rgba(24,20,34,0.28)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

// Unit sprite centred at (cx, footY). u: {kind,color,team,boss}; opt: {scale,flash,grey,walk,bob}
export function unit(c, cx, footY, u, opt = {}) {
  const sc = (opt.scale || 1) * (u.boss ? 1.28 : 1);
  const bob = opt.bob || 0, flash = opt.flash || 0;
  const team = u.team === 'player' ? '#3f7fbf' : '#b8433a';
  const main = flash > 0 ? '#ffffff' : (u.color || team);
  c.save(); c.translate(cx, footY + bob); c.scale(sc, sc);
  if (opt.grey) c.globalAlpha = 0.55;
  c.fillStyle = 'rgba(10,8,20,0.35)'; c.beginPath(); c.ellipse(0, 2, 17, 6, 0, 0, 7); c.fill();
  const legSwing = opt.walk ? Math.sin(opt.walk * 14) * 6 : 0;
  c.strokeStyle = '#33304a'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-4, -14); c.lineTo(-5 + legSwing, -1); c.moveTo(4, -14); c.lineTo(5 - legSwing, -1); c.stroke();
  if (u.kind === 'wolf') {
    c.fillStyle = flash > 0 ? '#fff' : '#5a5f78';
    c.beginPath(); c.ellipse(0, -18, 20, 11, 0, 0, 7); c.fill();
    c.beginPath(); c.arc(18, -27, 9, 0, 7); c.fill();
    c.beginPath(); c.moveTo(12, -34); c.lineTo(15, -44); c.lineTo(19, -35); c.moveTo(20, -35); c.lineTo(25, -43); c.lineTo(26, -33); c.fill();
    c.fillStyle = '#454a63'; c.beginPath(); c.moveTo(-18, -22); c.quadraticCurveTo(-30, -30, -28, -14); c.quadraticCurveTo(-20, -12, -16, -16); c.fill();
    c.fillStyle = '#ffd166'; c.beginPath(); c.arc(21, -28, 2, 0, 7); c.fill();
    c.fillStyle = '#2c2f42'; c.beginPath(); c.arc(26, -24, 2.6, 0, 7); c.fill();
    c.strokeStyle = '#454a63'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-12, -10); c.lineTo(-13 + legSwing, 0); c.moveTo(12, -10); c.lineTo(13 - legSwing, 0); c.stroke();
    c.fillStyle = team; c.fillRect(-6, -30, 12, 5);
    c.restore(); return;
  }
  // cloak / robe body
  const robe = ['mage', 'healer', 'cultist', 'acolyte', 'warden'].includes(u.kind);
  c.fillStyle = flash > 0 ? '#fff' : shade(main, u.team === 'enemy' ? -28 : -12);
  c.beginPath();
  if (robe) { c.moveTo(-13, -2); c.quadraticCurveTo(-11, -30, -6, -38); c.lineTo(6, -38); c.quadraticCurveTo(11, -30, 13, -2); c.quadraticCurveTo(0, 2, -13, -2); }
  else { c.moveTo(-11, -12); c.quadraticCurveTo(-12, -32, -6, -38); c.lineTo(6, -38); c.quadraticCurveTo(12, -32, 11, -12); c.quadraticCurveTo(0, -8, -11, -12); }
  c.fill();
  c.fillStyle = main; c.beginPath();
  c.moveTo(-8, -36); c.lineTo(8, -36); c.lineTo(6, -18); c.lineTo(-6, -18); c.closePath(); c.fill();
  c.fillStyle = team; c.fillRect(-8, -20, 16, 4); // team sash
  c.fillStyle = '#e8c39a'; c.beginPath(); c.arc(0, -44, 8, 0, 7); c.fill(); // head
  // class headgear + weapon
  c.lineCap = 'round';
  if (u.kind === 'blade' || u.kind === 'brute') {
    c.fillStyle = '#c8ccd8'; c.beginPath(); c.arc(0, -46, 8.5, Math.PI, 0); c.fill();
    c.fillStyle = main; c.fillRect(-1.5, -58, 3, 8);
    c.strokeStyle = '#dfe6f2'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(11, -30); c.lineTo(24, -46); c.stroke();
    c.strokeStyle = '#7a5a2e'; c.lineWidth = 3; c.beginPath(); c.moveTo(8, -26); c.lineTo(13, -33); c.stroke();
    c.fillStyle = '#9aa3b8'; c.beginPath(); c.ellipse(-13, -26, 6, 10, 0.2, 0, 7); c.fill();
    c.fillStyle = team; c.beginPath(); c.arc(-13, -26, 3, 0, 7); c.fill();
  } else if (u.kind === 'bow' || u.kind === 'archer') {
    c.fillStyle = shade(main, -20); c.beginPath(); c.moveTo(-9, -48); c.quadraticCurveTo(0, -60, 10, -48); c.quadraticCurveTo(0, -52, -9, -48); c.fill();
    c.strokeStyle = '#7a5a2e'; c.lineWidth = 3;
    c.beginPath(); c.arc(14, -32, 15, -1.25, 1.25); c.stroke();
    c.strokeStyle = 'rgba(240,240,230,0.85)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(18.5, -46); c.lineTo(18.5, -18); c.stroke();
    c.strokeStyle = '#c9a86a'; c.lineWidth = 2; c.beginPath(); c.moveTo(4, -32); c.lineTo(22, -32); c.stroke();
  } else if (u.kind === 'mage' || u.kind === 'cultist') {
    c.fillStyle = shade(main, -25);
    c.beginPath(); c.moveTo(-11, -48); c.lineTo(3, -68); c.lineTo(11, -48); c.closePath(); c.fill();
    c.fillRect(-13, -50, 26, 4);
    c.fillStyle = '#ffd166'; c.beginPath(); c.arc(3, -68, 3, 0, 7); c.fill();
    c.strokeStyle = '#6e4a26'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, -8); c.lineTo(16, -44); c.stroke();
    const fg = c.createRadialGradient(16, -48, 1, 16, -48, 12);
    fg.addColorStop(0, 'rgba(255,220,150,1)'); fg.addColorStop(0.4, 'rgba(255,130,50,0.8)'); fg.addColorStop(1, 'rgba(255,90,30,0)');
    c.fillStyle = fg; c.beginPath(); c.arc(16, -48, 12, 0, 7); c.fill();
  } else if (u.kind === 'healer' || u.kind === 'acolyte') {
    c.strokeStyle = '#f2e3b3'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, -55, 8, 3, 0, 0, 7); c.stroke();
    c.strokeStyle = '#8a6a3e'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, -6); c.lineTo(14, -42); c.stroke();
    lantern(c, 14, -48, 6, opt.t || 0, 5);
  } else if (u.kind === 'rogue') {
    c.fillStyle = shade(main, -30);
    c.beginPath(); c.moveTo(-9, -40); c.quadraticCurveTo(-10, -56, 0, -56); c.quadraticCurveTo(10, -56, 9, -40);
    c.quadraticCurveTo(4, -46, 0, -46); c.quadraticCurveTo(-4, -46, -9, -40); c.fill();
    c.fillStyle = '#2c2742'; c.fillRect(-7, -46, 14, 4);
    c.strokeStyle = '#dfe6f2'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(10, -28); c.lineTo(20, -38); c.moveTo(-10, -28); c.lineTo(-19, -20); c.stroke();
  } else if (u.kind === 'warden') {
    c.fillStyle = '#3a3348';
    c.beginPath(); c.moveTo(-10, -50); c.quadraticCurveTo(-20, -66, -14, -72); c.quadraticCurveTo(-6, -62, -4, -52); c.fill();
    c.beginPath(); c.moveTo(10, -50); c.quadraticCurveTo(20, -66, 14, -72); c.quadraticCurveTo(6, -62, 4, -52); c.fill();
    c.fillStyle = '#241f33'; c.beginPath(); c.arc(0, -46, 9, Math.PI, 0); c.fill();
    c.fillStyle = '#ff7a3c'; c.beginPath(); c.arc(-3.5, -45, 1.8, 0, 7); c.arc(3.5, -45, 1.8, 0, 7); c.fill();
    c.strokeStyle = '#4a4258'; c.lineWidth = 4; c.beginPath(); c.moveTo(13, -6); c.lineTo(18, -52); c.stroke();
    const fg = c.createRadialGradient(18, -56, 1, 18, -56, 15);
    fg.addColorStop(0, 'rgba(255,190,110,1)'); fg.addColorStop(0.5, 'rgba(255,100,40,0.75)'); fg.addColorStop(1, 'rgba(200,50,20,0)');
    c.fillStyle = fg; c.beginPath(); c.arc(18, -56, 15, 0, 7); c.fill();
    c.fillStyle = '#584a6e'; c.fillRect(-11, -38, 6, 10); c.fillRect(5, -38, 6, 10);
  }
  if (u.team === 'enemy' && u.kind !== 'warden') {
    c.fillStyle = 'rgba(60,20,24,0.55)'; c.fillRect(-8, -36, 16, 3);
  }
  c.restore();
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
