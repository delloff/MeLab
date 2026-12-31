// MeLab — drawer, модалки, тосты, подтверждение, undo и редакторы сущностей.
import { DB, byId, save, Bus, esc, fmt, createPl, plTracks, plName, addToPl, patchTrack, renameAlbum, renameArtist, albumOf, artistOf, rating, hasTag, toggleTag, addTag, renameTag, mergeTag, addGame, updGame, addMovie, updMovie, snap, restore, tagsForKind, kindOfItem, setTagKinds } from '../store.js';
import { Player } from '../audio.js';
import { Files } from '../files.js';
import { Covers } from '../covers.js';
import { I, $ } from './helpers.js';

export const modals = {
  drawer(kind, id){
    this._drawer = { kind, id };
    const root = $('#drawer-root');
    let inner = '';
    if (kind === 'movie') {
      const m = byId('movies', id); if (!m) return;
      inner = `<img class="d-cover poster" src="${Covers.src('poster', m)}" alt="" data-act="cover-pick" data-id="${m.id}">
        <h2>${esc(m.title)}</h2><div class="d-sub">${m.year || '—'} · ${esc(m.genre || 'без жанра')}</div>
        ${this.scoreSlider(m.id)}${this.tagEditor(m.id)}
        <div class="d-acts">
          <button class="btn primary" data-act="cine-open" data-id="${m.id}">${I.play} ${m.resume > 60 && !m.watched ? 'Продолжить' : 'Смотреть'}</button>
          <button class="btn" data-act="copy-path" data-id="${m.id}">${I.copy} Путь</button>
          <button class="btn" data-act="movie-edit" data-id="${m.id}">${I.edit}</button>
          <button class="btn" data-act="cover-pick" data-id="${m.id}">${I.image}</button>
          <button class="btn danger" data-act="movie-del" data-id="${m.id}">${I.trash}</button>
        </div>
        <div class="d-kv"><span>Длительность</span><b>${fmt(m.dur)}</b></div>
        <div class="d-kv"><span>Прогресс</span><b>${fmt(m.resume || 0)}</b></div>
        <div class="d-kv"><span>Статус</span><b>${m.watched ? 'просмотрен' : 'не просмотрен'}</b></div>
        ${m.path ? `<div class="d-path">${esc(m.path)}</div>` : ''}`;
    }
    root.innerHTML = `<div class="scrim" data-act="drawer-close"></div>
      <div class="drawer"><button class="d-close" data-act="drawer-close">${I.x}</button>${inner}</div>`;
  },
  closeDrawer(){ this._drawer = null; $('#drawer-root').innerHTML = ''; },
  modal(html){ $('#modal-root').innerHTML = `<div class="scrim" data-act="modal-close"></div><div class="modal">${html}</div>`; },
  closeModal(){ $('#modal-root').innerHTML = ''; },
  toast(msg, type = 'info', action = null){
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `${type === 'ok' ? I.check : type === 'err' ? I.alert : I.spark}<span>${esc(msg)}</span>` + (action ? `<button>${esc(action.label)}</button>` : '');
    if (action) el.querySelector('button').onclick = () => { action.fn(); el.remove(); };
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, action ? 8000 : 4200);
  },
  confirm(msg, fn){
    this.modal(`<h3>${esc(msg)}</h3><div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button><button class="btn danger" id="cf-yes">Да</button></div>`);
    $('#cf-yes').onclick = () => { this.closeModal(); fn(); };
  },
  undoable(msg, fn){
    const s = snap();
    fn();
    this.toast(msg, 'ok', { label: 'Отменить', fn: () => { restore(s); this.toast('Отменено', 'info'); } });
  },
  editTrack(tid){
    const t = byId('tracks', tid); if (!t) return;
    const al = albumOf(t), ar = al && artistOf(al);
    const canWrite = Files.canWriteTags(t.fid);
    this.modal(`<h3>Информация о треке</h3>
      <div class="field"><label>Название</label><input id="ed-title" value="${esc(t.title)}"></div>
      <div class="field-row">
        <div class="field"><label>№ трека</label><input id="ed-no" type="text" inputmode="numeric" value="${t.no || ''}"></div>
        <div class="field"><label>Год</label><div class="field-with-check"><input id="ed-year" type="text" inputmode="numeric" value="${t.year || ''}"><label class="neon-radio-label"><input type="checkbox" id="ed-year-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
        <div class="field"><label>Жанр</label><div class="field-with-check"><input id="ed-genre" value="${esc(t.genre || '')}"><label class="neon-radio-label"><input type="checkbox" id="ed-genre-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
      </div>
      <div class="field"><label>Видео (ссылка YouTube)</label><input id="ed-video" value="${esc(t.video || '')}" placeholder="https://www.youtube.com/watch?v=…"></div>
      <div class="field"><label>Альбом</label><div class="field-with-check"><input id="ed-album" value="${esc(al?.title || '')}"><label class="neon-radio-label"><input type="checkbox" id="ed-album-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
      <div class="field"><label>Исполнитель</label><input id="ed-artist" value="${esc(ar?.name || '')}"></div>
      ${canWrite ? `<label class="neon-radio-label" style="margin-top:8px"><input type="checkbox" id="ed-write" checked><span class="neon-radio"></span><span class="neon-radio-text">Записать теги в файл ${t.fmt.toUpperCase()}</span></label>
      <div class="p-sub" style="margin-top:4px;color:var(--muted)">При сохранении обновится и база, и сам файл на диске.</div>` :
        `<div class="p-sub" style="margin-top:8px;color:var(--amber)">Запись в файл недоступна: ${t.src !== 'file' ? 'это демо-запись, файла на диске нет' : (!t.fmt || !['mp3','flac','m4a'].includes(t.fmt)) ? 'формат ' + (t.fmt || '?') + ' не поддерживается (пишем mp3, flac, m4a)' : 'файл не найден на диске — нажми «Синхронизировать» для этой папки в Настройках'}</div>`}
      <div class="m-acts">
        <button class="btn ghost" data-act="modal-close">Отмена</button>
        <button class="btn primary" id="ed-save">Сохранить</button>
      </div>`);
    $('#ed-save').onclick = async () => {
      const newTitle = $('#ed-title').value.trim() || t.title;
      const newNo = +$('#ed-no').value || 0;
      const newYear = +$('#ed-year').value || 0;
      const newGenre = $('#ed-genre').value.trim();
      const newAlbum = $('#ed-album').value.trim();
      const newArtist = $('#ed-artist').value.trim();
      patchTrack(t.id, { title: newTitle, no: newNo, year: newYear, genre: newGenre, video: $('#ed-video').value.trim() });
      if (al && newAlbum && newAlbum !== al.title) renameAlbum(al.id, { title: newAlbum });
      if (ar && newArtist && newArtist !== ar.name) renameArtist(ar.id, newArtist);
      const yearAll = $('#ed-year-all').checked;
      const genreAll = $('#ed-genre-all').checked;
      const albumAll = $('#ed-album-all').checked;
      if (yearAll || genreAll || albumAll) {
        const siblings = DB.tracks.filter(x => x.album === t.album && x.id !== t.id);
        for (const tr of siblings) {
          const p = {};
          if (yearAll) p.year = newYear;
          if (genreAll) p.genre = newGenre;
          patchTrack(tr.id, p);
        }
        if (canWrite) {
          const toWrite = siblings.filter(tr => Files.canWriteTags(tr.fid));
          if (toWrite.length) {
            let ok = 0, fail = 0, denied = false;
            for (const tr of toWrite) {
              const trAl = albumOf(tr), trAr = trAl && artistOf(trAl);
              const wp = { title: tr.title, no: tr.no, album: trAl?.title || '', artist: trAr?.name || '' };
              if (yearAll) wp.year = newYear; else wp.year = tr.year;
              if (genreAll) wp.genre = newGenre; else wp.genre = tr.genre;
              if (albumAll && newAlbum) wp.album = newAlbum;
              try { await Files.writeTags(tr.fid, wp); ok++ }
              catch (e) { fail++; if (/errno 13|permission denied|access is denied|отказано в доступе/i.test(String(e.message || e))) denied = true; }
            }
            if (ok) this.toast(`Применено к ${ok} трекам альбома`, 'ok');
            if (fail) this.toast(denied
              ? `Файлов не обновлено: ${fail}. Возможно «Только чтение» — сними галку в свойствах файлов (можно у всей папки), либо файл занят плеером: пауза и повтори.`
              : `Файлов не обновлено: ${fail} — подробности в логе сервера.`, 'err');
          }
        }
      }
      if (canWrite && $('#ed-write').checked) {
        try {
          const tags = { title: newTitle, no: newNo, year: newYear, genre: newGenre, album: newAlbum, artist: newArtist };
          await Files.writeTags(t.fid, tags);
          this.toast('Сохранено в базу и файл', 'ok');
        } catch (e) {
          const m = String(e.message || e);
          if (/errno 13|permission denied|access is denied|отказано в доступе/i.test(m))
            this.toast('В базу сохранено, но файл не обновлён: нет доступа на запись. Проверь свойства файла — сними «Только чтение». Если трек играет — поставь на паузу и сохрани снова.', 'err');
          else this.toast('В базу сохранено, файл не обновлён: ' + m, 'err');
        }
      } else {
        this.toast('Сохранено в базу', 'ok');
      }
      this.closeModal();
    };
  },
  plModal(pl){
    const isSmart = pl ? pl.type === 'smart' : false;
    this._rd = { tags: [...((pl?.rules || {}).tags || [])] };
    this.modal(`<h3>${pl ? 'Правила плейлиста' : 'Новый плейлист'}</h3>
      ${pl ? '' : `<div class="field"><label>Название</label><input id="pl-name" placeholder="Например: Ночной драйв"></div>
      <div class="field"><label>Тип</label><select id="pl-type"><option value="manual">Ручной — свой порядок треков</option><option value="smart">Умный — по тегам, обновляется сам</option></select></div>`}
      <div id="rules-wrap" class="${pl && !isSmart ? 'hidden' : ''}">
        <div class="field"><label>Теги</label>
          <div class="tagpick" id="r-tags">${tagsForKind('music').map(t => `<button class="fchip ${this._rd.tags.includes(t.id) ? 'on' : ''}" data-tid="${t.id}">${esc(t.name)}</button>`).join('')}</div></div>
        <div class="p-sub" id="pl-preview" style="margin-top:4px"></div>
      </div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="pl-save">${pl ? 'Сохранить' : 'Создать'}</button></div>`);
    const wrap = $('#rules-wrap');
    const upd = () => { const pv = $('#pl-preview'); if (pv) pv.innerHTML = `Сейчас подходит: <b style="color:var(--violet2)">${plTracks({ type: 'smart', rules: { tags: this._rd.tags } }).length}</b> треков`; };
    document.querySelectorAll('#r-tags [data-tid]').forEach(b => b.onclick = () => {
      const id = b.dataset.tid; const i = this._rd.tags.indexOf(id);
      i >= 0 ? this._rd.tags.splice(i, 1) : this._rd.tags.push(id);
      b.classList.toggle('on', this._rd.tags.includes(id)); upd();
    });
    if (!pl) $('#pl-type').onchange = e => { wrap.classList.toggle('hidden', e.target.value !== 'smart'); upd() };
    upd();
    $('#pl-save').onclick = () => {
      const rules = { tags: [...this._rd.tags] };
      if (pl) {
        const target = byId('playlists', pl.id) || pl;
        target.rules = rules; save();
        this.closeModal(); Bus.emit('change'); this.render();
        if (Player.queueSource === target.id) {
          const list = plTracks(target);
          Player.queue = list; Player.qi = Math.max(0, list.findIndex(x => x.id === Player.current?.id));
          Bus.emit('queue'); Bus.emit('track');
        }
        this.toast(`Правила сохранены — ${plTracks(byId('playlists', target.id)).length} треков`, 'ok');
      } else {
        const p = createPl($('#pl-name').value, $('#pl-type').value, rules);
        this.closeModal(); this.toast(`Плейлист «${plName(p)}» создан`, 'ok');
        location.hash = '#/playlist/' + p.id;
      }
    };
  },
  plPickModal(tids){
    const manual = DB.playlists.filter(p => p.type === 'manual');
    this.modal(`<h3>Добавить в плейлист (${tids.length} тр.)</h3>
      <div class="plpick">${manual.map(p => `<button data-plpick="${p.id}">${I.list} ${esc(p.name)}<small>${plTracks(p).length}</small></button>`).join('') || '<div class="p-sub">Ручных плейлистов нет — создай:</div>'}
      <button data-plpick="__new">${I.plus} Новый плейлист</button></div>`);
    document.querySelectorAll('[data-plpick]').forEach(b => b.onclick = () => {
      const id = b.dataset.plpick;
      if (id === '__new') { this.closeModal(); this.plModal(); return }
      addToPl(id, tids); this.closeModal(); this.sel.clear();
      this.toast(`Добавлено в «${byId('playlists', id).name}»`, 'ok');
    });
  },
  tagEditModal(itemId, bulkIds){
    this._tagEditItem = itemId;
    const ids = bulkIds && bulkIds.length ? bulkIds : [itemId];
    this._tagEditIds = ids;
    const many = ids.length > 1;
    const hasAll = tid => ids.every(id => hasTag(id, tid));
    this.modal(`<h3>${many ? `Теги объектов (${ids.length})` : 'Теги объекта'}</h3>
      <div class="tagpick" style="flex-direction:column;align-items:stretch">
        ${tagsForKind(kindOfItem(itemId)).map(t => `<div class="tagrow">
          <button class="fchip ${hasAll(t.id) ? 'on' : ''}" data-tagtoggle="${t.id}" style="flex:1;text-align:left">${esc(t.name)}</button>
          <button class="iconbtn" data-act="tag-delete-global" data-id="${t.id}" title="Удалить тег из всей библиотеки">${I.trash}</button>
        </div>`).join('')}
      </div>
      <div class="p-sub">${many ? 'Клик по тегу — добавить или убрать его со всех выбранных объектов.' : 'Клик по тегу — добавить или убрать его с этого объекта.'} Корзина справа — удалить тег совсем из библиотеки.</div>
      <div class="field"><label>Новый тег</label><input id="newtag-name" placeholder="например: ночь"></div>
      ${this.colorField('newtag-color', '#a855f7', 'новый тег')}
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Готово</button>
      <button class="btn primary" id="newtag-add">${I.plus} Создать и присвоить</button></div>`);
    document.querySelectorAll('[data-tagtoggle]').forEach(b => b.onclick = () => {
      const tid = b.dataset.tagtoggle, on = hasAll(tid);
      ids.forEach(id => { if (hasTag(id, tid) === on) toggleTag(id, tid) });
      b.classList.toggle('on', !on);
    });
    $('#newtag-add').onclick = () => {
      const n = $('#newtag-name').value.trim(); if (!n) return;
      const t = addTag(n, $('#newtag-color').value, '', [kindOfItem(itemId)]);
      ids.forEach(id => toggleTag(id, t.id));
      this.closeModal(); this.toast(many ? `Тег «${t.name}» присвоен ${ids.length} объектам` : `Тег «${t.name}» создан и присвоен`, 'ok');
    };
  },
  colorField(id, val, name){
    const presets = ['#a855f7','#ff3df2','#22d3ee','#ffb020','#34d399','#ff4d6d','#60a5fa','#f472b6','#a3e635','#fb923c'];
    return `<div class="field"><label>Цвет тега</label>
      <div class="tagpreview"><span class="chip" id="${id}-prev" style="color:${val};border-color:${val}55;background:${val}14">${esc(name || 'новый тег')}</span></div>
      <div class="swatches" data-colorfor="${id}">
        ${presets.map(c => `<button class="swatch ${c === val ? 'on' : ''}" data-act="swatch" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}
        <button class="swatch custom" data-act="swatch-custom" data-id="${id}" title="Свой цвет">+</button>
      </div>
      <input type="color" id="${id}" value="${val}" class="hidden">
    </div>`;
  },
  syncColor(id){
    const inp = document.getElementById(id); if (!inp) return;
    const v = inp.value;
    const p = document.getElementById(id + '-prev');
    if (p) { p.style.color = v; p.style.borderColor = v + '55'; p.style.background = v + '14' }
    document.querySelectorAll(`.swatches[data-colorfor="${id}"] .swatch[data-c]`)
      .forEach(s => s.classList.toggle('on', s.dataset.c === v));
  },
  gMenu(id, anchor){
    this.closeGMenu();
    const el = document.createElement('div');
    el.className = 'gx-menu'; el.id = 'gx-menu';
    el.innerHTML = `
      <button data-act="game-edit" data-id="${id}">${I.edit} Изменить</button>
      <button data-act="cover-pick" data-id="${id}">${I.image} Обложка</button>
      <button data-act="bg-pick" data-id="${id}">${I.image} Фон</button>
      <button data-act="copy-exe" data-id="${id}">${I.copy} Скопировать exe</button>`;
    document.body.appendChild(el);
    const r = anchor.getBoundingClientRect();
    el.style.top = Math.min(innerHeight - el.offsetHeight - 12, r.bottom + 8) + 'px';
    el.style.left = Math.max(12, Math.min(innerWidth - el.offsetWidth - 12, r.left)) + 'px';
    this._gMenu = el;
    el.addEventListener('click', e => { if (e.target.closest('button')) this.closeGMenu() });
    setTimeout(() => {
      this._gMenuOut = e => { if (!e.target.closest('.gx-menu') && !e.target.closest('.gx-menubtn')) this.closeGMenu() };
      document.addEventListener('click', this._gMenuOut);
    }, 0);
  },
  closeGMenu(){
    this._gMenu = null;
    if (this._gMenuOut) { document.removeEventListener('click', this._gMenuOut); this._gMenuOut = null }
    const el = document.getElementById('gx-menu'); if (el) el.remove();
  },
  bgEditor(gid){
    this.closeBgEditor();
    const g = byId('games', gid); if (!g) return;
    const st = this._bgEd = { gid, x: g.bgx ?? 100, y: g.bgy ?? 0, z: g.bgz ?? 100 };
    const el = document.createElement('div');
    el.className = 'bged'; el.id = 'bged';
    el.innerHTML = `<div class="bged-head"><b>${I.edit} Кадрирование фона</b>
        <button class="iconbtn" data-bged="close" title="Закрыть (Esc)">${I.x}</button></div>
      <div class="bged-prev"><img src="${g.bg || Covers.src('game', g)}" alt=""></div>
      <label class="bged-row"><span>Позиция X</span><input type="range" min="0" max="100" value="${st.x}" data-bged="x"><b data-bged="xv">${st.x}%</b></label>
      <label class="bged-row"><span>Позиция Y</span><input type="range" min="0" max="100" value="${st.y}" data-bged="y"><b data-bged="yv">${st.y}%</b></label>
      <label class="bged-row"><span>Масштаб</span><input type="range" min="50" max="200" step="1" value="${st.z}" data-bged="z"><b data-bged="zv">${st.z}%</b></label>
      <div class="bged-acts">
        <button class="btn sm ghost" data-bged="reset">Сбросить</button>
        <button class="btn sm" data-bged="file">${I.up} Другой файл</button>
        <button class="btn sm danger" data-act="bg-del" data-id="${gid}">${I.trash} Удалить фон</button>
        <button class="btn sm primary" data-bged="save">${I.check} Сохранить</button>
      </div>`;
    document.body.appendChild(el);
    const apply = () => {
      const im = st.z < 100 ? 'var(--gxmask)' : 'none';
      el.style.setProperty('--imgmask', im);
      const w = document.querySelector('.gx-bgwrap');
      if (w) { w.style.setProperty('--bx', st.x + '%'); w.style.setProperty('--by', st.y + '%'); w.style.setProperty('--bz', st.z / 100); w.style.setProperty('--imgmask', im) }
      const p = el.querySelector('.bged-prev img');
      if (p) { p.style.objectPosition = st.x + '% ' + st.y + '%'; p.style.transformOrigin = st.x + '% ' + st.y + '%'; p.style.transform = 'scale(' + st.z / 100 + ')' }
      el.querySelector('[data-bged="xv"]').textContent = st.x + '%';
      el.querySelector('[data-bged="yv"]').textContent = st.y + '%';
      el.querySelector('[data-bged="zv"]').textContent = st.z + '%';
    };
    st.sync = () => {
      const gg = byId('games', gid); if (!gg) { this.closeBgEditor(); return }
      st.x = gg.bgx ?? 100; st.y = gg.bgy ?? 0; st.z = gg.bgz ?? 100;
      el.querySelector('[data-bged="x"]').value = st.x;
      el.querySelector('[data-bged="y"]').value = st.y;
      el.querySelector('[data-bged="z"]').value = st.z;
      const p = el.querySelector('.bged-prev img'); if (p) p.src = gg.bg || Covers.src('game', gg);
      apply();
    };
    el.addEventListener('input', e => {
      const k = e.target.dataset.bged; if (!k) return;
      st[k] = +e.target.value; apply();
    });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-bged]'); if (!b) return;
      const k = b.dataset.bged;
      if (k === 'close') this.closeBgEditor();
      else if (k === 'reset') {
        st.x = 100; st.y = 0; st.z = 100;
        el.querySelector('[data-bged="x"]').value = 100;
        el.querySelector('[data-bged="y"]').value = 0;
        el.querySelector('[data-bged="z"]').value = 100;
        apply();
      }
      else if (k === 'file') { this._bgPickId = gid; document.getElementById('bgfile').click() }
      else if (k === 'save') {
        const gg = byId('games', gid);
        if (gg) { gg.bgx = st.x; gg.bgy = st.y; gg.bgz = st.z; save(); Bus.emit('change') }
        this.closeBgEditor(); this.toast('Кадрирование фона сохранено', 'ok');
      }
    });
    apply();
  },
  closeBgEditor(){ this._bgEd = null; const el = document.getElementById('bged'); if (el) el.remove() },
  pathModal(kind){
    const kindName = { music: 'Музыка', movies: 'Фильмы', photos: 'Фото', games: 'Игры' };
    const cur = (DB.settings.roots.find(r => r.kind === kind && r.mode === 'server') || {}).path || '';
    const ph = { music: 'Z:\\Music', movies: 'D:\\Фильмы', photos: 'D:\\Фото', games: 'D:\\Игры' }[kind];
    this.modal(`<h3>Папка — ${kindName[kind]}</h3>
      <div class="field"><label>Путь к папке на диске</label><input id="srv-path" value="${esc(cur)}" placeholder="${ph}"></div>
      <div class="p-sub">Путь сохранится и будет виден в списке папок. Кнопка обновления синхронизирует её автоматически, без проводника.</div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="srv-go">${I.link} Подключить</button></div>`);
    $('#srv-go').onclick = () => { const v = $('#srv-path').value; this.closeModal(); Files.connectServer(kind, v) };
  },
  tagModal(t){
    this.modal(`<h3>${t ? 'Тег' : 'Новый тег'}</h3>
      <div class="field"><label>Название</label><input id="tag-name" value="${t ? esc(t.name) : ''}" placeholder="ночь, драйв, дорога…"></div>
      ${this.colorField('tag-color', t ? t.color : '#a855f7', t ? t.name : 'новый тег')}
      <div class="field"><label>Группа (внутри группы — ИЛИ, между группами — И)</label>
        <select id="tag-group">
          <option value="" ${!t?.group ? 'selected' : ''}>Свой тег (строгое И)</option>
          <option value="genre" ${t?.group === 'genre' ? 'selected' : ''}>Жанр</option>
          <option value="country" ${t?.group === 'country' ? 'selected' : ''}>Страна</option>
          <option value="mood" ${t?.group === 'mood' ? 'selected' : ''}>Настроение</option>
        </select></div>
      <div class="field"><label>Разделы, где показывать тег</label>
        <div class="kindpick" id="tag-kinds">${[['music','Музыка'],['movies','Фильмы'],['games','Игры']].map(([k, lbl]) => `<label class="neon-radio-label"><input type="checkbox" data-kind="${k}" ${(t?.kinds || ['music','movies','games']).includes(k) ? 'checked' : ''}><span class="neon-radio"></span><span class="neon-radio-text">${lbl}</span></label>`).join('')}</div></div>
      ${t ? `<div class="field"><label>Объединить с… (все объекты перейдут)</label><select id="tag-merge"><option value="">— не объединять —</option>${DB.tags.filter(x => x.id !== t.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="tag-save">Сохранить</button></div>`);
    $('#tag-save').onclick = () => {
      const n = $('#tag-name').value, c = $('#tag-color').value, g = $('#tag-group').value;
      const kinds = [...document.querySelectorAll('#tag-kinds input:checked')].map(i => i.dataset.kind);
      if (t) { renameTag(t.id, n, c, g); setTagKinds(t.id, kinds.length ? kinds : (t.kinds || ['music','movies','games']));
        const m = $('#tag-merge').value; if (m) mergeTag(t.id, m);
        this.toast('Тег обновлён', 'ok');
      } else { if (!n.trim()) return; addTag(n, c, g, kinds.length ? kinds : ['music','movies','games']); this.toast('Тег создан', 'ok') }
      this.closeModal();
    };
  },
  gameModal(g){
    this.modal(`<h3>${g ? 'Игра' : 'Новая игра'}</h3>
      <div class="field"><label>Название</label><input id="g-name" value="${g ? esc(g.title) : ''}"></div>
      ${g ? this.scoreSlider(g.id) : ''}
      <div class="field-row">
        <div class="field"><label>Год</label><input id="g-year" type="text" inputmode="numeric" value="${g?.year || ''}"></div>
        <div class="field"><label>Жанр</label><input id="g-genre" value="${g ? esc(g.genre) : ''}" placeholder="RPG, гонки…"></div>
      </div>
      <div class="field"><label>Разработчик</label><input id="g-dev" value="${g ? esc(g.dev || '') : ''}" placeholder="Game Science…"></div>
      <div class="field-row">
        <div class="field"><label>Игровой движок</label><input id="g-engine" value="${g ? esc(g.engine || '') : ''}" placeholder="Unreal Engine 5…"></div>
        <div class="field"><label>Аудиодвижок</label><input id="g-audio" value="${g ? esc(g.audio || '') : ''}" placeholder="Wwise, FMOD…"></div>
      </div>
      <div class="field"><label>Путь к exe / ярлыку</label><input id="g-exe" value="${g ? esc(g.exe || '') : ''}" placeholder="D:\\Games\\MyGame\\game.exe"></div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="g-save">Сохранить</button></div>`);
    $('#g-save').onclick = () => {
      const o = { title: $('#g-name').value.trim() || 'Без названия', year: +$('#g-year').value || 0, genre: $('#g-genre').value.trim(), dev: $('#g-dev').value.trim(), engine: $('#g-engine').value.trim(), audio: $('#g-audio').value.trim(), exe: $('#g-exe').value.trim().replace(/^"+|"+$/g, '') };
      if (g) { updGame(g.id, o); this.toast('Игра обновлена', 'ok') } else { addGame(o); this.toast('Игра добавлена', 'ok') }
      this.closeModal();
    };
  },
  movieModal(m){
    this.modal(`<h3>${m ? 'Фильм' : 'Новый фильм'}</h3>
      <div class="field"><label>Название</label><input id="m-name" value="${m ? esc(m.title) : ''}"></div>
      <div class="field-row">
        <div class="field"><label>Год</label><input id="m-year" type="number" value="${m?.year || ''}"></div>
        <div class="field"><label>Длительность, мин</label><input id="m-dur" type="number" value="${m ? Math.round((m.dur || 0) / 60) : ''}"></div>
      </div>
      <div class="field"><label>Жанр</label><input id="m-genre" value="${m ? esc(m.genre) : ''}"></div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="m-save">Сохранить</button></div>`);
    $('#m-save').onclick = () => {
      const o = { title: $('#m-name').value.trim() || 'Без названия', year: +$('#m-year').value || 0, dur: (+$('#m-dur').value || 0) * 60, genre: $('#m-genre').value.trim() };
      if (m) { updMovie(m.id, o); this.toast('Фильм обновлён', 'ok') } else { addMovie(o); this.toast('Фильм добавлен', 'ok') }
      this.closeModal();
    };
  },
};