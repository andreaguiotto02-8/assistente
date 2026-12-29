'use strict';
/* Microfono e altoparlante. Il microfono e' acceso solo tra il primo e il secondo tocco (o fino a un silenzio); a mani libere si riapre dopo ogni risposta, mai mentre Willy parla: poi la traccia viene spenta. */
const Audio2 = (() => {
  let ctx, flusso, nodo, sorgente, suPezzo = null, uscita, analisi, fine = 0, attivi = new Set(), livMic = 0, svuotato = null, giro = 0;
  async function sveglia() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      analisi = ctx.createAnalyser(); analisi.fftSize = 512; uscita = ctx.createGain(); uscita.connect(analisi); analisi.connect(ctx.destination);
      await ctx.audioWorklet.addModule('microfono.js');
    }
    if (ctx.state !== 'running') await ctx.resume();
  }
  // true se il telefono lascia usare l'audio senza un tocco: resume() altrimenti resta in attesa per sempre
  async function libera() { try { await Promise.race([sveglia(), new Promise(r => setTimeout(r, 1500))]); } catch {} return !!ctx && ctx.state === 'running'; }
  function spegni() { if (flusso) flusso.getTracks().forEach(t => t.stop()); if (sorgente) sorgente.disconnect(); if (nodo) { nodo.port.onmessage = null; nodo.disconnect(); } flusso = sorgente = nodo = null; livMic = 0; }
  async function ascolta(cb) {
    const io = ++giro; await sveglia(); if (io !== giro) return; spegni();
    const f = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (io !== giro) return f.getTracks().forEach(t => t.stop()); // nel frattempo si e' riaperto: di microfoni ne resta uno solo
    flusso = f; suPezzo = cb;
    sorgente = ctx.createMediaStreamSource(f); nodo = new AudioWorkletNode(ctx, 'microfono', { numberOfOutputs: 0 });
    nodo.port.onmessage = m => { if (m.data === 'finito') { if (svuotato) svuotato(); return; } livMic = m.data.livello; if (suPezzo) suPezzo(new Uint8Array(m.data.pcm)); };
    sorgente.connect(nodo);
  }
  async function smetti() {
    if (nodo) { const n = nodo; await Promise.race([new Promise(r => { svuotato = r; n.port.postMessage('fine'); }), new Promise(r => setTimeout(r, 250))]); if (nodo !== n) return; svuotato = null; } // riaperto mentre si chiudeva: il microfono nuovo resta acceso
    suPezzo = null; spegni();
  }
  function suona(byte, hz) {
    const n = byte.length >> 1, d = new DataView(byte.buffer, byte.byteOffset, n * 2), b = ctx.createBuffer(1, n, hz), c = b.getChannelData(0);
    for (let i = 0; i < n; i++) c[i] = d.getInt16(i * 2, true) / 32768;
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(uscita);
    if (fine < ctx.currentTime + 0.05) fine = ctx.currentTime + 0.12; // piccola scorta contro i vuoti di rete
    s.start(fine); fine += b.duration; attivi.add(s); s.onended = () => attivi.delete(s);
  }
  function zitto() { for (const s of attivi) { s.onended = null; try { s.stop(); } catch {} } attivi.clear(); fine = 0; if (window.speechSynthesis) speechSynthesis.cancel(); }
  const buf = new Uint8Array(512);
  return {
    sveglia, libera, ascolta, smetti, suona, zitto,
    resta: () => ctx ? Math.max(0, fine - ctx.currentTime) * (attivi.size ? 1 : 0) : 0,
    livelloMic: () => Math.min(1, livMic * 7),
    livelloVoce: () => { if (!analisi || !attivi.size) return 0; analisi.getByteTimeDomainData(buf); let e = 0; for (const v of buf) e += (v - 128) ** 2; return Math.min(1, Math.sqrt(e / buf.length) / 26); }
  };
})();
