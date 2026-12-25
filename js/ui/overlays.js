// MeLab — оверлеи: кино-режим, лайтбокс, слайдшоу.
import { DB, byId, updMovie, esc, fmt } from '../store.js';
import { Player } from '../audio.js';
import { Files } from '../files.js';
import { Covers } from '../covers.js';
import { I, $ } from './helpers.js';

export const overlays = {
  openCine(id){
    const m = byId('movies', id); if (!m) return;
    if (m.playable === false) {
      fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: m.path, exe: DB.settings.mpcExe || '' }) })
        .then(r => r.json())
        .then(d => this.toast(d.ok ? 'Открыто: ' + (d.player === 'mpc' ? 'MPC-HC' : 'системный плеер') : 'Не удалось: ' + (d.error || ''), d.ok ? 'ok' : 'err'))
        .catch(() => this.toast('Сервер не отвечает. Запусти start.bat', 'err'));
      return;
    }
    Player.pause();
    this.cine = { m, pos: m.resume || 0, playing: true, dur: m.dur || 5400, subs: this.seedSubs(m) };
    $('#cine-title').textContent = m.title + (m.year ? ` (${m.year})` : '');
    $('#cine-audio').innerHTML = m.audio.map((a, i) => `<option value="${i}" ${i === m.audioIdx ? 'selected' : ''}>${esc(a)}</option>`).join('');
    $('#cine-subs').innerHTML = m.subs.map((s, i) => `<option value="${i}" ${i === m.subIdx ? 'selected' : ''}>${esc(s)}</option>`).join('');
    $('#cine-dur').textContent = fmt(this.cine.dur);
    const cv = $('#cine-canvas'), vid = $('#cine-video');
    if (m.src === 'file' && m.fid) {
      cv.classList.add('hidden'); vid.classList.remove('hidden');
      Files.url(m.fid).then(u => { vid.src = u; vid.currentTime = this.cine.pos; vid.play().catch(() => {});
        vid.onloadedmetadata = () => { this.cine.dur = vid.duration || this.cine.dur; $('#cine-dur').textContent = fmt(this.cine.dur) };
        if (m.subFid) this.loadSrt(m.subFid);
      }).catch(() => this.toast('Файл недоступен — восстанови доступ в Настройках', 'err'));
    } else {
      vid.classList.add('hidden'); vid.pause(); cv.classList.remove('hidden');
      cv.width = innerWidth; cv.height = innerHeight;
      Player.startScore(m.seed + m.audioIdx * 17);
    }
    $('#cinema').classList.remove('hidden');
    $('#cine-play').innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>';
  },
  seedSubs(m){
    const ru = ['Ты слышишь этот гул? Это город дышит.', 'Мы не должны были сюда возвращаться.', 'Свет погаснет через минуту.', 'Останься. Ещё не поздно.', 'Всё, что мы искали, было здесь.', 'Держись ближе к стене.', 'Он знал правду с самого начала.', 'Не оборачивайся.', 'Пора уходить отсюда.', 'Запомни этот момент.'];
    const en = ['You hear that hum? That\'s the city breathing.', 'We were never meant to come back here.', 'The lights go out in a minute.', 'Stay. It\'s not too late.', 'Everything we searched for was here.', 'Keep close to the wall.', 'He knew the truth all along.', 'Don\'t look back.', 'Time to leave this place.', 'Remember this moment.'];
    const d = m.dur || 5400;
    return ru.map((t, i) => ({ t: 20 + i * (d - 60) / ru.length, ru: t, en: en[i] }));
  },
  async loadSrt(fid){
    try { const u = await Files.url(fid); const res = await fetch(u); if (!res.ok) throw 0;
      const buf = await res.arrayBuffer();
      let txt; try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { txt = new TextDecoder('windows-1251').decode(buf) }
      const cues = []; const blocks = txt.replace(/\r/g, '').split('\n\n');
      for (const b of blocks) { const lines = b.split('\n'); const ti = lines.findIndex(l => l.includes('-->'));
        if (ti < 0) continue;
        const p = s => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : 0 };
        const [a, b2] = lines[ti].split('-->');
        cues.push({ a: p(a), b: p(b2), text: lines.slice(ti + 1).join(' ') });
      }
      if (this.cine) this.cine.srt = cues;
    } catch {}
  },
  closeCine(){
    if (!this.cine) return;
    const { m, pos, dur } = this.cine;
    const vid = $('#cine-video');
    const p = m.src === 'file' ? vid.currentTime : pos;
    updMovie(m.id, { resume: Math.floor(p || 0), watched: m.watched || (dur && p / dur >= .9) });
    vid.pause(); vid.removeAttribute('src');
    Player.stopScore();
    $('#cinema').classList.add('hidden');
    this.cine = null;
    this.toast('Позиция сохранена', 'ok');
  },
  cineTick(dt){
    if (!this.cine) return;
    const c = this.cine, m = c.m;
    const vid = $('#cine-video');
    if (m.src === 'file') { c.pos = vid.currentTime; c.playing = !vid.paused }
    else if (c.playing) { c.pos += dt; if (c.pos >= c.dur) { c.pos = c.dur; c.playing = false;
      $('#cine-play').innerHTML = I.play; updMovie(m.id, { watched: true }) } }
    const s = $('#cine-seek');
    if (document.activeElement !== s) { s.value = c.dur ? c.pos / c.dur * 1000 : 0; s.style.setProperty('--fill', (c.dur ? c.pos / c.dur * 100 : 0) + '%') }
    $('#cine-cur').textContent = fmt(c.pos);
    const subEl = $('#cine-sub');
    const si = m.subIdx;
    let text = '';
    if (c.srt && si === 0) { const cue = c.srt.find(x => c.pos >= x.a && c.pos <= x.b); if (cue) text = cue.text }
    else if (m.src !== 'file' && si < 2) { const line = c.subs.find(x => c.pos >= x.t && c.pos < x.t + 7);
      if (line) text = si === 0 ? line.ru : line.en }
    subEl.innerHTML = text ? `<span>${esc(text)}</span>` : '';
    if (m.src !== 'file') {
      const cv = $('#cine-canvas'), x = cv.getContext('2d');
      const t = performance.now() / 1000;
      x.fillStyle = '#03020a'; x.fillRect(0, 0, cv.width, cv.height);
      const hues = [268, 310, 195];
      for (let i = 0; i < 3; i++) {
        const cx = cv.width * (.5 + .3 * Math.sin(t * .11 + i * 2.1)), cy = cv.height * (.45 + .25 * Math.cos(t * .09 + i * 1.7));
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, cv.width * .4);
        g.addColorStop(0, `hsla(${hues[i]},80%,${30 + 10 * Math.sin(t * .2 + i)}%,.5)`); g.addColorStop(1, 'transparent');
        x.fillStyle = g; x.fillRect(0, 0, cv.width, cv.height);
      }
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, cv.width, cv.height * .09); x.fillRect(0, cv.height * .91, cv.width, cv.height * .09);
      if (c.playing) { x.globalAlpha = .05; for (let i = 0; i < 300; i++) { x.fillStyle = Math.random() > .5 ? '#fff' : '#000';
        x.fillRect(Math.random() * cv.width, Math.random() * cv.height, 1.5, 1.5) } x.globalAlpha = 1 }
    }
  },
  openLB(alb, idx){
    const photos = DB.photos.filter(p => p.album === alb);
    if (!photos.length) return;
    this.lb = { photos, i: idx, scale: 1, tx: 0, ty: 0 };
    $('#lightbox').classList.remove('hidden');
    this.lbShow();
  },
  lbShow(){
    const { photos, i } = this.lb; const p = photos[i];
    const src = p.src === 'shot' ? p.data : p.src === 'file' ? (Files.urlSync(p.fid) || '') : Covers.src('photo', p);
    const img = $('#lb-img'); img.src = src;
    this.lb.scale = 1; this.lb.tx = 0; this.lb.ty = 0;
    img.style.transform = 'none';
    $('#lb-count').textContent = `${i + 1} / ${photos.length} · ${p.name}`;
  },
  lbNav(d){ if (!this.lb) return; this.lb.i = (this.lb.i + d + this.lb.photos.length) % this.lb.photos.length; this.lbShow() },
  closeLB(){ $('#lightbox').classList.add('hidden'); this.lb = null },
  ssStart(alb){
    const photos = DB.photos.filter(p => p.album === alb);
    if (!photos.length) return;
    this.ss = { photos, i: 0, playing: true, t: 0, dur: 4.5 };
    $('#slideshow').classList.remove('hidden');
    this.ssShow();
  },
  ssShow(){
    const p = this.ss.photos[this.ss.i];
    const src = p.src === 'file' ? (Files.urlSync(p.fid) || '') : Covers.src('photo', p);
    const img = $('#ss-img');
    img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    img.src = src; this.ss.t = 0;
  },
  ssTick(dt){
    if (!this.ss || !this.ss.playing) return;
    this.ss.t += dt;
    $('#ss-bar').style.width = Math.min(100, this.ss.t / this.ss.dur * 100) + '%';
    if (this.ss.t >= this.ss.dur) { this.ss.i = (this.ss.i + 1) % this.ss.photos.length; this.ssShow() }
  },
  closeSS(){ $('#slideshow').classList.add('hidden'); this.ss = null },
};
