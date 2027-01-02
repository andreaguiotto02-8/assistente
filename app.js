'use strict';
const VERSIONE = '0.6.1';
const CHIAVE_ACCESSO = 'assistente-accesso', CHIAVE_MODO = 'assistente-modo', CHIAVE_MANI = 'assistente-mani';
const $ = id => document.getElementById(id);
const PRONTO = 'Pronto', MASSIMO_MS = 60000, MINIMO_MS = 400, SILENZIO_MS = 8000, NIENTE_MS = 12000, RIPOSO_MS = 120000, FRESCO_MS = 180000;
const PAUSA_MS = 2000, PAUSA_LUNGA_MS = 3500, DISCORSO = 25, ASPETTA_DATI_MS = 1500, NESSUNO_MS = 15000, NOME_MS = 8000, ECO_MS = 500, VOCE_MIN = 3; // mani libere: silenzio che manda (piu' lungo se Otto parla gia' da 2,5 secondi: sta pensando; 29/12 e 2/01 lo interrompeva), attesa a vuoto prima di fermarsi, respiro dopo la voce di Willy, pezzi da 100 ms che contano come voce

// ---------- accesso (arriva dal QR del Lenovo: #s=server&c=codice) ----------
function leggiLink(t) {
  const h = new URLSearchParams(String(t).trim().replace(/^[^#]*#/, '')), s = h.get('s') || '', c = h.get('c') || '';
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec$/.test(s) && /^[\w-]{20,}$/.test(c) ? { server: s, codice: c } : null;
}
let accesso = null;
// dentro l'app Android (telefono/): da' il collegamento, il blocco dello schermo, la voce che legge. Nel browser non c'e' e tutto resta com'era
const Tel = window.Tel && typeof window.Tel.accesso === 'function' ? window.Tel : null, bloccato = () => !!Tel && Tel.bloccato();
try { accesso = Tel ? JSON.parse(Tel.accesso()) : JSON.parse(localStorage.getItem(CHIAVE_ACCESSO)); } catch {}
if (Tel && accesso && /^(si|no),(auto|semplice)$/.test(accesso.p) && !localStorage.getItem(CHIAVE_MANI) && !localStorage.getItem(CHIAVE_MODO)) { const p = accesso.p.split(','); localStorage.setItem(CHIAVE_MANI, p[0]); localStorage.setItem(CHIAVE_MODO, p[1]); } // l'app parte con le stesse scelte della pagina
if (location.hash.length > 1) { const n = leggiLink(location.hash); if (n) { accesso = n; localStorage.setItem(CHIAVE_ACCESSO, JSON.stringify(n)); } history.replaceState(null, '', location.pathname); }

async function server(azione, dati, ms = 25000) {
  const r = await fetch(accesso.server, { method: 'POST', body: JSON.stringify({ codice: accesso.codice, azione, ...dati, ...(bloccato() && { bloccato: true }) }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(ms) });
  const j = await r.json(); if (!j.ok) throw new Error(j.errore || 'server'); return j;
}

// ---------- schermata ----------
let stato = 'pronto';
const NOMI = { pronto: PRONTO, ascolto: 'Ti ascolto', penso: 'Ci penso', parlo: 'Rispondo', errore: 'Qualcosa non va', spento: 'Da collegare' };
let sveglio = null; // schermo acceso mentre si parla
async function schermo(si) {
  if (Tel) return Tel.schermo(si);
  if (!navigator.wakeLock) return;
  try { if (si && !sveglio) { sveglio = navigator.wakeLock.request('screen'); await sveglio; } else if (!si && sveglio) { const w = sveglio; sveglio = null; (await w).release(); } } catch { sveglio = null; }
}
function mostra(s, testo) { stato = s; schermo(s === 'ascolto' || s === 'penso' || s === 'parlo'); Figura.stato(s); $('stato').textContent = NOMI[s]; if (testo !== undefined) scrivi(testo); }
function scrivi(t) { // testo breve: solo l'ultima parte, a frasi intere se si puo'
  t = t.trim(); if (t.length > 170) { const c = t.slice(-170), k = c.search(/[.!?]\s/); t = k >= 0 && k < 110 ? c.slice(k + 2) : '…' + c.slice(c.indexOf(' ')); }
  $('testo').textContent = t;
}
function linea(ok, t) { $('punto').className = 'punto ' + (ok === null ? '' : ok ? 'ok' : 'ko'); $('collegamento').textContent = t; }
Figura.livello(s => s === 'ascolto' ? Audio2.livelloMic() : s === 'parlo' ? (vocePronta ? 0.35 + 0.3 * Math.sin(performance.now() / 90) : Audio2.livelloVoce()) : 0);
const ERRORI = { codice: 'Il codice non è più valido: ricollega il telefono dal Lenovo.', troppe: 'Per oggi ho finito le richieste gratuite. Riparto domani alle 9.', gemini: 'Gemini non risponde. Riprova tra un minuto.', microfono: 'Non posso usare il microfono: dammi il permesso nelle impostazioni del sito.', rete: 'Non riesco a collegarmi. Controlla internet e riprova.', audio: 'Non ho sentito bene. Riprova.' };
function sbaglio(e) {
  const m = /NotAllowed|NotFound|NotReadable/.test(e && e.name) ? 'microfono' : ERRORI[e && e.message] ? e.message : 'rete';
  libero = false; if (m === 'codice') { accesso = null; localStorage.removeItem(CHIAVE_ACCESSO); }
  if (m === 'microfono' || m === 'gemini' || m === 'audio') segnala('errore ' + m);
  mostra('errore', ERRORI[m]); linea(false, 'Non collegato');
  if (!accesso) $('attiva').showModal();
}

// ---------- utilita' ----------
function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
function daB64(t) { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function wav(pezzi) {
  const n = pezzi.reduce((a, p) => a + p.length, 0), u = new Uint8Array(44 + n), d = new DataView(u.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) u[o + i] = t.charCodeAt(i); };
  w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n, true);
  let o = 44; for (const p of pezzi) { u.set(p, o); o += p.length; } return u;
}

// ---------- voce in diretta ----------
let live = null, aprendo = null, turno = null, riposo = 0, falliti = 0, vocePronta = false;
const modo = () => localStorage.getItem(CHIAVE_MODO) === 'semplice' || falliti >= 2 ? 'semplice' : 'live';
let giroLive = 0; // un collegamento ancora in arrivo quando si chiude non vale piu': potrebbe avere i permessi di prima (telefono sbloccato)
function chiudiLive() { clearTimeout(riposo); giroLive++; aprendo = null; const l = live; live = null; if (l) { l.onclose = l.onmessage = l.onerror = null; l.close(); } if (accesso) linea(null, 'A riposo'); }
function riposa() { clearTimeout(riposo); riposo = setTimeout(() => { if (stato === 'pronto' || stato === 'errore') chiudiLive(); else riposa(); }, RIPOSO_MS); }
function apriLive() {
  if (live && live.readyState === 1) return Promise.resolve(live);
  if (aprendo) return aprendo;
  linea(null, 'Mi collego…');
  const io = giroLive, mio = aprendo = (async () => {
    const g = await server('live', { riserva: falliti > 0, v: 3 });
    if (io !== giroLive) throw new Error('chiuso');
    return await new Promise((ok, no) => {
      const w = new WebSocket(g.indirizzo + '?access_token=' + encodeURIComponent(g.gettone)); w.binaryType = 'arraybuffer';
      const scade = setTimeout(() => { w.onclose = null; w.close(); no(new Error('rete')); }, 12000);
      w.onopen = () => w.send(JSON.stringify({ setup: g.setup }));
      w.onclose = () => { clearTimeout(scade); no(new Error('rete')); if (live === w) { live = null; linea(null, 'A riposo'); if (turno && turno.modo === 'live' && turno.rilasciato) ripiega(turno); } };
      w.onmessage = m => {
        const j = JSON.parse(typeof m.data === 'string' ? m.data : new TextDecoder().decode(m.data));
        if (j.setupComplete) { clearTimeout(scade); if (io !== giroLive) { w.onclose = null; w.close(); return no(new Error('chiuso')); } live = w; w.nato = Date.now(); w.dati = g.dati; linea(true, 'Voce in diretta'); ok(w); return; }
        if (j.goAway) { w.vecchio = true; return; } // finisce la risposta, poi si ricollega ricordando il discorso
        if (j.usageMetadata && turno) consumo(turno.uso, j.usageMetadata);
        if (j.toolCall) strumenti(w, j.toolCall);
        if (j.serverContent) arriva(j.serverContent);
      };
    });
  })().finally(() => { if (aprendo === mio) aprendo = null; });
  mio.catch(() => {});
  return mio;
}
function arriva(s) {
  const t = turno; if (!t || t.modo !== 'live' || !t.rilasciato) return; // resti della risposta interrotta
  if (s.inputTranscription && s.inputTranscription.text) { t.domanda += s.inputTranscription.text; $('tua').textContent = t.domanda.trim(); }
  if (s.outputTranscription && s.outputTranscription.text) { t.risposta += s.outputTranscription.text; scrivi(t.risposta); }
  for (const p of (s.modelTurn && s.modelTurn.parts) || []) if (p.inlineData) {
    clearTimeout(t.attesa); if (!t.suono) { t.suono = true; mostra('parlo'); falliti = 0; }
    const suono = daB64(p.inlineData.data), rate = Number((/rate=(\d+)/.exec(p.inlineData.mimeType) || [])[1]) || 24000;
    t.uso.sr += suono.length / 2 / rate; Audio2.suona(suono, rate);
  }
  if (s.turnComplete && !t.inCorso && (t.suono || t.risposta)) {
    if (!t.ripresa && tronca(t.risposta) && live && live.readyState === 1) { // Gemini a volte si ferma a meta' frase: le si chiede una volta di finirla
      t.ripresa = true; clearTimeout(t.attesa); t.attesa = setTimeout(() => finita(t), 8000); segnala('risposta a meta, ripresa');
      manda(live, { activityStart: {} }); manda(live, { text: CONTINUA }); manda(live, { activityEnd: {} }); return;
    }
    finita(t);
  }
}
const CONTINUA = 'La tua ultima frase si è fermata a metà. Riprendi esattamente dal punto in cui si è interrotta e finisci la risposta, senza ripetere e senza scusarti.';
const tronca = r => { r = r.trim(); return r.length > 15 && !/[.!?…][»")\]]*$/.test(r); };
function finita(t) {
  if (turno === t) {
    clearTimeout(t.attesa); turno = null; const id = t.id;
    server('salva', { domanda: t.domanda.trim(), risposta: t.risposta.trim(), uso: usoDi(t) }).catch(() => {});
    setTimeout(() => { if (numero === id && stato !== 'errore') { mostra('pronto'); riascolta(id); } if (live && live.vecchio && !turno) chiudiLive(); }, Audio2.resta() * 1000 + 150);
    riposa();
  }
}
// Gemini chiede qualcosa (cercare nell'archivio, salvare una nota): lo fa il server, poi Gemini risponde con l'esito vero
async function strumenti(w, c) {
  const t = turno; if (!t || t.modo !== 'live' || !t.rilasciato) return;
  clearTimeout(t.attesa); t.inCorso = true;
  if (!t.suono) linea(true, 'Cerco…');
  const risposte = await Promise.all((c.functionCalls || []).map(async f => {
    let esito = { errore: 'collegamento non riuscito: di\' che non ci sei riuscito' };
    try { const r = await server('strumento', { nome: f.name, args: f.args || {}, turno: nascita + '-' + t.id, detto: t.domanda.trim().slice(-300), dati: w.dati }); esito = r.esito; if (r.fatto) t.fatto = r.fatto; if (r.avviso) t.avviso = r.avviso; } catch {}
    return { id: f.id, name: f.name, response: esito };
  }));
  t.inCorso = false; t.uso.c += risposte.length;
  if (turno !== t || w.readyState !== 1) return;
  linea(true, t.avviso || 'Voce in diretta');
  w.send(JSON.stringify({ toolResponse: { functionResponses: risposte } }));
  t.attesa = setTimeout(() => ripiega(t), 12000);
}
// Consumo di uno scambio: gettoni in entrata e uscita (testo, audio) e secondi di voce. Serve a stimare la spesa, niente contenuti
const nascita = Math.random().toString(36).slice(2, 10);
function consumo(u, m) {
  const conta = (v, tipo) => (v || []).reduce((a, x) => a + ((x.modality === 'AUDIO') === tipo ? x.tokenCount || 0 : 0), 0);
  u.it += m.promptTokensDetails ? conta(m.promptTokensDetails, false) : m.promptTokenCount || 0; u.ia += conta(m.promptTokensDetails, true);
  u.ot += conta(m.responseTokensDetails, false) + (m.thoughtsTokenCount || 0); u.oa += m.responseTokensDetails ? conta(m.responseTokensDetails, true) : m.responseTokenCount || 0;
}
const usoDi = t => ({ ...t.uso, sd: t.pezzi.reduce((a, p) => a + p.length, 0) / 32000 });
const segnala = (cosa, ms) => { if (accesso) server('evento', { cosa, ms }).catch(() => {}); };
const manda = (w, o) => w.send(JSON.stringify({ realtimeInput: o }));
const invia = (w, p) => manda(w, { audio: { data: b64(p), mimeType: 'audio/pcm;rate=16000' } });

// ---------- strada semplice ----------
function ripiega(t) {
  if (turno !== t) return; clearTimeout(t.attesa); falliti++; if (live) chiudiLive(); Audio2.zitto();
  segnala('voce in diretta caduta', Date.now() - t.inizio);
  if (t.fatto) { turno = null; mostra('pronto', t.fatto); return riascolta(t.id); } // gia' fatto: non ripete la richiesta
  if (t.suono) { turno = null; mostra('pronto', 'La risposta si è interrotta. Chiedimelo di nuovo.'); return riascolta(t.id); }
  semplice(t);
}
async function semplice(t) {
  t.modo = 'semplice'; mostra('penso'); linea(true, 'Voce semplice');
  try {
    const r = await server('semplice', { audio: b64(wav(t.pezzi)), mime: 'audio/wav' }, 60000);
    if (turno !== t) return; turno = null;
    $('tua').textContent = r.domanda; if (r.nota) linea(true, 'Nota salvata'); mostra('parlo', r.risposta); await leggi(r.risposta, t.id);
    if (numero === t.id) { mostra('pronto'); riascolta(t.id); }
  } catch (e) { if (turno === t) { turno = null; sbaglio(e); } }
}
let letto = null; // l'app ha finito di leggere
function leggi(testo, id) {
  if (Tel) return new Promise(ok => { const fine = () => { clearTimeout(z); letto = null; if (numero === id) vocePronta = false; ok(); }, z = setTimeout(fine, 5000 + testo.length * 110); letto = fine; vocePronta = true; Tel.leggi(testo); });
  return new Promise(ok => {
    if (!window.speechSynthesis) return ok();
    const u = new SpeechSynthesisUtterance(testo); u.lang = 'it-IT';
    const v = speechSynthesis.getVoices().filter(x => /^it/i.test(x.lang)); if (v.length) u.voice = v.find(x => /google|natural|neural/i.test(x.name)) || v[0];
    const fine = () => { clearTimeout(z); if (numero === id) vocePronta = false; ok(); }, z = setTimeout(fine, 3000 + testo.length * 110);
    u.onend = u.onerror = fine; vocePronta = true; speechSynthesis.speak(u);
  });
}

// ---------- tasto: un tocco accende il microfono, un altro lo spegne e manda ----------
let numero = 0, giu = false;
// Mani libere (Otto, 28/12): aperta l'app si parla, il silenzio manda, dopo la risposta il microfono si riapre. libero = conversazione in corso.
let libero = false;
const maniLibere = () => localStorage.getItem(CHIAVE_MANI) !== 'no';
function riascolta(id) { if (libero && numero === id) setTimeout(() => { if (libero && numero === id && !turno && !giu && stato === 'pronto' && !document.hidden && !document.querySelector('dialog[open]')) premi(); }, ECO_MS); }
function ferma(t) { libero = false; mostra('pronto', t); }
// all'apertura: parte da sola se il microfono e' gia' permesso e il telefono lascia usare l'audio, altrimenti basta un tocco
async function parti() {
  if (Tel && !Tel.davanti()) return; // l'app si ricarica anche da chiusa
  const nome = !!Tel && !!Tel.daNome && Tel.daNome();
  if (!maniLibere() && !nome || !accesso || turno || giu || stato !== 'pronto' || document.hidden || document.querySelector('dialog[open]')) return;
  const invito = () => { if (stato === 'pronto' && !turno) scrivi('Tocca una volta il tasto, poi parliamo senza toccare più niente.'); };
  if (!Tel) try { if ((await navigator.permissions.query({ name: 'microphone' })).state !== 'granted') return invito(); } catch { return invito(); }
  if (!await Audio2.libera()) return invito();
  if (!turno && !giu && stato === 'pronto' && !document.hidden && !document.querySelector('dialog[open]')) { premi(); if (nome && turno) { turno.nome = true; segnala('chiamato per nome'); } }
}
async function premi() {
  if (giu || !accesso) { if (!accesso) $('attiva').showModal(); return; }
  giu = true; $('parla').classList.add('giu'); libero = maniLibere(); $('etichetta').textContent = libero ? 'Ti ascolto' : 'Tocca per inviare';
  if (turno) clearTimeout(turno.attesa);
  if (stato === 'parlo') segnala('risposta interrotta da otto', Math.round(Audio2.resta() * 1000));
  Audio2.zitto(); vocePronta = false; clearTimeout(riposo);
  const t = turno = { id: ++numero, modo: modo(), pezzi: [], mandati: 0, inizio: Date.now(), domanda: '', risposta: '', rilasciato: false, suono: false, libero, parlato: 0, voce: 0, w: null, uso: { it: 0, ia: 0, ot: 0, oa: 0, sr: 0, c: 0 } };
  if (!t.libero) t.limite = setTimeout(() => rilascia(), MASSIMO_MS);
  mostra('ascolto', ''); $('tua').textContent = '';
  if (navigator.vibrate) navigator.vibrate(12);
  if (live && (live.vecchio || Date.now() - live.nato > FRESCO_MS)) chiudiLive(); // si ricollega con i dati di adesso, ricordando il discorso
  if (t.modo === 'live' && live && live.dati !== undefined) t.fresco = rinfresca(t, live); // discorso gia' aperto: mentre Otto parla si chiede se l'Officina e' cambiata
  if (t.modo === 'live') t.collegato = apriLive().then(w => { if (turno !== t) return; t.w = w; svuota(t); }, e => { t.errore = e; });
  t.microfono = Audio2.ascolta(p => { t.pezzi.push(p); silenzio(t); if (t.libero && t.parlato < VOCE_MIN && t.pezzi.length > 8) t.pezzi.shift(); if (t.w) svuota(t); }); // a mani libere il silenzio prima della voce si butta
  try { await t.microfono; if (!giu && turno !== t) Audio2.smetti(); } catch (e) { if (turno === t) { turno = null; molla(); clearTimeout(t.limite); sbaglio(e); } }
}
// I dati nuovi entrano nel discorso insieme alla domanda: cosi' Willy sa anche quello che e' successo un minuto fa
function rinfresca(t, w) {
  return server('fresco', { ha: w.dati }, 8000).then(r => {
    if (!r.testo) return; w.novita = { dati: r.dati, testo: r.testo }; if (turno === t && t.aperto && !t.rilasciato) novita(w);
  }, () => {});
}
function novita(w) { const n = w.novita; if (!n) return; w.novita = null; w.dati = n.dati; manda(w, { text: 'AGGIORNAMENTO AUTOMATICO, non è Otto che parla.\n' + n.testo + '\nFINE AGGIORNAMENTO. Adesso rispondi solo alla domanda a voce di Otto.' }); }
// Otto si e' dimenticato il secondo tocco: dopo un silenzio lungo il microfono si spegne da solo
function silenzio(t) {
  if (!giu || turno !== t) return;
  const l = Audio2.livelloMic(), ora = Date.now();
  t.fondo = t.fondo === undefined ? Math.min(l, 0.05) : l < t.fondo ? l : t.fondo + (l - t.fondo) * 0.003; // rumore della stanza. Piano: se sale in fretta, in una frase lunga scambia la voce di Otto per rumore e lo interrompe (2/01)
  const parla = l > Math.max(0.1, Math.min(t.fondo * 2.5, 0.5));
  if (parla) t.voce = ora;
  if (t.libero) { // un colpo o un rumore breve non conta come voce
    if (parla) t.parlato++;
    if (parla && t.parlato === VOCE_MIN) t.limite = setTimeout(() => rilascia(), MASSIMO_MS);
    if (t.parlato < VOCE_MIN) { if (!parla && t.parlato && ora - t.voce > 700) t.parlato = 0; if (ora - t.inizio > (t.nome ? NOME_MS : NESSUNO_MS)) rilascia(true); }
    else if (ora - t.voce > (t.parlato > DISCORSO ? PAUSA_LUNGA_MS : PAUSA_MS)) rilascia();
    return;
  }
  if (t.voce ? ora - t.voce > SILENZIO_MS : ora - t.inizio > NIENTE_MS) rilascia(!t.voce);
}
function svuota(t) {
  if (turno !== t || t.w.readyState !== 1 || t.libero && t.parlato < VOCE_MIN) return;
  if (!t.aperto) { t.aperto = true; manda(t.w, { activityStart: {} }); novita(t.w); }
  while (t.mandati < t.pezzi.length) invia(t.w, t.pezzi[t.mandati++]);
}
function molla() { giu = false; $('parla').classList.remove('giu'); $('etichetta').textContent = 'Tocca e parla'; }
async function rilascia(niente) {
  if (!giu) return; molla();
  const t = turno; if (!t) return; clearTimeout(t.limite);
  if (!niente) mostra('penso');
  try { await t.microfono; } catch { return; }
  await Audio2.smetti();
  if (turno !== t) return;
  if (niente || t.pezzi.length < 3) { if (t.w) { chiudiLive(); } turno = null; if (t.nome) { segnala('chiamato per nome a vuoto'); mostra('pronto', ''); libero = false; return Tel.via(); } // attivato per sbaglio: si torna a prima
    if (t.libero) return ferma('Sono in pausa. Tocca il tasto quando vuoi parlare.'); return mostra('pronto', 'Non ho sentito niente. Tocca il tasto, parla e tocca di nuovo.'); }
  if (t.modo !== 'live') return semplice(t);
  await t.collegato;
  if (turno !== t) return;
  if (!t.w || t.w.readyState !== 1) { if (t.errore && /^(codice|troppe)$/.test(t.errore.message)) { turno = null; return sbaglio(t.errore); } return ripiega(t); }
  if (t.fresco) await Promise.race([t.fresco, new Promise(r => setTimeout(r, ASPETTA_DATI_MS))]); // domanda cortissima: un attimo per i dati nuovi
  if (turno !== t) return; if (t.w.readyState !== 1) return ripiega(t);
  svuota(t); novita(t.w); t.rilasciato = true; manda(t.w, { activityEnd: {} });
  t.attesa = setTimeout(() => ripiega(t), 9000);
}
const tasto = $('parla');
tasto.addEventListener('click', () => {
  if (!giu) return premi();
  if (turno && Date.now() - turno.inizio < MINIMO_MS) return; // doppio tocco per sbaglio
  rilascia(turno && turno.libero && turno.parlato < VOCE_MIN); // a mani libere, senza aver parlato, il tocco mette in pausa
});
tasto.addEventListener('keydown', e => { if (e.repeat) e.preventDefault(); });
tasto.addEventListener('contextmenu', e => e.preventDefault());
// app non piu' davanti: microfono spento, niente voce, collegamento chiuso
function chiudi() {
  libero = false; if (letto) letto(); if (Tel) Tel.zitto();
  if (turno) { clearTimeout(turno.attesa); clearTimeout(turno.limite); turno = null; }
  numero++; molla(); Audio2.smetti(); Audio2.zitto(); chiudiLive(); if (accesso) mostra('pronto');
}
document.addEventListener('visibilitychange', () => { if (document.hidden) chiudi(); else if (!Tel) parti(); });
// l'app Android avvisa quando si apre, si chiude o ha finito di leggere
function barra() {
  const b = bloccato(), fare = Tel && accesso ? b ? 'Sblocca per note e modifiche' : Tel.assistente() ? '' : 'Metti Willy al posto di Google' : '';
  $('apri-info').hidden = b; $('tel-fare').hidden = !fare; $('tel-fare').textContent = fare;
}
function riprendi() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem('assistente-ricordo')); } catch {} if (!r) return;
  if (bloccato()) { r[2] = []; sessionStorage.setItem('assistente-ricordo', JSON.stringify(r)); return; } // usato da bloccato: poi i riquadri vecchi non servono piu'
  sessionStorage.removeItem('assistente-ricordo');
  $('tua').textContent = r[0]; $('testo').textContent = r[1]; if (Tel.daTasto && Tel.daTasto()) return; // chiamato col tasto: si parla subito
  for (const x of r[2]) if ($(x) && !$(x).open) { if (x === 'note') $('apri-note').click(); else $(x).showModal(); }
}
let eraBloccato = bloccato();
if (Tel) window.telefono = cosa => {
  if (cosa === 'letto') return void (letto && letto());
  // chiusa: niente discorsi o note a vista, il telefono puo' finire in mano ad altri
  // tornano com'erano, come sul sito, solo a telefono sbloccato
  if (cosa === 'chiuso') {
    chiudi(); const v = [...document.querySelectorAll('dialog[open]')].filter(d => d.id !== 'attiva'); if ($('tua').textContent || $('testo').textContent || v.length) sessionStorage.setItem('assistente-ricordo', JSON.stringify([$('tua').textContent, $('testo').textContent, v.map(d => d.id)]));
    for (const d of v) d.close(); $('tua').textContent = ''; $('testo').textContent = ''; return;
  }
  if (eraBloccato !== bloccato()) { eraBloccato = bloccato(); if (turno) chiudi(); else chiudiLive(); } // cambia cio' che Willy puo' fare
  if (stato === 'errore' && accesso) mostra('pronto', '');
  riprendi();
  barra(); parti();
};
$('tel-fare').onclick = () => { if (bloccato()) { chiudi(); Tel.sblocca(); } else Tel.scegliAssistente(); };

// ---------- informazioni ----------
async function leggiStato() {
  const s = await server('stato');
  $('i-riassunto').textContent = s.riassunto_il || 'non ancora arrivati'; $('i-live').textContent = s.oggi.live; $('i-semplici').textContent = s.oggi.semplici; $('i-scambi').textContent = s.scambi; return s;
}
$('versione').textContent = VERSIONE;
// «Ehi Willy» (Otto, 29/12): c'e' solo nell'app Android 0.3.0 o piu' nuova. Il nome lo riconosce il telefono, qui si accende e si spegne
function vediEhi() {
  if (!Tel || !Tel.ehi) return; const [si, sente, guaio] = Tel.ehi().split(','); $('ehi').hidden = bloccato(); $('ehi-si').checked = si === 'si'; $('ehi-sente').value = sente;
  const n = si !== 'si' ? '' : guaio ? 'Su questo telefono non parte: dillo nella chat (' + guaio + ').' : Tel.assistente() ? '' : 'Per funzionare Willy deve essere al posto di Google.'; $('ehi-nota').textContent = n; $('ehi-nota').hidden = !n;
}
$('ehi-si').onchange = $('ehi-sente').onchange = () => { Tel.scegliEhi($('ehi-si').checked, $('ehi-sente').value); setTimeout(vediEhi, 300); };
let sicuro = 0;
function tastoDimentica(t) { clearTimeout(sicuro); sicuro = 0; $('dimentica').textContent = t || 'Dimentica il discorso'; }
$('apri-info').onclick = () => { if (!accesso) return $('attiva').showModal(); if (giu && turno && turno.libero) rilascia(true); tastoDimentica(); vediEhi(); $('info').showModal(); leggiStato().catch(() => { $('i-riassunto').textContent = 'non leggibili ora'; }); };
async function leggiNote() {
  const v = $('elenco-note'); v.textContent = 'Un attimo…';
  try {
    const { note } = await server('note'); v.textContent = note.length ? '' : 'Ancora nessuna. Tocca il tasto e di\': «Segna che…»';
    for (const n of note) {
      const r = document.createElement('div'), d = document.createElement('div'), p = document.createElement('p'), s = document.createElement('small'), b = document.createElement('button');
      r.className = 'nota'; p.textContent = n.testo; s.textContent = `${n.tipo} · ${n.il}`; b.textContent = 'Togli'; let z = 0;
      b.onclick = async () => {
        if (!z) { b.textContent = 'Sicuro?'; z = setTimeout(() => { z = 0; b.textContent = 'Togli'; }, 4000); return; }
        clearTimeout(z); b.disabled = true; try { await server('togli_nota', { id: n.id }); chiudiLive(); leggiNote(); } catch { z = 0; b.disabled = false; b.textContent = 'Riprova'; }
      };
      d.append(p, s); r.append(d, b); v.append(r);
    }
  } catch { v.textContent = 'Non riesco a leggerle ora. Riprova.'; }
}
$('apri-note').onclick = () => { $('info').close(); $('note').showModal(); leggiNote(); };
$('apri-tel').onclick = () => { $('info').close(); $('tel').showModal(); };
$('chiudi-tel').onclick = () => $('tel').close();
// passa il collegamento solo all'app con quel nome esatto; se non c'e' ancora, si resta qui
$('tel-collega').onclick = () => { if (accesso) location.href = `intent://collega#Intent;scheme=willy;package=it.otto.willytel;S.s=${encodeURIComponent(accesso.server)};S.c=${encodeURIComponent(accesso.codice)};S.p=${encodeURIComponent((maniLibere() ? 'si' : 'no') + ',' + (localStorage.getItem(CHIAVE_MODO) === 'semplice' ? 'semplice' : 'auto'))};S.browser_fallback_url=${encodeURIComponent(location.origin + location.pathname)};end`; };
$('chiudi-note').onclick = () => $('note').close();
$('chiudi-info').onclick = () => $('info').close();
$('dimentica').onclick = async () => {
  if (!sicuro) { tastoDimentica('Tocca ancora per confermare'); sicuro = setTimeout(tastoDimentica, 4000); return; }
  tastoDimentica('Un attimo…'); try { await server('dimentica'); chiudiLive(); $('i-scambi').textContent = '0'; tastoDimentica('Fatto: discorso dimenticato'); } catch { tastoDimentica('Non riuscito: riprova'); }
};
for (const r of document.getElementsByName('modo')) { r.checked = r.value === (localStorage.getItem(CHIAVE_MODO) || 'auto'); r.onchange = () => { localStorage.setItem(CHIAVE_MODO, r.value); falliti = 0; chiudiLive(); }; }
$('mani').checked = maniLibere(); $('mani').onchange = () => { localStorage.setItem(CHIAVE_MANI, $('mani').checked ? 'si' : 'no'); libero = false; };
$('attiva').addEventListener('cancel', e => e.preventDefault());
if (Tel) { $('apri-tel').hidden = true; $('attiva-come').textContent = 'Apri Willy come hai sempre fatto, poi impostazioni in alto, «Willy al posto di Google», «Collega l\'app».'; $('link').hidden = true; $('usa-link').textContent = 'Apri la pagina di Willy'; $('versione').textContent += ' · app ' + Tel.versione(); }
$('usa-link').onclick = () => {
  if (Tel) return Tel.apriPagina();
  const n = leggiLink($('link').value); $('link').value = '';
  if (!n) { $('attiva-errore').textContent = 'Questo collegamento non è quello giusto.'; return; }
  accesso = n; localStorage.setItem(CHIAVE_ACCESSO, JSON.stringify(n)); $('attiva').close(); avvia().then(parti);
};
async function avvia() {
  if (!accesso) { mostra('spento', ''); $('attiva').showModal(); return; }
  mostra('pronto'); linea(null, 'Controllo…');
  try { await leggiStato(); linea(true, 'Collegato'); } catch (e) { sbaglio(e); }
}
// Notifiche: Willy non ne manda. Ma su Android 13+ aprire un'app installata da' il SUO permesso a tutto l'indirizzo del sito: senza, si spengono anche quelle della Centrale
const CHIAVE_AVVISI = 'assistente-avvisi-dopo';
function controllaAvvisi() {
  if (!accesso || !('Notification' in window) || !matchMedia('(display-mode: standalone)').matches || Notification.permission === 'granted') return;
  if (Date.now() < Number(localStorage.getItem(CHIAVE_AVVISI) || 0)) return;
  if (Notification.permission === 'denied') { $('avvisi-testo').textContent = 'Le notifiche di Willy sono spente e così si spengono anche quelle della Centrale. Accendile dal telefono: Impostazioni, App, Willy (o Gilda, il vecchio nome), Notifiche.'; $('avvisi-si').hidden = true; $('avvisi-no').textContent = 'Ho capito'; }
  $('avvisi').showModal();
}
for (const d of ['avvisi', 'info', 'note', 'tel']) $(d).addEventListener('close', () => setTimeout(parti, 300));
const rimanda = g => localStorage.setItem(CHIAVE_AVVISI, Date.now() + g * 86400000);
$('avvisi-si').onclick = async () => { try { if (await Notification.requestPermission() !== 'granted') rimanda(7); } catch {} $('avvisi').close(); };
$('avvisi-no').onclick = () => { rimanda(7); $('avvisi').close(); };
if (Tel) barra();
avvia().then(controllaAvvisi).then(parti);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
