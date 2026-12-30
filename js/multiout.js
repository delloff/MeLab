// MeLab — радио-переключатель 3 выходов: один нативный AudioContext + setSinkId + дефолт Windows.
import { Bus } from './store.js';
import { Player } from './audio.js';

const OUTS = [
  { key: 'hd490',   label: 'HD 490 PRO' },
  { key: 'mdr7506', label: 'MDR-7506' },
  { key: 'z623',    label: 'Z623' },
];
const LS_ACTIVE = 'melab.outs.active';
const LS_SINK   = 'melab.outs.sinks';
const LS_LABELS = 'melab.outs.labels';
const LS_LOCK   = 'melab.outs.locked';
let locked = localStorage.getItem(LS_LOCK) !== '0';
const LS_BIT = 'melab.bitperfect';
let bitOn = localStorage.getItem(LS_BIT) === '1';

const readArr = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) && v.length === 3 ? v : d; } catch { return d; } };
let activeIndex = (() => { const v = parseInt(localStorage.getItem(LS_ACTIVE), 10); return v >= 0 && v <= 2 ? v : 0; })();
const sinks  = readArr(LS_SINK, [null, null, null]);
const labels = readArr(LS_LABELS, ['', '', '']);
let devices = [];
const instances = []; // ссылки на живые нативные AudioContext

const cleanName = s => String(s || '')
  .replace(/^(по умолчанию|default)\s*[-–—:]\s*/i, '')
  .replace(/\(\s*[0-9a-f]{4}\s*:\s*[0-9a-f]{4}\s*\)\s*$/i, '')
  .trim();
const nameFor = i => cleanName(devices.find(d => d.deviceId === sinks[i])?.label || labels[i] || '');

function applySink(ctx){
  if (typeof ctx.setSinkId !== 'function') return;
  const id = sinks[activeIndex] || '';
  if (ctx.sinkId === id) return;
  ctx.setSinkId(id).catch(() => { try { ctx.setSinkId(''); } catch {} });
}

// Перехватчик: один нативный контекст, сразу с сохранённым sink активного выхода.
const RealAC = window.AudioContext || window.webkitAudioContext;
function ACFactory(opts){
  const ctx = new RealAC(opts);
  instances.push(ctx);
  const origClose = ctx.close.bind(ctx);
  ctx.close = () => { const i = instances.indexOf(ctx); if (i >= 0) instances.splice(i, 1); return origClose(); };
  applySink(ctx);
  return ctx;
}
window.AudioContext = ACFactory;
window.webkitAudioContext = ACFactory;

function postDefault(i){
  const name = nameFor(i);
  if (!name) return;
  fetch('/api/set-default-audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => {});
}

async function selectOut(i){
  activeIndex = i;
  localStorage.setItem(LS_ACTIVE, String(i));
  paintButtons();
  for (const ctx of instances) {
    if (ctx.state === 'closed') continue;
    try {
      if (typeof ctx.setSinkId === 'function') await ctx.setSinkId(sinks[i] || '');
      if (ctx.state === 'suspended') await ctx.resume();
    } catch (e) { console.error('[MeLab] setSinkId failed:', e); }
  }
  const nm = nameFor(i);
  postDefault(i);
  if (bitOn && Player.current && Player.current.src === 'file') {
    if (Player.playing) Player.bitSwitch(nm);
    else fetch('/api/direct/device', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nm }) }).catch(() => {});
  }
}

function setSink(i, id, label){
  sinks[i] = id || null;
  labels[i] = cleanName(label || '');
  localStorage.setItem(LS_SINK, JSON.stringify(sinks));
  localStorage.setItem(LS_LABELS, JSON.stringify(labels));
  if (i === activeIndex) instances.forEach(applySink);
}

async function refreshDevices(withPermission = true){
  if (withPermission) {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); } catch {}
  }
  try { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); }
  catch { devices = []; }
  fillSelects();
  return devices;
}

window.MeLabOuts = { selectOut, setSink, refreshDevices, sinks, labels, name: () => nameFor(activeIndex), get active(){ return activeIndex; }, get devices(){ return devices; } };

// ---------- Bit-Perfect (WASAPI Exclusive) ----------
const BIT_ICON = '<svg viewBox="0 0 24 24"><path d="M3 12h2l2-5 3 10 3-14 3 12 2-3h3"/></svg>';
function fmtRate(r){ const k = (r || 0) / 1000; return (k % 1 ? k.toFixed(1) : String(k)) + ' kHz'; }
function mountBit(host){
  const outs = host || document.querySelector('.sb-outs');
  if (!outs || outs.querySelector('.sb-bitperfect')) return;
  const el = document.createElement('div');
  el.className = 'sb-bitperfect';
  el.innerHTML = '<div class="bp-l"><div class="bp-t">' + BIT_ICON + '<span>Bit-Perfect</span></div><div class="bp-s"></div></div><div class="bp-sw"><i></i></div>';
  el.onclick = () => setBit(!bitOn);
  if (!outs.querySelector('.sb-bp-sep')) { const sep = document.createElement('div'); sep.className = 'sb-bp-sep'; outs.appendChild(sep); }
  let s = el.querySelector('.bp-s');
  if (!s) { s = document.createElement('div'); s.className = 'bp-s'; (el.querySelector('.bp-l') || el).appendChild(s); }
  el.classList.toggle('on', bitOn);
  s.textContent = bitOn ? 'WASAPI Exclusive готов' : 'Микшер Windows (Shared)';
  outs.appendChild(el);
  if (!outs.querySelector('.sb-bp-sep-bottom')) { const sep2 = document.createElement('div'); sep2.className = 'sb-bp-sep sb-bp-sep-bottom'; outs.appendChild(sep2); }
  paintBit();
}
function paintBit(st){
  const el = document.querySelector('.sb-bitperfect');
  if (!el) return;
  el.classList.toggle('on', bitOn);
  el.classList.toggle('playing', bitOn && !!(st && st.playing));
  let s = el.querySelector('.bp-s');
  if (!s) { s = document.createElement('div'); s.className = 'bp-s'; (el.querySelector('.bp-l') || el).appendChild(s); }
  if (!bitOn) { s.textContent = 'Микшер Windows (Shared)'; s.classList.remove('live'); return; }
  if (st && st.playing && st.sample_rate) { s.textContent = 'WASAPI · ' + fmtRate(st.sample_rate) + ' / ' + (st.bit_depth || 16) + '-bit'; s.classList.add('live'); }
  else { s.textContent = 'WASAPI Exclusive готов'; s.classList.remove('live'); }
}
async function setBit(v){
  bitOn = v;
  localStorage.setItem(LS_BIT, v ? '1' : '0');
  paintBit();
  if (v) await Player.bitEnable(); else await Player.bitDisable();
  bitPoll();
}
let _bitT = null;
async function bitPoll(){
  clearTimeout(_bitT);
  if (!bitOn) return;
  if (!Player._bitBusy) { try { const r = await fetch('/api/direct/status'); if (r.ok) paintBit(await r.json()); } catch {} }
  _bitT = setTimeout(bitPoll, 1000);
}
window.MeLabBit = { get on(){ return bitOn; }, set: setBit };

// ---------- UI ----------
const css = `
.sb-outs{margin-top:0;padding-top:0;border-top:none}
#side-stat{margin-top:0;padding-top:0;border-top:none}
.sb-outs-title{font-size:10px;letter-spacing:.08em;color:var(--muted);margin-bottom:8px;font-weight:700;text-transform:uppercase}
.sb-list{display:flex;flex-direction:column;gap:6px}
.out-btn{display:flex;align-items:center;gap:9px;width:100%;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid var(--line2);color:var(--muted);font-size:12px;font-weight:700;letter-spacing:.3px;cursor:pointer;transition:.15s;text-align:left}
.out-btn svg{width:16px;height:16px;flex:none;transition:.15s}
.out-btn:hover{color:var(--text);border-color:var(--violet);background:rgba(139,92,246,.08)}
.out-btn.on{color:#fff;border-color:transparent;background:linear-gradient(135deg,var(--violet),var(--magenta));box-shadow:0 4px 16px rgba(139,92,246,.45)}
.out-btn.on svg{color:#fff}
.outs-panel .field{margin-bottom:10px}
.outs-lockrow{display:flex;justify-content:flex-end;margin-top:14px}
.outs-lock{display:flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:none;background:none;color:var(--muted);cursor:pointer;transition:color .18s}
.outs-lock svg{width:20px;height:20px}
.outs-lock:hover{color:var(--text)}
.outs-lock.pop svg{animation:lockpop .3s ease}
@keyframes lockpop{0%{transform:scale(.75) rotate(-6deg)}60%{transform:scale(1.15) rotate(3deg)}100%{transform:scale(1) rotate(0)}}
.outs-panel select:disabled{opacity:.55;cursor:not-allowed}
.sb-bp-sep{height:1px;background:var(--line);margin:14px 0}
.sb-bitperfect{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);cursor:pointer;transition:border-color .2s ease,background .2s ease,box-shadow .2s ease;user-select:none}
.sb-bitperfect:hover{background:rgba(255,255,255,.05)}
.sb-bitperfect.on{border-color:rgba(168,85,247,.9);background:rgba(168,85,247,.07);box-shadow:0 0 0 1px rgba(168,85,247,.3),0 0 14px rgba(168,85,247,.3)}
.sb-bitperfect.on:hover{background:rgba(168,85,247,.1)}
.bp-l{min-width:0}
.bp-t{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--text)}
.bp-t svg{width:14px;height:14px;color:var(--violet2);flex:none}
.sb-bitperfect.on .bp-t svg path{stroke-dasharray:52;animation:bpDraw 2.4s ease-in-out infinite}
@keyframes bpDraw{0%{stroke-dashoffset:52}40%{stroke-dashoffset:0}60%{stroke-dashoffset:0}100%{stroke-dashoffset:-52}}
@media (prefers-reduced-motion:reduce){.sb-bitperfect.on .bp-t svg path{animation:none;stroke-dashoffset:0}}
.bp-s{margin-top:2px;font-size:10px;color:rgba(255,255,255,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-s.live{color:#c4b5fd}
.bp-sw{flex:none;width:34px;height:18px;border-radius:999px;background:rgba(255,255,255,.14);position:relative;transition:background .2s ease,box-shadow .2s ease}
.bp-sw i{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .2s ease;box-shadow:0 1px 3px rgba(0,0,0,.4)}
.sb-bitperfect.on .bp-sw{background:linear-gradient(135deg,var(--violet),var(--magenta));box-shadow:0 0 10px rgba(168,85,247,.45)}
.sb-bitperfect.on .bp-sw i{left:18px}
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

const OUT_ICONS = {
  hd490: '<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/></svg>',
  mdr7506: '<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/></svg>',
  z623: '<svg viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="14" r="3.5"/><circle cx="12" cy="7.5" r="1.5"/></svg>',
};
function mountButtons(){
  document.querySelectorAll('.pb-outs').forEach(n => n.remove()); // в плеере кнопок больше нет
  const side = document.querySelector('#sidebar');
  if (!side || side.querySelector('.sb-outs')) return;
  const foot = side.querySelector('.side-foot') || side;
  const anchor = foot.querySelector('.side-stat') || foot.querySelector('.side-ver');
  const box = document.createElement('div'); box.className = 'sb-outs';
  box.innerHTML = '<div class="sb-outs-title">АУДИОВЫХОД</div><div class="sb-list">' +
    OUTS.map((o, i) => `<button class="out-btn" data-out="${i}" title="Выход ${i + 1}">${OUT_ICONS[o.key]}<span>${o.label}</span></button>`).join('') +
    '</div>';
  box.querySelectorAll('.out-btn').forEach(b => {
    b.onclick = () => { selectOut(+b.dataset.out).catch(e => console.error('[MeLab] selectOut failed:', e)); };
  });
  mountBit(box);
  if (anchor) foot.insertBefore(box, anchor); // сверху вниз: аудио -> статистика -> версия
  else foot.prepend(box);
  paintButtons();
}
function paintButtons(){
  document.querySelectorAll('.out-btn').forEach(b => b.classList.toggle('on', +b.dataset.out === activeIndex));
}
const LOCK_ICONS = {
  on: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/><circle cx="12" cy="16" r="1.4"/></svg>',
  off: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 7.7-1.5"/><circle cx="12" cy="16" r="1.4"/></svg>',
};
function applyLock(){
  const panel = document.querySelector('.outs-panel');
  if (!panel) return;
  panel.querySelectorAll('select[data-sink]').forEach(s => { s.disabled = locked; });
  const b = panel.querySelector('.outs-lock');
  if (b) {
    b.innerHTML = locked ? LOCK_ICONS.on : LOCK_ICONS.off;
    b.title = locked ? 'Разблокировать выбор устройств' : 'Заблокировать выбор устройств';
    b.setAttribute('aria-pressed', locked ? 'true' : 'false');
  }
}
function mountSettings(){
  if (!location.hash.startsWith('#/settings')) return;
  const grid = document.querySelector('.settings-grid');
  if (!grid || grid.querySelector('.outs-panel')) return;
  const panel = document.createElement('div'); panel.className = 'panel outs-panel';
  panel.innerHTML = `<h3>Аудиовыходы (3 ЦАП)</h3>
    <div class="p-sub">Кнопки в сайдбаре работают как переключатель: активен один выход. Выбранное устройство становится дефолтным в Windows (YouTube и колесико громкости следуют за ним).</div>
    <button class="btn sm" id="outs-refresh">Обновить список аудиоустройств</button>
    <div style="height:12px"></div>
    ${OUTS.map((o, i) => `<div class="field"><label>${o.label} — выход ${i + 1}</label><select data-sink="${i}"></select></div>`).join('')}
    <div class="outs-lockrow"><button class="outs-lock" type="button" aria-label="Замок выбора устройств"></button></div>`;
  grid.prepend(panel);
  panel.querySelector('#outs-refresh').onclick = async () => { await refreshDevices(); };
  panel.querySelectorAll('select[data-sink]').forEach(sel => {
    sel.onchange = () => {
      if (locked) return;
      const dev = devices.find(d => d.deviceId === sel.value);
      setSink(+sel.dataset.sink, sel.value, dev ? dev.label : '');
    };
  });
  panel.querySelector('.outs-lock').onclick = e => {
    locked = !locked;
    localStorage.setItem(LS_LOCK, locked ? '1' : '0');
    applyLock();
    const b = e.currentTarget;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  };
  fillSelects();
  applyLock();
}
function fillSelects(){
  document.querySelectorAll('select[data-sink]').forEach(sel => {
    const i = +sel.dataset.sink;
    sel.innerHTML = `<option value="">По умолчанию (Windows)</option>` +
      devices.map(d => `<option value="${d.deviceId}">${d.label || 'Аудиовыход ' + (devices.indexOf(d) + 1)}</option>`).join('');
    sel.value = sinks[i] || '';
  });
}

mountButtons();
mountSettings();
mountBit();
bitPoll();
Bus.on('track', () => { if (bitOn) bitPoll(); });
Bus.on('change', mountSettings);
window.addEventListener('hashchange', mountSettings);
let moQueued = false;
const mo = new MutationObserver(() => {
  if (moQueued) return;
  moQueued = true;
  requestAnimationFrame(() => { moQueued = false; mountButtons(); mountSettings(); mountBit(); });
});
mo.observe(document.body, { childList: true, subtree: true });
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', () => { instances.forEach(applySink); refreshDevices(false); });
}

// Старт: фон-обновление списка + мгновенный дефолт по сохранённому имени активного выхода.
refreshDevices();
postDefault(activeIndex);