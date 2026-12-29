// MeLab — компоненты: карточки, строки треков, редакторы тегов и оценок.
import { DB, byId, artistOf, albumOf, rating, tagsOf, hasTag, albumTags, esc, fmt, hrs, plTracks, plName } from '../store.js';
import { Player } from '../audio.js';
import { Covers } from '../covers.js';
import { I, chip, rateBadge, coverDrop } from './helpers.js';

export const cards = {
  relLabel(k){ return { album: 'Альбом', single: 'Сингл', ep: 'EP', comp: 'Сборник' }[k || 'album'] || 'Альбом'; },
  relBadge(a){ const k = a.kind || 'album'; if (k === 'album') return '';
    const txt = { single: 'SINGLE', ep: 'EP', comp: 'СБОРНИК' }[k] || k.toUpperCase();
    return `<span class="rel-badge ${k}">${txt}</span>`; },
  albumCard(a, i = 0){
    const ar = artistOf(a);
    return `<div class="card" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/album/${a.id}" data-coverdrop="${a.id}">
      <div class="card-cover"><img src="${Covers.src('album', a)}" alt="" loading="lazy">
        ${this.relBadge(a)}
        ${rateBadge(a.id)}
        <button class="play-fab" data-act="play-album" data-id="${a.id}" title="Слушать альбом">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(a.title)}</div>
        <div class="card-sub">${esc(ar?.name || '')} · ${a.year || '—'}${(a.kind && a.kind !== 'album') ? ' · ' + this.relLabel(a.kind) : ''}</div>
        <div class="card-tags">${albumTags(a).slice(0, 3).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(a.id)}</div>`;
  },
  artistCard(a, i){
    const n = DB.albums.filter(al => al.artist === a.id).length;
    return `<div class="card artist" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/artist/${a.id}">
      <div class="card-cover"><img src="${Covers.src('artist', a)}" alt="" loading="lazy"></div>
      <div class="card-body"><div class="card-title">${esc(a.name)}</div>
        <div class="card-sub">${esc(a.country || a.genre || '')} · ${n} альб.</div>
        <div class="card-tags">${tagsOf(a.id).slice(0, 3).map(t => chip(t)).join('')}</div></div></div>`;
  },
  movieCard(m, i){
    const pct = m.dur ? Math.min(100, (m.resume || 0) / m.dur * 100) : 0;
    return `<div class="card poster" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="drawer" data-kind="movie" data-id="${m.id}" data-coverdrop="${m.id}">
      <div class="card-cover"><img src="${Covers.src('poster', m)}" alt="" loading="lazy">
        ${rateBadge(m.id)}
        ${m.watched ? `<span class="watched-mark">${I.check}</span>` : ''}
        <button class="play-fab" data-act="cine-open" data-id="${m.id}" title="Смотреть">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(m.title)}</div>
        <div class="card-sub">${m.year || '—'} · ${esc(m.genre || 'без жанра')}</div>
        ${pct > 1 && !m.watched ? `<div class="card-progress"><i style="width:${pct}%"></i></div>` : ''}
        <div class="card-tags">${tagsOf(m.id).slice(0, 2).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(m.id)}</div>`;
  },
  gameCard(g, i){
    return `<div class="card game" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/game/${g.id}" data-coverdrop="${g.id}">
      <div class="card-cover"><img src="${Covers.src('game', g)}" alt="" loading="lazy">
        ${rateBadge(g.id)}
        <button class="play-fab" data-act="game-play" data-id="${g.id}" title="Играть">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(g.title)}</div>
        <div class="card-sub">${g.year || '—'} · ${esc(g.genre || 'без жанра')}</div>
        <div class="card-meta-row">${I.clock}<span>${hrs(g.hours)}</span>${g.last ? `<span style="margin-left:auto">запуск ${new Date(g.last).toLocaleDateString('ru-RU')}</span>` : ''}</div>
        <div class="card-tags">${tagsOf(g.id).slice(0, 2).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(g.id)}</div>`;
  },
  plCard(p, i){
    const n = plTracks(p).length;
    return `<div class="card pl-card" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/playlist/${p.id}">
      <div class="pl-ico">${p.type === 'smart' ? I.spark : I.list}</div>
      <div class="card-title">${esc(plName(p))}</div>
      <div class="card-sub">${n} треков</div>
      <div style="margin-top:10px"><span class="pl-type ${p.type}">${p.type === 'smart' ? 'умный' : 'ручной'}</span></div>
    </div>`;
  },
  trackRow(t, i, opts = {}){
    const cur = Player.current?.id === t.id;
    const al = albumOf(t), ar = al && artistOf(al);
    return `<div class="trow ${cur ? 'playing' : ''}" data-act="play-track" data-id="${t.id}" data-album="${t.album}" data-list="${opts.list || ''}" data-idx="${i}" data-no="${opts.seq ? i + 1 : (t.no || i + 1)}"
        ${opts.drag ? `draggable="true" data-drag="${opts.drag}" data-idx="${i}"` : ''}>
      <span class="t-no">${cur && Player.playing ? '<span class="eq"><i></i><i></i><i></i></span>' : (opts.seq ? i + 1 : (t.no || i + 1))}</span>
      <input type="checkbox" class="t-check" data-sel="${t.id}" ${this.sel.has(t.id) ? 'checked' : ''}>
      <div class="t-title"><span class="t-line"><span class="t-name">${esc(t.title)}</span><button class="t-copy" data-act="copy-track" data-id="${t.id}" title="Скопировать название и исполнителя">${I.copy}</button></span><small>${esc(ar?.name || '')}${opts.showAlbum ? ' · ' + esc(al?.title || '') : ''}</small></div>
      <span class="t-rate" title="Моя оценка трека (клик по своей оценке — сброс)"><span class="t-video-slot">${t.video ? `<button class="t-video" data-act="track-video" data-id="${t.id}" title="Смотреть клип">${I.yt}</button>` : ''}</span>${Array.from({ length: 10 }, (_, k) => { const r = rating(t.id); return `<button class="${k < r ? 'lit' : ''}" data-act="rate" data-id="${t.id}" data-n="${k + 1}"></button>` }).join('')}<b>${rating(t.id) || ''}</b></span>
      <span class="t-fmt">${esc((t.fmt || '').toUpperCase())}</span>
      <span class="t-dur">${t.dur ? fmt(t.dur) : '—:—'}</span>
      <span class="t-acts">
        <button data-act="edit-track" data-id="${t.id}" title="Изменить информацию">${I.edit}</button>
        <button data-act="play-next" data-id="${t.id}" title="Играть следующим">${I.next}</button>
        <button data-act="queue-add" data-id="${t.id}" title="В очередь">${I.queue}</button>
        <button data-act="track-pl" data-id="${t.id}" title="В плейлист">${I.plus}</button>
        ${opts.pl ? `<button data-act="pl-remove" data-pl="${opts.pl}" data-idx="${i}" title="Убрать">${I.x}</button>` : ''}
      </span></div>`;
  },
  bulkBar(){
    if (!this.sel.size) return '';
    return `<div class="bulkbar"><b>${this.sel.size}</b><span>выбрано</span>
      <button class="btn sm" data-act="bulk-pl">${I.plus} В плейлист</button>
      <button class="btn sm" data-act="bulk-tag">${I.plus} Тег</button>
      <button class="btn sm" data-act="bulk-queue">${I.queue} В очередь</button>
      <button class="btn sm ghost" data-act="bulk-clear">Снять</button></div>`;
  },
  reaction(id, r){
    const e = !r ? '😶' : r < 2 ? '😡' : r < 4 ? '😞' : r < 6 ? '😐' : r < 8 ? '🙂' : r < 9 ? '😄' : '🤩';
    return `<span class="score-react" data-scorereact="${id}" title="Реакция на оценку">${e}</span>`;
  },
  scoreSlider(id, part){
    const r = rating(id);
    const txt = r ? (r % 1 ? r.toFixed(1) : String(r)) : 'NS';
    const head = `<div class="score-head"><span class="lbl">Ваша оценка</span>${this.reaction(id, r)}</div>
      <div class="score-big" data-scorebig="${id}" style="color:${r ? `hsl(${Math.round(r * 12)},85%,60%)` : 'var(--dim)'}">${txt}</div>`;
    const row = `<div class="score-row">
        <div class="score-track">
          <span class="score-end left">NS</span>
          <span class="score-hint">Сдвиньте для оценки&ensp;›&ensp;›&ensp;›&ensp;›&ensp;›&ensp;›&ensp;›&ensp;›&ensp;›</span>
          <input type="range" min="0" max="10" step="0.1" value="${r}" data-score="${id}" style="--fill:${r * 10}%">
          <span class="score-end right">10</span>
        </div>
        <button class="score-undo" data-act="score-reset" data-id="${id}" title="Сбросить оценку (NS)">${I.back}</button>
      </div>`;
    if (part === 'head') return head;
    if (part === 'row') return row;
    return `<div class="score-box">${head}${row}</div>`;
  },
  syncScore(id){
    const r = rating(id);
    const txt = r ? (r % 1 ? r.toFixed(1) : String(r)) : 'NS';
    const col = r ? `hsl(${Math.round(r * 12)},85%,60%)` : 'var(--dim)';
    document.querySelectorAll(`[data-ratebadge="${id}"]`).forEach(b => {
      b.textContent = '★ ' + (r % 1 ? r.toFixed(1) : r);
      b.classList.toggle('hi', r >= 9);
      b.style.display = r ? '' : 'none';
    });
    document.querySelectorAll(`[data-scorebig="${id}"]`).forEach(el => { el.textContent = txt; el.style.color = col; });
    document.querySelectorAll(`[data-scorereact="${id}"]`).forEach(el => { el.outerHTML = this.reaction(id, r); });
    const inp = document.querySelector(`input[data-score="${id}"]`);
    if (inp) { inp.value = r; inp.style.setProperty('--fill', (r * 10) + '%'); }
  },
  syncGame(gid){
    const g = byId('games', gid); if (!g) return;
    const card = document.querySelector(`.card.game[data-id="${gid}"]`);
    if (card) {
      const row = card.querySelector('.card-meta-row');
      if (row) row.innerHTML = `${I.clock}<span>${hrs(g.hours)}</span>${g.last ? `<span style="margin-left:auto">запуск ${new Date(g.last).toLocaleDateString('ru-RU')}</span>` : ''}`;
    }
    if (this.route === '/game/' + gid) {
      const meta = document.querySelector('.game-hero .meta');
      if (meta) meta.innerHTML = `${g.year || '—'} · ${esc(g.genre || 'без жанра')} · ${hrs(g.hours)} наиграно${g.last ? ' · запуск ' + new Date(g.last).toLocaleDateString('ru-RU') : ''}`;
      const kvs = document.querySelectorAll('.settings-grid .panel .d-kv b');
      if (kvs[0]) kvs[0].textContent = hrs(g.hours);
      if (kvs[1]) kvs[1].textContent = g.last ? new Date(g.last).toLocaleDateString('ru-RU') : '—';
    }
  },
  albumRateRow(a){
    const r = rating(a.id);
    const trs = DB.tracks.filter(t => t.album === a.id);
    const rated = trs.filter(t => (DB.ratings[t.id] || 0) > 0).length;
    return `<div class="rating-row"><span class="lbl">МОЯ ОЦЕНКА</span><span class="rate-seg">
      ${Array.from({ length: 10 }, (_, i) => {
        const f = Math.min(1, Math.max(0, r - i));
        const pc = Math.round(f * 100);
        if (f >= 1) return `<button class="lit" title="${i + 1}"></button>`;
        if (f > 0) return `<button class="part" title="${i + 1}"><i style="width:${pc}%"></i></button>`;
        return `<button title="${i + 1}"></button>`;
      }).join('')}
    </span><span class="rate-num">${r ? r.toLocaleString('ru-RU') : '—'}/10</span>
    </div>`;
  },
  albumTagEditor(a){
    return `<div class="tagline">${albumTags(a).map(t => hasTag(a.id, t.id)
      ? `<span class="chip removable" style="color:${t.color};border-color:${t.color}55;background:${t.color}14" data-act="tag-page" data-id="${t.id}">${esc(t.name)}<button class="chip-x" data-act="untag" data-tid="${t.id}" data-item="${a.id}" title="Убрать тег альбома">${I.x}</button></span>`
      : chip(t, `title="Тег группы — редактируется на странице группы"`)).join('')}
      <span class="tag-edit" data-act="tag-edit" data-id="${a.id}">+ тег альбома</span>
      <span class="tag-edit" data-act="goto" data-h="#/artist/${a.artist}">теги группы →</span></div>`;
  },
  tagEditor(id){
    return `<div class="tagline">${tagsOf(id).map(t => `<span class="chip removable" style="color:${t.color};border-color:${t.color}55;background:${t.color}14" data-act="tag-page" data-id="${t.id}">${esc(t.name)}<button class="chip-x" data-act="untag" data-tid="${t.id}" data-item="${id}" title="Убрать тег с этого объекта">${I.x}</button></span>`).join('')}
      <span class="tag-edit" data-act="tag-edit" data-id="${id}">+ тег</span></div>`;
  },
};