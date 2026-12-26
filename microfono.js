// Microfono -> pezzi da 100 ms, PCM 16 bit 16 kHz
class Microfono extends AudioWorkletProcessor {
  constructor() { super(); this.passo = sampleRate / 16000; this.pos = 0; this.prec = 0; this.b = new Int16Array(1600); this.n = 0; this.e = 0;
    this.port.onmessage = () => { if (this.n) this.manda(); this.port.postMessage('finito'); }; }
  manda() { const p = this.b.slice(0, this.n); this.port.postMessage({ pcm: p.buffer, livello: Math.sqrt(this.e / this.n) }, [p.buffer]); this.n = 0; this.e = 0; }
  process(ingressi) {
    const c = ingressi[0][0]; if (!c) return true;
    // ricampionamento lineare; a passo 1 (16 kHz gia' dal telefono) copia e basta
    while (this.pos < c.length) {
      const i = Math.floor(this.pos), f = this.pos - i, a = i ? c[i - 1] : this.prec, v = Math.max(-1, Math.min(1, a + (c[i] - a) * f));
      this.b[this.n++] = v * 32767; this.e += v * v; this.pos += this.passo;
      if (this.n === 1600) this.manda();
    }
    this.pos -= c.length; this.prec = c[c.length - 1];
    return true;
  }
}
registerProcessor('microfono', Microfono);
