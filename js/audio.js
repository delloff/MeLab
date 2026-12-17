// MeLab — аудиодвижок: один AudioContext, мастер-громкость, анализатор.
import { DB, save, byId, albumOf, artistOf, incPlay, Bus } from './store.js';
import { rng } from './covers.js';
import { Files } from './files.js';
import { Covers } from './covers.js';

const mf = m => 440 * Math.pow(2, (m - 69) / 12);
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
  ctx: null, master: null, analyser: null, el: null, elSrc: null,
  gen: null, score: null, current: null, queue: [], qi: -1,
  shuffle: false, repeat: 0, playing: false, _vol: .8, _muted: false,
  init(){
    this._vol = DB.settings.vol ?? .8; this._muted = !!DB.settings.muted;
    this.el = new Audio(); this.el.preload = 'metadata'; this.el.crossOrigin = 'anonymous';
    this.el.addEventListener('ended', () => this.next());
    this.el.addEventListener('error', () => { if (this.current?.src === 'file') Bus.emit('toast', { msg: 'Не удалось воспроизвести файл', type: 'err' }) });
  },
  ensure(){
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5; comp.knee.value = 18;
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 256; this.analyser.smoothingTimeConstant = .82;
      this.master.connect(comp); comp.connect(this.analyser); this.analyser.connect(this.ctx.destination);
      this.elSrc = this.ctx.createMediaElementSource(this.el); this.elSrc.connect(this.master);
      this.applyVol();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  applyVol(){ if (this.master) this.master.gain.value = this._muted ? 0 : this._vol;
    this.el.volume = 1; DB.settings.vol = this._vol; DB.settings.muted = this._muted; save() },
  setVol(v){ this._vol = Math.min(1, Math.max(0, v)); if (this._vol > 0) this._muted = false; this.applyVol(); Bus.emit('vol') },
  mute(){ this._muted = !this._muted; this.applyVol(); Bus.emit('vol') },
  vol(){ return this._muted ? 0 : this._vol },
  async playTrack(t, queue, idx){
    if (!t) return;
    this.ensure(); this.stopGen(); this.stopScore();
    if (queue) { this.queue = queue; this.qi = idx ?? queue.findIndex(x => x.id === t.id) }
    else if (!this.queue.some(x => x.id === t.id)) { this.queue = [t]; this.qi = 0 }
    else this.qi = this.queue.findIndex(x => x.id === t.id);
    this.current = t; this.playing = true;
    if (t.src === 'file') {
      if (!Files.ready(t.fid)) { this.playing = false; Bus.emit('toast', { msg: 'Нужно восстановить доступ к папке в Настройках', type: 'err' }); Bus.emit('goto', '#/settings'); return }
      try { const url = await Files.url(t.fid); this.el.src = url; await this.el.play() }
      catch { this.playing = false; Bus.emit('toast', { msg: 'Файл недоступен', type: 'err' }) }
    } else {
      this.el.pause(); this.el.removeAttribute('src');
      this.gen = new GenTrack(t.seed, t.genre, t.dur);
      this.gen.onended = () => this.next();
      this.gen.start(this.ctx, this.master, 0);
    }
    incPlay(t.id); this.media(t); Bus.emit('track'); Bus.emit('change');
  },
  playList(list, i = 0){ if (list.length) this.playTrack(list[i], [...list], i) },
  playAlbum(albumId){ const list = DB.tracks.filter(t => t.album === albumId); this.playList(list, 0) },
  toggle(){
    if (!this.current) { const t = DB.tracks[0]; if (t) this.playList(DB.tracks, 0); return }
    this.ensure();
    if (this.playing) this.pause(); else this.resume();
  },
  pause(){ this.playing = false;
    if (this.gen) { this._genOff = this.gen.pos(); this.gen.stop(); this.gen = null }
    this.el.pause(); Bus.emit('track') },
  resume(){ this.ensure(); this.playing = true;
    if (this.current?.src === 'file') this.el.play().catch(() => {});
    else if (this.current) { this.gen = new GenTrack(this.current.seed, this.current.genre, this.dur());
      this.gen.onended = () => this.next(); this.gen.start(this.ctx, this.master, this._genOff || 0) }
    Bus.emit('track') },
  stopGen(){ if (this.gen) { this.gen.stop(); this.gen = null } this._genOff = 0 },
  seek(s){ s = Math.max(0, Math.min(this.dur(), s));
    if (this.current?.src === 'file') this.el.currentTime = s;
    else if (this.gen) { const off = s; this.gen.stop(); this.gen = new GenTrack(this.current.seed, this.current.genre, this.dur());
      this.gen.onended = () => this.next(); this.gen.start(this.ctx, this.master, off); this.playing = true }
    else this._genOff = s;
    Bus.emit('track') },
  pos(){ if (!this.current) return 0;
    return this.current.src === 'file' ? this.el.currentTime : (this.gen ? this.gen.pos() : (this._genOff || 0)) },
  dur(){ if (!this.current) return 0;
    return this.current.src === 'file' ? (this.el.duration || this.current.dur || 0) : this.current.dur },
  next(){
    if (!this.queue.length) return;
    if (this.repeat === 2) { this.seek(0); if (!this.playing) this.resume(); return }
    let i;
    if (this.shuffle) { i = Math.floor(Math.random() * this.queue.length); if (this.queue.length > 1 && i === this.qi) i = (i + 1) % this.queue.length }
    else i = this.qi + 1;
    if (i >= this.queue.length) { if (this.repeat === 1) i = 0; else { this.pause(); this.seek(0); return } }
    this.playTrack(this.queue[i], null, i);
  },
  prev(){ if (this.pos() > 3) { this.seek(0); return }
    if (!this.queue.length) return; const i = Math.max(0, this.qi - 1); this.playTrack(this.queue[i], null, i) },
  playNext(tid){ const t = byId('tracks', tid); if (!t) return;
    if (!this.queue.length) { this.playTrack(t); return } this.queue.splice(this.qi + 1, 0, t); Bus.emit('queue') },
  addQueue(tid){ const t = byId('tracks', tid); if (!t) return;
    if (!this.queue.length) { this.playTrack(t); return } this.queue.push(t); Bus.emit('queue') },
  removeQueue(i){ if (i === this.qi) return; this.queue.splice(i, 1); if (i < this.qi) this.qi--; Bus.emit('queue') },
  moveQueue(a, b){ const [m] = this.queue.splice(a, 1); this.queue.splice(b, 0, m);
    this.qi = this.queue.findIndex(x => x.id === this.current?.id); Bus.emit('queue') },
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
  // фоновая музыка для кино-режима
  startScore(seed){ this.ensure(); this.stopScore();
    this.score = new GenTrack(seed, 'Ambient', 3600); this.scoreGain = this.ctx.createGain();
    this.scoreGain.gain.value = .5; this.scoreGain.connect(this.master);
    this.score.start(this.ctx, this.scoreGain, 0) },
  stopScore(){ if (this.score) { this.score.stop(); this.score = null } },
  freq(){ if (!this.analyser) return null; const a = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(a); return a },
  drawMini(cv){ const x = cv.getContext('2d'), d = this.freq(); x.clearRect(0, 0, cv.width, cv.height);
    if (!d || !this.playing) return; const n = 16, w = cv.width / n;
    for (let i = 0; i < n; i++) { const v = d[2 + i * 3] / 255, h = Math.max(2, v * cv.height);
      const g = x.createLinearGradient(0, cv.height, 0, cv.height - h);
      g.addColorStop(0, '#8b5cf6'); g.addColorStop(1, '#ff3df2');
      x.fillStyle = g; x.fillRect(i * w + 1, cv.height - h, w - 2.5, h) } },
  drawNP(cv){ const x = cv.getContext('2d'), d = this.freq(); x.clearRect(0, 0, cv.width, cv.height);
    if (!d) return; const n = 56, w = cv.width / n;
    for (let i = 0; i < n; i++) { const v = this.playing ? d[2 + i * 2] / 255 : .04, h = Math.max(3, v * cv.height * .92);
      const g = x.createLinearGradient(0, cv.height, 0, cv.height - h);
      g.addColorStop(0, '#8b5cf6'); g.addColorStop(.6, '#a855f7'); g.addColorStop(1, '#22d3ee');
      x.fillStyle = g; x.shadowColor = 'rgba(168,85,247,.7)'; x.shadowBlur = 8;
      const bx = i * w + 1.5, bw = w - 3;
      x.beginPath(); x.roundRect(bx, cv.height - h, bw, h, 2); x.fill();
      x.shadowBlur = 0; x.fillStyle = 'rgba(255,61,242,.25)';
      x.fillRect(bx, cv.height - h - 3, bw, 1.5) } },
};