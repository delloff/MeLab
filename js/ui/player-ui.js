// MeLab — плеер-бар, Now Playing, очередь, качество.
import { DB, albumOf, artistOf, esc, fmt } from '../store.js';
import { Player } from '../audio.js';
import { Covers } from '../covers.js';
import { I, $ } from './helpers.js';

export const playerUi = {
  updatePlayer(){
    const t = Player.current;
    $('#playerbar').classList.toggle('idle', !t);
    if (!t) {
      $('#pb-title').textContent = 'Ничего не играет';
      $('#pb-artist').textContent = 'Выбери трек в библиотеке';
      $('#pb-cover').removeAttribute('src');
    } else {
      const al = albumOf(t), ar = al && artistOf(al);
      const cov = al ? Covers.src('album', al) : Covers.album(t.seed, t.title);
      $('#pb-cover').src = cov;
      $('#pb-title').textContent = t.title;
      $('#pb-artist').textContent = ar?.name || '';
      $('#np-cover').src = cov;
      $('#np-title').textContent = t.title;
      $('#np-artist').textContent = ar?.name || '';
      $('#np-album').textContent = al?.title || '';
      $('#np-album').dataset.id = al?.id || '';
      $('#np-bg').style.backgroundImage = `url("${cov}")`;
    }
    $('#ico-play').classList.toggle('hidden', Player.playing);
    $('#ico-pause').classList.toggle('hidden', !Player.playing);
    $('#np-play').innerHTML = Player.playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
    $('#btn-fav').classList.toggle('on', !!(t && DB.favs[t.id]));
    for (const id of ['btn-shuffle', 'np-shuffle']) { const el = document.getElementById(id); if (el) { el.classList.toggle('on', Player.shuffle); el.style.color = Player.shuffle ? 'var(--violet2)' : ''; } }
    for (const id of ['btn-repeat', 'np-repeat']) { const el = document.getElementById(id); if (el) { el.classList.toggle('on', Player.repeat > 0); el.style.color = Player.repeat > 0 ? 'var(--violet2)' : ''; } }
    $('#repeat-one').classList.toggle('hidden', Player.repeat !== 2);
    this.tickProgress();
  },
  updateVol(){
    const v = Player.vol();
    const el = $('#pb-vol');
    el.value = Math.round(v * 100);
    el.style.setProperty('--fill', (v * 100) + '%');
    const m = $('#btn-mute');
    m.classList.toggle('on', Player._muted);
    m.style.color = Player._muted ? 'var(--red)' : '';
  },
  updateQuality(){
    const t = Player.current, el = $('#pb-quality');
    if (!el) return;
    if (!t) { el.classList.add('hidden'); return }
    let br = t.bitrate || (t.fmt === 'flac' ? 985 : t.fmt === 'm4a' ? 256 : 320);
    if (br > 20000) br = Math.round(br / 1000);
    const sr = t.srate || 44100;
    const brTxt = br >= 10000 ? (br / 1000).toFixed(1) + ' Mbps' : br + ' kbps';
    $('#pb-q-text').textContent = brTxt + ' • ' + (sr / 1000).toFixed(1).replace(/\.0$/, '') + ' kHz';
    el.classList.remove('hidden');
    el.classList.toggle('flow', Player.playing);
  },
  tickProgress(){
    const d = Player.dur(), p = Player.pos();
    $('#pb-cur').textContent = fmt(p); $('#pb-dur').textContent = fmt(d);
    $('#np-cur').textContent = fmt(p); $('#np-dur').textContent = fmt(d);
    for (const id of ['pb-seek', 'np-seek']) {
      const el = document.getElementById(id);
      if (document.activeElement !== el) { const v = d ? p / d * 1000 : 0; el.value = v; el.style.setProperty('--fill', (v / 10) + '%'); }
    }
  },
  renderQueue(){
    const q = Player.queue;
    $('#np-q-count').textContent = q.length ? `${Player.qi + 1} / ${q.length}` : '';
    $('#np-queue').innerHTML = q.map((t, i) => {
      const al = albumOf(t), ar = al && artistOf(al);
      return `<div class="qrow ${i === Player.qi ? 'cur' : ''}" data-act="q-play" data-i="${i}" draggable="true" data-drag="q" data-idx="${i}">
        <img src="${al ? Covers.src('album', al) : Covers.album(t.seed, t.title)}" alt="">
        <div class="q-t">${esc(t.title)}<small>${esc(ar?.name || '')}</small></div>
        <span class="mono">${fmt(t.dur)}</span>
        <button class="q-x" data-act="q-remove" data-i="${i}">${I.x}</button></div>`;
    }).join('');
  },
  openNP(){ $('#nowplaying').classList.remove('hidden'); this.updatePlayer(); this.renderQueue(); },
  closeNP(){ $('#nowplaying').classList.add('hidden'); },
};