// MeLab — оверлей YouTube-клипов с собственным пультом.
import { byId, save, esc, fmt } from '../store.js';
import { Player } from '../audio.js';
import { I } from './helpers.js';

export const youtube = {
  ytId(url){
    const s = String(url || '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  },
  ytWatchUrl(t, sec){
    const vid = this.ytId(t.video);
    const s = Math.max(0, Math.floor(sec || 0));
    if (vid) return `https://www.youtube.com/watch?v=${vid}${s ? `&t=${s}s` : ''}`;
    const u = String(t.video || '');
    return s ? u + (u.includes('?') ? '&' : '?') + 't=' + s + 's' : u;
  },
  openVideo(tid){
    const t = byId('tracks', tid); if (!t || !t.video) return;
    this.closeVideo();
    Player.pause();
    const vid = this.ytId(t.video);
    const start = Math.max(0, Math.floor(t.vpos || 0));
    const IC = {
      play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/></svg>',
      pause: '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor" stroke="none"/></svg>',
      vol: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>',
      mute: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9l6 6M22 9l-6 6"/></svg>',
      cc: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10.5 10.2a2.6 2.6 0 1 0 0 3.6M17 10.2a2.6 2.6 0 1 0 0 3.6"/></svg>',
      gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>',
      fs: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
      loop: '<svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
    };
    const ov = document.createElement('div');
    ov.id = 'yt-overlay'; ov.className = 'yt-overlay';
    ov.innerHTML = `<div class="yt-scrim" data-act="yt-close"></div>
      <div class="yt-box">
        <div class="yt-head"><span class="yt-title">${I.yt} ${esc(t.title)}</span>
          <span class="yt-resume">${start ? `продолжение с ${fmt(start)}` : ''}</span>
          <a class="btn sm yt-open" href="${esc(this.ytWatchUrl(t, start))}" target="_blank" rel="noopener">Открыть на YouTube</a>
          <button class="btn sm ghost" data-act="yt-close">Закрыть</button></div>
        ${vid ? `<div class="yt-stage">
          <iframe src="https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0&controls=0&iv_load_policy=3&playsinline=1&start=${start}&enablejsapi=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen></iframe>
          <div class="yt-mask-top"></div>
          <div class="yt-shield" data-yt="shield"></div>
          <div class="yt-centerplay">${IC.play}</div>
          <div class="yt-flash"></div>
          <div class="yt-foot">
            <div class="yt-seekrow">
              <span class="yt-timebadge">0:00 / 0:00</span>
              <input type="range" class="yt-seek3" min="0" max="1000" value="0" data-yt="seek" title="Перемотка">
              <button class="yt-nb yt-fs" data-yt="fs" title="Во весь экран (F)">${IC.fs}</button>
            </div>
            <div class="yt-foot-row">
              <span class="yt-foot-side">
                <button class="yt-nb" data-yt="loop" title="Повтор видео">${IC.loop}</button>
              </span>
              <span class="yt-cluster">
                <button class="yt-nb" data-yt="mute" title="Звук (M)">${IC.vol}</button>
                <button class="yt-nb" data-yt="cc" title="Субтитры (C)">${IC.cc}</button>
                <button class="yt-nb" data-yt="set" title="Настройки">${IC.gear}</button>
              </span>
              <span class="yt-foot-side right"></span>
            </div>
          </div>
          <div class="yt-pop">
            <h4>Громкость</h4>
            <input type="range" class="yt-vol" min="0" max="100" value="100" data-yt="vol" title="Громкость">
            <h4>Скорость</h4>
            <div class="yt-rates">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(r => `<button class="yt-rate${r === 1 ? ' on' : ''}" data-yt="rate" data-r="${r}">${r}×</button>`).join('')}</div>
          </div>
        </div>`
          : `<div class="yt-fallback">Ссылка не похожа на YouTube — открой её в новой вкладке.<br><a class="btn sm" href="${esc(t.video)}" target="_blank" rel="noopener">Открыть ссылку</a></div>`}
      </div>`;
    document.body.appendChild(ov);
    if (!vid) return;
    const box = ov.querySelector('.yt-box');
    const frame = ov.querySelector('iframe');
    const link = ov.querySelector('.yt-open');
    const pop = ov.querySelector('.yt-pop');
    const st = this._yt = { tid, pos: start, dur: 0, state: 1, vol: 100, muted: false, rate: 1, cc: false, loop: false, scrub: false, timer: 0, onMsg: null, onDoc: null, onFs: null };
    const send = (func, args) => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [], id: 1, channel: 'widget' }), '*') } catch {} };
    const paint = () => {
      const q = s => ov.querySelector(s);
      const mb = q('[data-yt="mute"]'); mb.innerHTML = st.muted || st.vol === 0 ? IC.mute : IC.vol; mb.classList.toggle('on', st.muted);
      const vr = q('[data-yt="vol"]'); vr.value = st.muted ? 0 : st.vol; vr.style.setProperty('--fill', (st.muted ? 0 : st.vol) + '%');
      q('[data-yt="cc"]').classList.toggle('on', st.cc);
      q('[data-yt="loop"]').classList.toggle('on', st.loop);
      ov.querySelectorAll('.yt-rate').forEach(b => b.classList.toggle('on', +b.dataset.r === st.rate));
      const sk = q('[data-yt="seek"]');
      if (!st.scrub) { const v = st.dur ? Math.round(st.pos / st.dur * 1000) : 0; sk.value = v; sk.style.setProperty('--fill', (v / 10) + '%') }
      q('.yt-timebadge').textContent = `${fmt(st.pos)} / ${fmt(st.dur)}`;
      q('[data-yt="fs"]').classList.toggle('on', document.fullscreenElement === box);
      const idle = st.state === 0 || st.state === 2 || st.state === 5;
      box.classList.toggle('paused', idle);
      q('.yt-centerplay').classList.toggle('show', idle);
    };
    const seekTo = sec => {
      const s = Math.max(0, Math.min(st.dur || sec, sec));
      st.pos = s; st.lastSent = s; send('seekTo', [s, true]);
      const sk = ov.querySelector('[data-yt="seek"]');
      if (sk && !st.scrub) { const v = st.dur ? Math.round(s / st.dur * 1000) : 0; sk.value = v; sk.style.setProperty('--fill', (v / 10) + '%') }
      ov.querySelector('.yt-timebadge').textContent = `${fmt(s)} / ${fmt(st.dur)}`;
      if (st.wake) st.wake();
    };
    st.seekTo = seekTo;
    st.toggle = () => { st.state === 1 ? send('pauseVideo') : send('playVideo') };
    st.toggleMute = () => { send(st.muted ? 'unMute' : 'mute'); st.muted = !st.muted; paint() };
    st.toggleCc = () => { st.cc = !st.cc; send(st.cc ? 'loadModule' : 'unloadModule', ['captions']); paint() };
    st.toggleFs = () => { if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {}); else box.requestFullscreen().catch(() => {}) };
    st.onMsg = e => {
      if (this._yt !== st) return;
      if (!/^https:\/\/([a-z0-9-]+\.)*youtube(-nocookie)?\.com$/.test(e.origin || '')) return;
      let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      if (!d) return;
      if (d.event === 'onReady') { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*') } catch {} send('getDuration'); send('getVolume'); send('isMuted'); send('getPlaybackRate'); return }
      const i = d.info || {};
      if (d.event === 'infoDelivery') {
        if (typeof i.currentTime === 'number') {
          st.pos = i.currentTime;
          const tr = byId('tracks', st.tid);
          if (tr) { tr.vpos = Math.floor(st.pos); save(); if (link) link.href = this.ytWatchUrl(tr, st.pos) }
          const r = ov.querySelector('.yt-resume');
          if (r) r.textContent = st.pos > 1 ? `позиция ${fmt(st.pos)}` : '';
        }
        if (typeof i.duration === 'number' && i.duration > 0) st.dur = i.duration;
        if (typeof i.playerState === 'number') st.state = i.playerState;
        if (typeof i.volume === 'number') st.vol = i.volume;
        if (typeof i.muted === 'boolean') st.muted = i.muted;
        if (typeof i.playbackRate === 'number') st.rate = i.playbackRate;
        paint();
      }
      if (d.event === 'onStateChange') {
        st.state = d.info;
        if (d.info === 0) { if (st.loop) { seekTo(0); send('playVideo') } else { st.pos = 0; const tr = byId('tracks', st.tid); if (tr) { tr.vpos = 0; save() } } }
        if (d.info === 2) { const tr = byId('tracks', st.tid); if (tr) { tr.vpos = Math.floor(st.pos); save() } }
        paint();
      }
    };
    window.addEventListener('message', st.onMsg);
    frame.addEventListener('load', () => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*') } catch {} });
    st.timer = setInterval(() => { send('getCurrentTime'); send('getDuration') }, 1000);
    ov.addEventListener('click', e => {
      const b = e.target.closest('[data-yt]'); if (!b) return;
      const k = b.dataset.yt;
      if (k === 'play') st.toggle();
      else if (k === 'shield') {
        st.toggle();
        const f = ov.querySelector('.yt-flash');
        f.innerHTML = st.state === 1 ? IC.pause : IC.play;
        f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
      }
      else if (k === 'mute') st.toggleMute();
      else if (k === 'cc') st.toggleCc();
      else if (k === 'fs') st.toggleFs();
      else if (k === 'loop') { st.loop = !st.loop; paint() }
      else if (k === 'set') pop.classList.toggle('open');
      else if (k === 'rate') { st.rate = +b.dataset.r; send('setPlaybackRate', [st.rate]); paint() }
    });
    const endScrub = () => {
      if (!st.scrub) return;
      st.scrub = false; box.classList.remove('scrubbing');
      const sk = ov.querySelector('[data-yt="seek"]');
      seekTo(sk.value / 1000 * (st.dur || 0));
    };
    st.onUp = endScrub;
    ov.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.yt === 'vol') { st.vol = +el.value; st.muted = st.vol === 0; send('setVolume', [st.vol]); if (st.vol > 0) send('unMute'); el.style.setProperty('--fill', st.vol + '%'); paint() }
      if (el.dataset.yt === 'seek') {
        st.scrub = true; box.classList.add('scrubbing'); if (st.wake) st.wake();
        const sec = el.value / 1000 * (st.dur || 0);
        el.style.setProperty('--fill', (el.value / 10) + '%');
        ov.querySelector('.yt-timebadge').textContent = `${fmt(sec)} / ${fmt(st.dur)}`;
        st.pos = sec;
        if (Math.abs(sec - (st.lastSent || 0)) > .2) { st.lastSent = sec; send('seekTo', [sec, true]) }
      }
    });
    ov.addEventListener('change', endScrub);
    ov.addEventListener('pointerup', endScrub);
    window.addEventListener('mouseup', endScrub);
    ov.addEventListener('dblclick', e => { if (e.target.closest('[data-yt="shield"]')) st.toggleFs() });
    st.onDoc = e => { if (!e.target.closest('.yt-pop') && !e.target.closest('[data-yt="set"]')) pop.classList.remove('open') };
    document.addEventListener('click', st.onDoc);
    st.onFs = paint;
    document.addEventListener('fullscreenchange', st.onFs);
    st.idleT = 0;
    const wake = () => {
      box.classList.remove('idle');
      clearTimeout(st.idleT);
      st.idleT = setTimeout(() => { if (!pop.classList.contains('open') && !st.scrub && !box.classList.contains('scrubbing')) box.classList.add('idle') }, 2000);
    };
    st.wake = wake;
    ov.addEventListener('mousemove', wake);
    ov.addEventListener('mousedown', wake);
    ov.addEventListener('wheel', wake, { passive: true });
    wake();
    if (link) link.addEventListener('click', () => {
      send('pauseVideo');
      const tr = byId('tracks', st.tid);
      if (tr) { tr.vpos = Math.floor(st.pos); save() }
      const r = ov.querySelector('.yt-resume');
      if (r) r.textContent = `пауза на ${fmt(st.pos)}`;
    });
    paint();
  },
  ytKey(e){
    const st = this._yt; if (!st) return;
    if (st.wake) st.wake();
    const k = e.key;
    if (k === ' ') { e.preventDefault(); st.toggle() }
    else if (k === 'ArrowRight') { e.preventDefault(); st.seekTo(st.pos + 5) }
    else if (k === 'ArrowLeft') { e.preventDefault(); st.seekTo(st.pos - 5) }
    else if (k.toLowerCase() === 'm') st.toggleMute();
    else if (k.toLowerCase() === 'c') st.toggleCc();
    else if (k.toLowerCase() === 'f') st.toggleFs();
  },
  closeVideo(){
    const st = this._yt;
    if (st) {
      clearInterval(st.timer);
      clearTimeout(st.idleT);
      window.removeEventListener('message', st.onMsg);
      window.removeEventListener('mouseup', st.onUp);
      document.removeEventListener('click', st.onDoc);
      document.removeEventListener('fullscreenchange', st.onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      const tr = byId('tracks', st.tid);
      if (tr && st.pos > 0) { tr.vpos = Math.floor(st.pos); save() }
      this._yt = null;
    }
    const ov = document.getElementById('yt-overlay'); if (ov) ov.remove();
  },
};