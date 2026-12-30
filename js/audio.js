// MeLab — аудиодвижок: адаптивный AudioContext под частоту FLAC, чистый тракт для файлов, компрессор только для синтезатора.
import { DB, save, byId, albumOf, artistOf, incPlay, Bus } from './store.js';
import { rng, Covers } from './covers.js';
import { Files } from './files.js';

const mf = m => 440 * Math.pow(2, (m - 69) / 12);

// Читаем реальную частоту дискретизации из заголовка FLAC (первые 21 байт)
async function readFlacRateFromUrl(url) {
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-20' } });
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 21) return null;
    const v = new DataView(buf);
    if (v.getUint32(0) !== 0x664C6143) return null; // 'fLaC'
    if ((v.getUint8(4) & 0x7F) !== 0) return null;  // STREAMINFO
    return (v.getUint8(18) << 12) | (v.getUint8(19) << 4) | (v.getUint8(20) >> 4);
  } catch {
    return null;
  }
}

// --- генеративный трек (демо-записи звучат по-настоящему) ---
class GenTrack {
  constructor(seed, genre, dur){
    const r = rng(seed * 31337 + 7);
    this.dur = dur; this.genre = genre; this.r = r;
    this.tempo = genre === 'Ambient' ? 62 + r() * 14 : genre === 'Indie rock' ? 96 + r() * 30 : 104 + r() * 26;
    this.stepDur = 60 / this.tempo / 4;
    const roots = [45, 43, 41, 48, 40]; this.root = roots[Math.floor(r() * roots.length)];
    this.major = genre === 'Indie pop' || genre === 'Synth pop' || genre === 'Dream pop';
    this.scale = this.major ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
    const progs = this.major ? [[0, 5, 3, 4], [0, 3, 4, 5], [0, 4, 5, 3]] : [[0, 5, 3, 6], [0, 3, 5, 6], [0, 6, 3, 5]];
    this.prog = progs[Math.floor(r() * progs.length)];
    this.arpPat = [0, 1, 2, 1, 0, 2, 1, 2]; this.hatVel = Array.from({ length: 16 }, () => .3 + r() * .7);
    this.nodes = []; this.timer = null; this.offset = 0; this.startedAt = 0; this.onended = null;
  }
  chordDeg(bar){ return this.prog[bar % this.prog.length] }
  note(deg, oct = 0){ const s = this.scale; const d = ((deg % 7) + 7) % 7;
    return this.root + s[d] + 12 * (oct + Math.floor(deg / 7)) }
  start(ctx, dest, offset = 0){
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = .9; this.out.connect(dest);
    this.dly = ctx.createDelay(1); this.dly.delayTime.value = this.stepDur * 3;
    this.fb = ctx.createGain(); this.fb.gain.value = .32;
    this.dlyF = ctx.createBiquadFilter(); this.dlyF.type = 'lowpass'; this.dlyF.frequency.value = 1900;
    this.dly.connect(this.dlyF); this.dlyF.connect(this.fb); this.fb.connect(this.dly);
    this.wet = ctx.createGain(); this.wet.gain.value = .3; this.dlyF.connect(this.wet); this.wet.connect(this.out);
    this.offset = offset; this.startedAt = ctx.currentTime;
    this.step = Math.floor(offset / this.stepDur); this.nextT = ctx.currentTime + .06;
    this.timer = setInterval(() => this.tick(), 25);
  }
  pos(){ return this.offset + (this.ctx.currentTime - this.startedAt) }
  tick(){
    if (this.pos() >= this.dur) { const f = this.onended; this.stop(); f && f(); return }
    while (this.nextT < this.ctx.currentTime + .16) { this.schedule(this.step, this.nextT); this.step++; this.nextT += this.stepDur }
  }
  reg(src, stopAt){ this.nodes.push(src); src.onended = () => { const i = this.nodes.indexOf(src); if (i >= 0) this.nodes.splice(i, 1) };
    try { src.stop(stopAt) } catch {} }
  tone(t, midi, dur, type, vol, cutoff, send = 0){
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    o.type = type; o.frequency.value = mf(midi); f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012);
    g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(f); f.connect(g); g.connect(this.out);
    if (send) { const s = this.ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(this.dly) }
    o.start(t); this.reg(o, t + dur + .1);
  }
  pad(t, midis, dur){
    midis.forEach((m, i) => { [-6, 6].forEach(det => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = mf(m); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 750 + i * 120;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.028, t + dur * .3);
      g.gain.setValueAtTime(.028, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(f); f.connect(g); g.connect(this.out); o.start(t); this.reg(o, t + dur + .1);
    }) });
  }
  noise(t, dur, vol, hp, bp){
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = bp || hp;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t); this.reg(s, t + dur + .05);
  }
  schedule(s, t){
    const st = s % 16, bar = Math.floor(s / 16), deg = this.chordDeg(bar), r = this.r;
    const amb = this.genre === 'Ambient';
    if (st === 0) this.pad(t, [this.note(deg, 1), this.note(deg + 2, 1), this.note(deg + 4, 1)], this.stepDur * 16);
    if (!amb) {
      const kick = this.genre === 'Indie rock' ? [0, 8, 10] : [0, 4, 8, 12];
      if (kick.includes(st)) { const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + .12);
        g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
        o.connect(g); g.connect(this.out); o.start(t); this.reg(o, t + .3) }
      if (st === 4 || st === 12) this.noise(t, .14, .22, 0, 1800);
      if (st % 2 === 0) this.noise(t, .05, .05 * this.hatVel[st], 8000);
      if (st % 4 === 0) this.tone(t, this.note(deg, 0), .34, 'sawtooth', .16, 320);
      if (st % 2 === 1 || this.genre !== 'Indie rock') {
        const ad = deg + this.arpPat[(s >> 1) % 8] + (st % 8 === 6 ? 7 : 0);
        this.tone(t, this.note(ad, 2), .16, 'square', .055, 2400, .5);
      }
      if (st === 0 && bar % 2 === 1 && r() > .35) this.tone(t, this.note(deg + Math.floor(r() * 5), 3), this.stepDur * 7, 'triangle', .07, 3200, .7);
    } else if (st === 8 && r() > .4) this.tone(t, this.note(deg + Math.floor(r() * 4), 3), this.stepDur * 10, 'sine', .06, 2600, .8);
  }
  stop(){ clearInterval(this.timer); this.timer = null;
    this.nodes.forEach(n => { try { n.stop() } catch {} }); this.nodes = [];
    const o = this.out; if (o) { try { o.gain.setTargetAtTime(0, this.ctx.currentTime, .03); setTimeout(() => o.disconnect(), 200) } catch {} } }
}

// --- плеер ---
export const Player = {
  ctx: null, master: null, synthBus: null, analyser: null, el: null, elSrc: null,
  gen: null, score: null, scoreGain: null, current: null, queue: [], qi: -1, queueSource: null,
  shuffle: false, repeat: 0, playing: false, _vol: .8, _muted: false, _playSeq: 0,

  init(){
    this._vol = DB.settings.vol ?? .8;
    this._muted = !!DB.settings.muted;
    this._createAudioEl();
  },

  _createAudioEl(){
    if (this.el) {
      const old = this.el;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    const el = new Audio();
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.addEventListener('ended', () => { if (this.el === el) this.next(); });
    el.addEventListener('error', () => {
      if (this.el !== el || this.current?.src !== 'file' || !el.getAttribute('src')) return;
      if (this._fileBusy || this._fileFix) return;
      const t = this.current, url = el.getAttribute('src');
      this._playFixed(t, this._playSeq, url).catch(() => this.fileFail(el.error));
    });
    this.el = el;
  },

  async _rebuildContext(sampleRate = null){
    const activeScoreSeed = this.score ? this._scoreSeed : null;
    if (this.score) this.stopScore();

    if (this.ctx) {
      try { await this.ctx.close(); } catch {}
    }

    const Ctx = window.AudioContext || window.webkitAudioContext;
    const opts = { latencyHint: 'playback' };
    if (sampleRate) opts.sampleRate = sampleRate;

    try {
      this.ctx = new Ctx(opts);
    } catch {
      this.ctx = new Ctx({ latencyHint: 'playback' });
    }

    this.master = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = .35;

    // Чистый тракт для музыки: master -> analyser -> destination (без компрессии)
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Отдельная шина с компрессором ТОЛЬКО для генеративных демо-треков
    this.synthBus = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.knee.value = 18;
    this.synthBus.connect(comp);
    comp.connect(this.master);

    // Пересоздаём HTMLAudioElement: старый навсегда привязан к закрытому контексту
    this._createAudioEl();
    this.elSrc = this.ctx.createMediaElementSource(this.el);
    this.elSrc.connect(this.master);
    this.applyVol();

    if (activeScoreSeed !== null) {
      this.startScore(activeScoreSeed);
    }
  },

  async ensure(desiredRate = null){
    if (!this.ctx || this.ctx.state === 'closed' || (desiredRate && this.ctx.sampleRate !== desiredRate)) {
      await this._rebuildContext(desiredRate);
    }
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch {}
    }
  },

  applyVol(){
    if (this.master) this.master.gain.value = this._muted ? 0 : this._vol;
    if (this.el) this.el.volume = 1;
    DB.settings.vol = this._vol;
    DB.settings.muted = this._muted;
    save();
  },

  setVol(v){ this._vol = Math.min(1, Math.max(0, v)); if (this._vol > 0) this._muted = false; this.applyVol(); Bus.emit('vol') },
  mute(){ this._muted = !this._muted; this.applyVol(); Bus.emit('vol') },
  vol(){ return this._muted ? 0 : this._vol },

  async playTrack(t, queue, idx){
    if (!t) return;
    const seq = ++this._playSeq;
    this.stopGen();
    this.stopScore();
    this._fileRate = null; this._fileFix = false; this._fileBusy = false;

    if (queue) {
      this.queue = queue;
      this.qi = idx ?? queue.findIndex(x => x.id === t.id);
      this.queueSource = null;
    } else if (!this.queue.some(x => x.id === t.id)) {
      this.queue = [t];
      this.qi = 0;
    } else {
      this.qi = this.queue.findIndex(x => x.id === t.id);
    }

    this.current = t;
    this.playing = true;

    if (this._bitOn() && t.src === 'file') {
      if (await this._bitPlay(t, 0)) { incPlay(t.id); this.media(t); }
      Bus.emit('track');
      return;
    }

    if (t.src === 'file') {
      if (!Files.ready(t.fid)) {
        this.playing = false;
        Bus.emit('toast', { msg: 'Нужно восстановить доступ к папке в Настройках', type: 'err' });
        Bus.emit('goto', '#/settings');
        return;
      }
      try {
        await this._playFile(t, seq);
      } catch (e) {
        console.error('[MeLab] playTrack failed:', e);
        if (seq === this._playSeq) {
          this.playing = false;
          this.fileFail(this.el && this.el.error);
        }
        return;
      }
    } else {
      await this.ensure(null);
      if (seq !== this._playSeq) return;

      this.el.pause();
      this.el.removeAttribute('src');
      this.gen = new GenTrack(t.seed, t.genre, t.dur);
      this.gen.onended = () => this.next();
      this.gen.start(this.ctx, this.synthBus, 0);
    }

    incPlay(t.id);
    this.media(t);
    Bus.emit('track');
  },

  async _tryPlay(url, seq, rate){
    await this.ensure(rate);
    if (seq !== this._playSeq) return false;
    this.el.src = url;
    this.el.load();
    await this.el.play();
    return true;
  },
  async _playFile(t, seq){
    this._fileBusy = true;
    try {
      const url = await Files.url(t.fid);
      if (seq !== this._playSeq) return;
      let rate = await readFlacRateFromUrl(url);
      if (seq !== this._playSeq) return;
      if (rate && (rate < 8000 || rate > 192000)) rate = null;
      this._fileRate = rate;
      try { await this._tryPlay(url, seq, rate); return; } catch (e) { console.error('[MeLab] playback error (rate ' + rate + '):', e); }
      if (seq !== this._playSeq) return;
      if (rate) { try { await this._tryPlay(url, seq, null); return; } catch (e) { console.error('[MeLab] playback error (default rate):', e); } }
      if (seq !== this._playSeq) return;
      if ((t.fmt || '').toLowerCase() !== 'flac') throw new Error('not flac, skip fix');
      await this._playFixed(t, seq, url);
    } finally { this._fileBusy = false; }
  },
  async _playFixed(t, seq, url){
    if (this._fileFix) throw new Error('fix already tried');
    this._fileFix = true;
    Bus.emit('toast', { msg: 'Файл не поддерживается браузером — конвертирую в 16/44.1 прямо в его папке…', type: 'info' });
    const p = Files.serverPaths.get(t.fid);
    const r = await fetch('/api/fix?path=' + encodeURIComponent(p));
    if (!r.ok) { let m = 'Конвертация не удалась'; try { m = (await r.json()).error || m } catch {} throw new Error(m); }
    const j = await r.json();
    if (seq !== this._playSeq) return;
    const tr = byId('tracks', t.id);
    if (tr) { tr.srate = j.srate || 44100; tr.bitrate = j.bitrate || tr.bitrate; if (j.dur) tr.dur = j.dur; save(); Bus.emit('track'); }
    await this._tryPlay(j.url, seq, j.rate || 44100);
    Bus.emit('toast', { msg: 'Готово: файл заменён совместимой копией в той же папке и играет', type: 'ok' });
  },
  playList(list, i = 0){ if (list.length) this.playTrack(list[i], [...list], i) },
  stopAll(){ if (this._bitOn()) this._bitCmd('stop'); this.pause(); },
  playAlbum(albumId){ const list = DB.tracks.filter(t => t.album === albumId).sort((a, b) => { const d = t => { const dir = String(t.path || '').replace(/\\/g, '/').split('/').slice(-2, -1)[0] || ''; const m = dir.match(/^(?:cd|disc|disk|диск)\s*(\d+)$/i) || dir.match(/^(\d+)$/); if (m) return +m[1]; if (/bonus|бонус/i.test(dir)) return 900; if (/^(album|main|основн)/i.test(dir)) return 0; return 1; }; return (d(a) - d(b)) || ((a.no || 0) - (b.no || 0)); }); this.playList(list, 0) },

  async toggle(){
    if (!this.current) { const t = DB.tracks[0]; if (t) this.playList(DB.tracks, 0); return }
    if (this.playing) this.pause(); else await this.resume();
  },

  pause(){
    this.playing = false;
    if (this._bitOn() && this.current?.src === 'file') { const p = this.pos(); this._dPos = p; this._dPlaying = false; this._bitCmd('pause'); Bus.emit('track'); return; }
    if (this.gen) { this._genOff = this.gen.pos(); this.gen.stop(); this.gen = null }
    if (this.el) this.el.pause();
    Bus.emit('track');
  },

  async resume(){
    if (this._bitOn() && this.current?.src === 'file') {
      let st = null;
      try { const r = await fetch('/api/direct/status'); if (r.ok) st = await r.json(); } catch {}
      const p = this._dPos || (this.el ? this.el.currentTime : 0) || 0;
      const j = (st && st.path === this.current.path) ? await this._bitCmd('resume') : await this._bitPlay(this.current, p);
      if (j) { this._dStamp = performance.now(); this._dPlaying = true; this.playing = true; }
      Bus.emit('track'); return;
    }
    await this.ensure();
    this.playing = true;
    if (this.current?.src === 'file') {
      this.el.play().catch(() => {});
    } else if (this.current) {
      this.gen = new GenTrack(this.current.seed, this.current.genre, this.dur());
      this.gen.onended = () => this.next();
      this.gen.start(this.ctx, this.synthBus, this._genOff || 0);
    }
    Bus.emit('track');
  },

  stopGen(){ if (this.gen) { this.gen.stop(); this.gen = null } this._genOff = 0 },

  seek(s){
    s = Math.max(0, Math.min(this.dur(), s));
    if (this._bitOn() && this.current?.src === 'file') { this._dPos = s; this._dStamp = performance.now(); this._bitCmd('seek', { position: s }); Bus.emit('track'); return; }
    if (this.current?.src === 'file') {
      this.el.currentTime = s;
    } else if (this.gen) {
      const off = s;
      this.gen.stop();
      this.gen = new GenTrack(this.current.seed, this.current.genre, this.dur());
      this.gen.onended = () => this.next();
      this.gen.start(this.ctx, this.synthBus, off);
      this.playing = true;
    } else {
      this._genOff = s;
    }
    Bus.emit('track');
  },

  pos(){
    if (!this.current) return 0;
    if (this._bitOn() && this.current.src === 'file') return Math.min(this._dDur || 1e9, (this._dPos || 0) + (this._dPlaying ? (performance.now() - this._dStamp) / 1000 : 0));
    return this.current.src === 'file' ? (this.el?.currentTime || 0) : (this.gen ? this.gen.pos() : (this._genOff || 0));
  },

  dur(){
    if (!this.current) return 0;
    if (this._bitOn() && this.current.src === 'file') return this._dDur || this.current.dur || 0;
    return this.current.src === 'file' ? (this.el?.duration || this.current.dur || 0) : this.current.dur;
  },

  next(){
    if (!this.queue.length) return;
    if (this.repeat === 2) { this.seek(0); if (!this.playing) this.resume(); return }
    let i;
    if (this.shuffle) {
      i = Math.floor(Math.random() * this.queue.length);
      if (this.queue.length > 1 && i === this.qi) i = (i + 1) % this.queue.length;
    } else {
      i = this.qi + 1;
    }
    if (i >= this.queue.length) {
      if (this.repeat === 1) i = 0;
      else { this.pause(); this.seek(0); return }
    }
    this.playTrack(this.queue[i], null, i);
  },

  prev(){
    if (this.pos() > 3) { this.seek(0); return }
    if (!this.queue.length) return;
    const i = Math.max(0, this.qi - 1);
    this.playTrack(this.queue[i], null, i);
  },

  playNext(tid){ const t = byId('tracks', tid); if (!t) return;
    if (!this.queue.length) { this.playTrack(t); return } this.queue.splice(this.qi + 1, 0, t); Bus.emit('queue') },
  addQueue(tid){ const t = byId('tracks', tid); if (!t) return;
    if (!this.queue.length) { this.playTrack(t); return } this.queue.push(t); Bus.emit('queue') },
  removeQueue(i){ if (i === this.qi) return; this.queue.splice(i, 1); if (i < this.qi) this.qi--; Bus.emit('queue') },
  moveQueue(a, b){ const [m] = this.queue.splice(a, 1); this.queue.splice(b, 0, m);
    this.qi = this.queue.findIndex(x => x.id === this.current?.id); Bus.emit('queue') },

  // ---------- Bit-Perfect: управление серверным WASAPI-плеером ----------
  _bitOn(){ return !!(window.MeLabBit && window.MeLabBit.on); },
  _bitName(){ return (window.MeLabOuts && window.MeLabOuts.name && window.MeLabOuts.name()) || ''; },
  async _bitCmd(op, body){
    try {
      const r = await fetch('/api/direct/' + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) { Bus.emit('toast', { msg: 'Bit-Perfect: ' + (j.error || 'ошибка сервера'), type: 'err' }); return null; }
      return j;
    } catch { Bus.emit('toast', { msg: 'Bit-Perfect: сервер не отвечает', type: 'err' }); return null; }
  },
  async _bitPlay(t, offset){
    this._bitBusy = true;
    if (this.el) this.el.pause();
    this._dErr = false;
    this._dPos = offset || 0; this._dStamp = performance.now(); this._dPlaying = false;
    const j = await this._bitCmd('play', { path: t.path, offset: offset || 0, device_name: this._bitName() });
    if (!j) { this.playing = false; this._bitBusy = false; return null; }
    this._dPos = offset || 0; this._dDur = j.duration || t.dur || 0; this._dStamp = performance.now(); this._dPlaying = true;
    this._dRate = j.sample_rate || 0; this._dBits = j.bit_depth || 0;
    this._bitBusy = false;
    this._bitPollStart();
    return j;
  },
  _bitPollStart(){
    if (this._bitTimer) return;
    this._bitTimer = setInterval(async () => {
      if (!this._bitOn()) { this._bitPollStop(); return; }
      if (this._bitBusy) return;
      let j = null;
      try { const r = await fetch('/api/direct/status'); if (r.ok) j = await r.json(); } catch {}
      if (!j) return;
      if (j.error && !this._dErr) { this._dErr = true; this.playing = false; this._dPlaying = false; Bus.emit('toast', { msg: 'Bit-Perfect: ' + j.error, type: 'err' }); Bus.emit('track'); return; }
      this._dPos = j.position || 0; this._dDur = j.duration || this._dDur; this._dStamp = performance.now();
      this._dPlaying = !!j.playing; this._dRate = j.sample_rate || this._dRate; this._dBits = j.bit_depth || this._dBits;
      if (j.playing !== this.playing) { this.playing = !!j.playing; Bus.emit('track'); }
      if (j.ended) { this._dPlaying = false; this.next(); }
    }, 250);
  },
  _bitPollStop(){ clearInterval(this._bitTimer); this._bitTimer = null; },
  _seekEl(p){
    const el = this.el;
    return new Promise(res => {
      let settled = false;
      const fin = () => { if (settled) return; settled = true; el.removeEventListener('seeked', fin); res(); };
      const apply = () => { try { el.currentTime = p; } catch {} el.addEventListener('seeked', fin); setTimeout(fin, 800); };
      if (el.readyState >= 1) apply();
      else { el.addEventListener('loadedmetadata', apply, { once: true }); setTimeout(fin, 1500); }
    });
  },
  async bitEnable(){
    const t = this.current;
    const wasPlaying = !!(this.el && !this.el.paused);
    const p = (t && t.src === 'file' && this.el) ? (this.el.currentTime || 0) : 0;
    if (this.el) this.el.pause();
    this._dPos = p; this._dStamp = performance.now(); this._dPlaying = false;
    if (t && t.src === 'file') {
      if (t.dur) this._dDur = t.dur;
      if (wasPlaying) { if (await this._bitPlay(t, p)) this.playing = true; }
      else this.playing = false;
      this._bitPollStart();
      Bus.emit('track');
    } else this._bitPollStart();
  },
  async bitDisable(){
    this._bitPollStop();
    this._bitBusy = true;
    let p = this._dPos || 0;
    let wasPlaying = this._dPlaying;
    try { const r = await fetch('/api/direct/status'); if (r.ok) { const j = await r.json(); if (j && isFinite(j.position)) p = j.position; wasPlaying = !!j.playing; } } catch {}
    await this._bitCmd('stop');
    this._dPlaying = false; this._dPos = p;
    const t = this.current;
    if (t && t.src === 'file') {
      await this.ensure(null);
      const url = Files.urlSync(t.fid) || (await Files.url(t.fid).catch(() => null));
      const el = this.el;
      if (url && el.getAttribute('src') !== url) { el.src = url; el.load(); }
      if (el.getAttribute('src')) {
        await this._seekEl(p);
        if (wasPlaying) { this.playing = true; el.play().catch(() => {}); }
        else this.playing = false;
      } else { await this.playTrack(t); if (wasPlaying) this.seek(p); else this.pause(); }
      Bus.emit('track');
    }
    this._bitBusy = false;
  },
  async bitSwitch(name){
    if (!this.current || this.current.src !== 'file') return;
    const p = this.pos();
    this._bitBusy = true;
    if (this.el) this.el.pause();
    this._dPos = p; this._dStamp = performance.now(); this._dPlaying = false;
    const j = await this._bitCmd('play', { path: this.current.path, offset: p, device_name: name });
    if (j) { this._dPos = p; this._dStamp = performance.now(); this._dPlaying = true; this.playing = true; this._dRate = j.sample_rate || this._dRate; this._dBits = j.bit_depth || this._dBits; Bus.emit('track'); }
    this._bitBusy = false;
  },

  media(t){
    if (!('mediaSession' in navigator)) return;
    const al = albumOf(t), ar = al && artistOf(al);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title, artist: ar?.name || '', album: al?.title || '',
      artwork: [{ src: al ? Covers.src('album', al) : Covers.album(t.seed, t.title), sizes: '480x480', type: 'image/png' }],
    });
    navigator.mediaSession.setActionHandler('play', () => this.resume());
    navigator.mediaSession.setActionHandler('pause', () => this.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
  },

  fileFail(err){
    const t = this.current; const p = t && Files.serverPaths.get(t.fid);
    const code = err && err.code ? ' Код ошибки: ' + err.code + '.' : '';
    Bus.emit('toast', { msg: 'Браузер не смог воспроизвести файл.' + code + ' Можно открыть во внешнем плеере.', type: 'err',
      action: p ? { label: 'Открыть в MPC-HC', fn: () => {
        fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) })
          .then(r => r.json())
          .then(d => Bus.emit('toast', { msg: d.ok ? 'Запущено во внешнем плеере' : 'Не удалось запустить: ' + (d.error || ''), type: d.ok ? 'ok' : 'err' }))
          .catch(() => Bus.emit('toast', { msg: 'Сервер не отвечает. Запусти start.bat', type: 'err' }));
      } } : null });
  },

  // фоновая музыка для кино-режима
  async startScore(seed){
    this._scoreSeed = seed;
    await this.ensure();
    this.stopScore();
    this.score = new GenTrack(seed, 'Ambient', 3600);
    this.scoreGain = this.ctx.createGain();
    this.scoreGain.gain.value = .5;
    this.scoreGain.connect(this.synthBus);
    this.score.start(this.ctx, this.scoreGain, 0);
  },

  stopScore(){
    if (this.score) { this.score.stop(); this.score = null }
    this._scoreSeed = null;
  },

  _eqNP: {}, _eqMini: {},
  freq(){ if (!this.analyser) return null; const a = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(a); return a },
  _spectrum(n){ const d = this.freq(); if (!d || !this.ctx) return new Array(n).fill(0);
    const sr = this.ctx.sampleRate;
    const b0 = Math.max(1, Math.floor(45 * 1024 / sr));
    const b1 = Math.min(d.length - 1, Math.ceil(12000 * 1024 / sr));
    const t = performance.now() / 1000; const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(b0 * Math.pow(b1 / b0, i / n));
      const b = Math.max(a + 1, Math.floor(b0 * Math.pow(b1 / b0, (i + 1) / n)));
      let m = 0; for (let j = a; j < b && j < d.length; j++) if (d[j] > m) m = d[j];
      let v = m / 255; v = Math.pow(v, .9);
      v *= 0.8 + 0.4 * Math.abs(Math.sin(t * 3 + i * 2.3));
      out[i] = Math.min(1, v);
    } return out },
  _wstops: [[255,176,32],[255,120,60],[255,90,140],[255,61,242],[168,85,247],[96,165,250],[34,211,238]],
  _wcolor(t, a = 1){ const s = this._wstops; const p = Math.min(s.length - 1.001, Math.max(0, t * (s.length - 1)));
    const i = Math.floor(p); const f = p - i;
    const c = s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * f));
    return `rgba(${c[0]},${c[1]},${c[2]},${a})` },
  wave(){ if (!this.analyser) return null; const a = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(a); return a },
  _cfgWNP: { n: 96, pc: 34, bw: 0, pad: 6, boost: 1, pr: 1, blur: 7 },
  _cfgWMini: { n: 144, pc: 6, bw: 0, pad: 2, boost: 1.2, pr: 0.6, blur: 4 },
  _waveInit(st, cv, cfg){
    const rect = cv.getBoundingClientRect(); if (!rect.width || !rect.height) return null;
    const dpr = window.devicePixelRatio || 1;
    if (st.w !== rect.width || st.h !== rect.height || st.cfg !== cfg) {
      st.w = rect.width; st.h = rect.height; st.cfg = cfg; st.dpr = dpr;
      cv.width = st.w * dpr; cv.height = st.h * dpr;
      st.sm = new Array(cfg.n).fill(0); st.tg = new Array(cfg.n).fill(0); st.last = 0;
      st.wt = Array.from({ length: cfg.n }, (_, i) => 0.55 + 0.75 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1));
      const pr = cfg.pr || 1;
      st.parts = Array.from({ length: cfg.pc }, () => ({ x: Math.random() * st.w, y: Math.random() * st.h, r: (0.8 + Math.random() * 1.4) * pr, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, ratio: Math.random(), ph: Math.random() * 6.283 }));
    }
    return st;
  },
  _wave(cv, st, cfg){
    if (!this._waveInit(st, cv, cfg)) return;
    const x = cv.getContext('2d'); const w = st.w, h = st.h;
    x.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); x.clearRect(0, 0, w, h);
    const cy = h / 2; const now = performance.now(); const ts = now / 1000;
    for (const p of st.parts) {
      p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h;
      const tw = .35 + .35 * Math.abs(Math.sin(ts * 1.4 + p.ph));
      x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.283);
      x.fillStyle = this._wcolor(p.ratio, tw); x.shadowBlur = (cfg.blur || 7) * .85; x.shadowColor = this._wcolor(p.ratio, .8); x.fill();
    }
    x.shadowBlur = 0;
    const lg = x.createLinearGradient(w * .05, 0, w * .95, 0);
    lg.addColorStop(0, 'rgba(255,170,30,0)'); lg.addColorStop(.12, '#ffd43b');
    lg.addColorStop(.28, '#ff7b39'); lg.addColorStop(.46, '#ff2e93');
    lg.addColorStop(.64, '#b833ff'); lg.addColorStop(.84, '#18d4ff');
    lg.addColorStop(1, 'rgba(24,212,255,0)');
    x.save();
    x.strokeStyle = lg; x.lineWidth = Math.max(1, 1.5 * (cfg.pr || 1)); x.shadowBlur = (cfg.blur || 7) * 1.4; x.shadowColor = 'rgba(220,70,255,0.75)';
    x.beginPath(); x.moveTo(w * .03, cy); x.lineTo(w * .97, cy); x.stroke();
    x.restore();
    if (now - st.last > 90) {
      st.last = now; const td = this.wave();
      for (let i = 0; i < cfg.n; i++) {
        if (this.playing && td) {
          const j = Math.floor(i / cfg.n * (td.length - 1)); let m = 0;
          for (let k = j; k < j + 6 && k < td.length; k++) m = Math.max(m, Math.abs(td[k] - 128) / 128);
          st.tg[i] = Math.min(1, Math.pow(m, .8) * st.wt[i] * cfg.boost);
        } else st.tg[i] = 0;
      }
    }
    const n = cfg.n; const space = w / n;
    const bw = cfg.bw || Math.max(2, Math.min(4, space * 0.42));
    for (let i = 0; i < n; i++) {
      st.sm[i] += (st.tg[i] - st.sm[i]) * 0.12;
      const bh = Math.max(1.5, st.sm[i] * (cy - cfg.pad));
      const px = i * space + (space - bw) / 2;
      x.shadowBlur = cfg.blur || 7; x.shadowColor = this._wcolor(i / (n - 1), .8);
      x.fillStyle = this._wcolor(i / (n - 1), .45 + .55 * Math.min(1, st.sm[i] * 1.4));
      x.beginPath(); x.roundRect(px, cy - bh, bw, bh * 2, bw / 2); x.fill();
    }
    x.shadowBlur = 0;
  },
  drawMini(cv){ this._wave(cv, this._eqMini, this._cfgWMini) },
  drawNP(cv){ this._wave(cv, this._eqNP, this._cfgWNP) },
};