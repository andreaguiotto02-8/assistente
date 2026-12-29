'use strict';
/* Figura originale dell'Assistente: una sagoma scura a goccia con due occhi di luce, la voce al posto della bocca, dentro un anello di tacche. */
const Figura = (() => {
  const tela = document.getElementById('figura'), g = tela.getContext('2d'), calma = matchMedia('(prefers-reduced-motion: reduce)');
  let stato = 'pronto', liv = () => 0, l = 0, t0 = performance.now(), W = 0, H = 0, battito = 2, occhi = { x: 0, y: 0, a: 1 }, giro = 0;
  function misura() { const r = tela.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; tela.width = W * d; tela.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
  new ResizeObserver(misura).observe(tela);
  function disegna(ora) {
    requestAnimationFrame(disegna);
    if (document.hidden || !W) return;
    const t = (ora - t0) / 1000, R = Math.min(W, H) * 0.46; if (R < 20) return;
    const fermo = calma.matches, parla = stato === 'parlo', ascolta = stato === 'ascolto', pensa = stato === 'penso', male = stato === 'errore', spento = stato === 'spento';
    l += (liv(stato) - l) * 0.35;
    const col = male ? '255,122,122' : '56,182,255', forza = spento ? 0.35 : 1;
    g.clearRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2);
    // alone
    const al = g.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.05);
    al.addColorStop(0, `rgba(${col},${(0.16 + l * 0.22) * forza})`); al.addColorStop(1, `rgba(${col},0)`); g.fillStyle = al; g.fillRect(-W / 2, -H / 2, W, H);
    // anello di tacche
    const N = 72; giro += fermo ? 0 : pensa ? 0.03 : 0.0015; g.lineCap = 'round'; g.lineWidth = Math.max(1.5, R * 0.014);
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2 - Math.PI / 2, onda = 0.5 + 0.5 * Math.sin(i * 0.7 + t * 6) * Math.cos(i * 0.31 - t * 4);
      let lung = 0.045, luce = 0.4;
      if (ascolta || parla) { lung += l * onda * 0.13; luce = 0.45 + l * onda * 0.6; }
      if (pensa) { const d = ((i / N - giro / 6.283) % 1 + 1) % 1; luce = 0.12 + 0.88 * Math.pow(1 - d, 5); }
      const r1 = ascolta ? R * (0.97 - lung) : R * 0.83, r2 = ascolta ? R * 0.97 : R * (0.83 + lung);
      g.strokeStyle = `rgba(${col},${Math.min(1, luce) * forza})`; g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke();
    }
    // sagoma a goccia che respira
    const resp = fermo ? 0 : Math.sin(t * 1.5) * 0.012, s = R * (0.6 + resp + (parla ? l * 0.03 : 0)); g.translate(0, fermo ? 0 : Math.sin(t * 1.1) * R * 0.015);
    if (pensa && !fermo) g.rotate(Math.sin(t * 1.6) * 0.05);
    g.beginPath(); g.moveTo(0, -s * 1.12); g.bezierCurveTo(s * 0.42, -s * 0.98, s * 0.98, -s * 0.55, s * 0.98, s * 0.12); g.bezierCurveTo(s * 0.98, s * 0.72, s * 0.52, s, 0, s); g.bezierCurveTo(-s * 0.52, s, -s * 0.98, s * 0.72, -s * 0.98, s * 0.12); g.bezierCurveTo(-s * 0.98, -s * 0.55, -s * 0.42, -s * 0.98, 0, -s * 1.12); g.closePath();
    const f = g.createLinearGradient(0, -s, 0, s); f.addColorStop(0, '#0d3049'); f.addColorStop(0.55, '#061723'); f.addColorStop(1, '#020a10'); g.fillStyle = f; g.fill();
    g.strokeStyle = `rgba(${col},${0.75 * forza})`; g.lineWidth = Math.max(1.5, R * 0.012); g.stroke();
    // occhi
    if (t > battito + 0.16) battito = t + 2.2 + Math.random() * 3.5;
    const chiusi = !fermo && t > battito, mira = pensa ? [0.12 * Math.sin(t * 1.3), -0.13] : ascolta ? [0, 0.02] : [fermo ? 0 : 0.05 * Math.sin(t * 0.6), 0];
    occhi.x += (mira[0] - occhi.x) * 0.1; occhi.y += (mira[1] - occhi.y) * 0.1; occhi.a += ((chiusi || spento ? 0.1 : ascolta ? 1.2 : pensa ? 0.75 : 1) - occhi.a) * 0.4;
    g.fillStyle = male ? '#ffb4b4' : spento ? '#3f6f90' : '#c9edff'; g.shadowColor = `rgba(${col},.9)`; g.shadowBlur = spento ? 0 : R * 0.09;
    for (const v of [-1, 1]) { const w = s * 0.15, h = s * 0.4 * occhi.a; g.beginPath(); g.roundRect(v * s * 0.36 - w / 2 + occhi.x * s, -s * 0.12 - h / 2 + occhi.y * s, w, Math.max(h, 2), Math.min(w, h) / 2); g.fill(); }
    // la voce al posto della bocca
    g.beginPath(); const am = parla ? s * (0.02 + l * 0.17) : 0, lb = s * (parla ? 0.36 : 0.16);
    for (let i = 0; i <= 28; i++) { const k = i / 28 * 2 - 1, y = Math.sin(k * 9 + t * 15) * am * (1 - k * k) + (parla ? 0 : (male ? -1 : 1) * (1 - k * k) * s * 0.035); g[i ? 'lineTo' : 'moveTo'](k * lb, s * 0.48 + y); }
    g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(2, s * 0.035); g.stroke(); g.restore();
  }
  requestAnimationFrame(disegna);
  return { stato(s) { stato = s; }, livello(f) { liv = f; } };
})();
