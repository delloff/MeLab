// MeLab — описание группы: просмотр, раскрытие, редактор с форматом.
import { esc } from '../store.js';
import { I, $ } from './helpers.js';

export const bio = {
  artistBio(a){ return this.bioBlock(a, 'artist'); },
  gameBio(g){ return this.bioBlock(g, 'game'); },
  bioBlock(a, kind){
    if (this._bioEdit === a.id) {
      const presets = ['#ece9ff','#8f8ab8','#a855f7','#ff3df2','#22d3ee','#ffb020','#34d399','#ff4d6d','#60a5fa','#f472b6','#a3e635','#fb923c'];
      return `<div class="ah-bio"><div class="bio-editor">
        <div class="bio-bar">
          <button class="bio-btn" data-bio-cmd="bold" title="Жирный"><b>B</b></button>
          <button class="bio-btn" data-bio-cmd="italic" title="Курсив"><i>I</i></button>
          <button class="bio-btn" data-bio-cmd="underline" title="Подчёркнутый"><u>U</u></button>
          <button class="bio-btn" data-bio-cmd="strikeThrough" title="Зачёркнутый"><s>S</s></button>
          <span class="bio-sep"></span>
          ${presets.map(c => `<button class="swatch" data-bio-color="${c}" style="--c:${c}" title="Цвет текста"></button>`).join('')}
          <label class="swatch custom bio-custom" title="Свой цвет">+<input type="color" id="bio-color" value="#a855f7"></label>
          <span class="bio-sep"></span>
          <button class="bio-btn" data-bio-cmd="insertUnorderedList" title="Маркированный список"><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg></button>
          <button class="bio-btn" data-bio-cmd="insertOrderedList" title="Нумерованный список"><svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><text x="3" y="8.5" font-size="7" fill="currentColor" stroke="none">1</text><text x="3" y="14.5" font-size="7" fill="currentColor" stroke="none">2</text><text x="3" y="20.5" font-size="7" fill="currentColor" stroke="none">3</text></svg></button>
          <button class="bio-btn" data-bio-cmd="createLink" title="Ссылка">${I.link}</button>
          <button class="bio-btn" data-bio-cmd="clear" title="Убрать формат с выделенного">${I.x}</button>
          <button class="bio-btn" data-bio-cmd="clearAll" title="Убрать всё форматирование: шрифты, цвета, размеры"><svg viewBox="0 0 24 24"><path d="M5 6h10M10 6v12"/><path d="M16 15l5 5M21 15l-5 5"/></svg></button>
        </div>
        <div class="bio-area" id="bio-area" contenteditable="true">${this._bioDraft || ''}</div>
        <div class="bio-acts"><button class="btn sm ghost" data-act="bio-cancel">Отмена</button>
        <button class="btn sm primary" data-act="bio-save" data-id="${a.id}">${I.check} Сохранить</button></div>
      </div></div>`;
    }
    const html = this.bioClean(a.bio || '');
    if (!html.trim()) return `<div class="ah-bio bio-none"><button class="bio-edit-btn" data-act="bio-edit" data-id="${a.id}" data-kind="${kind}" title="Добавить описание">${I.edit}</button></div>`;
    const open = this._bioOpen === a.id;
    return `<div class="ah-bio"><div class="ah-bio-view ${open ? 'open' : 'clamped'}" id="bio-view">${html}</div>
      <button class="bio-more hidden" data-act="bio-toggle" data-id="${a.id}" id="bio-more">${open ? '−' : '+'}</button>
      <button class="bio-edit-btn" data-act="bio-edit" data-id="${a.id}" data-kind="${kind}" title="Редактировать описание">${I.edit}</button></div>`;
  },
  bioCmd(cmd, val){
    const ar = $('#bio-area'); if (!ar) return;
    ar.focus();
    if (this._bioRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(this._bioRange); }
    try { document.execCommand('styleWithCSS', false, false); } catch {}
    if (cmd === 'createLink') {
      const u = prompt('Адрес ссылки (https://…):', 'https://');
      if (!u || !/^https?:\/\//i.test(u.trim())) return;
      document.execCommand('createLink', false, u.trim());
    } else if (cmd === 'clear') {
      document.execCommand('removeFormat'); document.execCommand('unlink');
    } else if (cmd === 'clearAll') {
      const plain = (ar.innerText || '').replace(/\u00a0/g, ' ');
      ar.innerHTML = plain.split('\n').map(l => esc(l)).join('<br>');
      const r = document.createRange(); r.selectNodeContents(ar); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); this._bioRange = r.cloneRange();
    } else document.execCommand(cmd, false, val || null);
    this._bioDraft = ar.innerHTML;
    const s = getSelection(); if (s && s.rangeCount) this._bioRange = s.getRangeAt(0).cloneRange();
    this.bioBar();
  },
  bioBar(){
    for (const c of ['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList']) {
      let on = false; try { on = document.queryCommandState(c); } catch {}
      const b = document.querySelector(`[data-bio-cmd="${c}"]`); if (b) b.classList.toggle('on', on);
    }
  },
  bioFit(){
    const v = $('#bio-view'), b = $('#bio-more'); if (!v || !b) return;
    const open = v.classList.contains('open');
    b.classList.toggle('hidden', !open && v.scrollHeight <= 135);
  },
  bioClean(html){
    const t = document.createElement('template'); t.innerHTML = String(html || '');
    const OK = { B:1, STRONG:1, I:1, EM:1, U:1, S:1, STRIKE:1, SPAN:1, BR:1, DIV:1, P:1, A:1, FONT:1, UL:1, OL:1, LI:1 };
    const BAD = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|IMG|VIDEO|AUDIO|SVG|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/;
    const walk = node => {
      for (const el of [...node.children]) {
        walk(el);
        const tag = el.tagName;
        if (!OK[tag]) { if (BAD.test(tag)) el.remove(); else el.replaceWith(...el.childNodes); continue; }
        for (const at of [...el.attributes]) {
          const n = at.name.toLowerCase();
          if (tag === 'A' && n === 'href') { if (!/^https?:\/\//i.test(at.value)) el.removeAttribute(at.name); continue; }
          if (tag === 'FONT' && n === 'color') continue;
          if (n === 'style') {
            const keep = ['color','background-color','font-weight','font-style','text-decoration','text-decoration-line','text-decoration-color','text-decoration-style','text-decoration-thickness'];
            const vals = keep.map(p => [p, el.style.getPropertyValue(p)]).filter(([, v]) => v);
            el.removeAttribute('style');
            for (const [p, v] of vals) el.style.setProperty(p, v);
            continue;
          }
          el.removeAttribute(at.name);
        }
        if (tag === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
        if (tag === 'FONT') { const sp = document.createElement('span'); const c = el.getAttribute('color'); if (c) sp.style.color = c; sp.append(...el.childNodes); el.replaceWith(sp); }
      }
    };
    walk(t.content);
    return t.innerHTML;
  },
};