// MeLab — 3 независимых аудиовыхода (3 ЦАП) поверх одного декодера.
// Перехватывает AudioContext: внутри держит пул из 3 реальных контекстов,
// каждый со своим setSinkId и своим enable-Gain (mute/unmute, без stop/start).
import { Bus } from './store.js';
import { Player } from './audio.js';

const OUTS = [
  { key: 'hd490',  label: 'HD 490 PRO' },
  { key: 'mdr7506', label: 'MDR-7506' },
  { key: 'z623',   label: 'Z623' },
];
const LS_ON = 'melab.outs.enabled';
const LS_SINK = 'melab.outs.sinks';
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) && v.length === 3 ? v : d; } catch { return d; } };
const enabled = read(LS_ON, [true, false, false]);
const sinks = read(LS_SINK, [null, null, null]);
let devices = [];
const instances = [];

const mparam = params => new Proxy({
  get value(){ return params[0].value; },
  set value(v){ params.forEach(p => { p.value = v; }); },
  setValueAtTime(v, t){ params.forEach(p => p.setValueAtTime(v, t)); return this; },
  linearRampToValueAtTime(v, t){ params.forEach(p => p.linearRampToValueAtTime(v, t)); return this; },
  exponentialRampToValueAtTime(v, t){ params.forEach(p => p.exponentialRampToValueAtTime(v, t)); return this; },
  setTargetAtTime(v, t, c){ params.forEach(p => p.setTargetAtTime(v, t, c)); return this; },
  cancelScheduledValues(t){ params.forEach(p => p.cancelScheduledValues(t)); return this; },
  cancelAndHoldAtTime(t){ params.forEach(p => p.cancelAndHoldAtTime && p.cancelAndHoldAtTime(t)); return this; },
}, {
  get(t, p){ if (p in t) return t[p]; const v = params[0][p]; return typeof v === 'function' ? v.bind(params[0]) : v; },
  set(t, p, v){ params.forEach(pp => { try { pp[p] = v; } catch {} }); return true; },
});

function wrap(nodes, ctxs, kind){
  const base = {
    __nodes: nodes,
    connect(t, ...r){ nodes.forEach((n, i) => n.connect(t && t.__nodes ? t.__nodes[i] : t, ...r)); return t; },
    disconnect(...r){ nodes.forEach(n => { try { n.disconnect(...r); } catch {} }); },
  };
  if (kind === 'source' || kind === 'osc') {
    base.start = (w = 0, o = 0, d) => {
      const b = ctxs[0].currentTime, lead = 0.06;
      nodes.forEach((n, i) => {
        const ww = w > 0 ? ctxs[i].currentTime + (w - b) + lead : ctxs[i].currentTime + lead;
        if (d !== undefined) n.start(ww, o, d); else n.start(ww, o);
      });
    };
    base.stop = (w = 0) => { const b = ctxs[0].currentTime; nodes.forEach((n, i) => { try { n.stop(w > 0 ? ctxs[i].currentTime + (w - b) : ctxs[i].currentTime); } catch {} }); };
  }
  if (kind === 'analyser') {
    ['getByteTimeDomainData', 'getFloatTimeDomainData', 'getByteFrequencyData', 'getFloatFrequencyData']
      .forEach(m => { base[m] = arr => nodes[0][m](arr); });
  }
  return new Proxy(base, {
    get(t, p){
      if (p in t) return t[p];
      const v0 = nodes[0][p];
      if (v0 && typeof AudioParam !== 'undefined' && v0 instanceof AudioParam) return mparam(nodes.map(n => n[p]));
      return typeof v0 === 'function' ? v0.bind(nodes[0]) : v0;
    },
    set(t, p, v){
      if (p in t) { t[p] = v; return true; }
      if (p === 'onended') { nodes[0].onended = v; return true; }
      nodes.forEach(n => { try { n[p] = v; } catch {} });
      return true;
    },
  });
}

const RealAC = window.AudioContext || window.webkitAudioContext;
class MultiContext {
  constructor(opts){
    this.ctxs = [0, 1, 2].map(() => { try { return new RealAC(opts); } catch { return new RealAC(); } });
    this.enableGains = this.ctxs.map((c, i) => { const g = c.createGain(); g.gain.value = enabled[i] ? 1 : 0; g.connect(c.destination); return g; });
    this.dest = wrap(this.enableGains, this.ctxs, 'node');
    instances.push(this);
    this.ctxs.forEach((c, i) => applySink(c, i));
  }
  get currentTime(){ return this.ctxs[0].currentTime; }
  get sampleRate(){ return this.ctxs[0].sampleRate; }
  get state(){ return this.ctxs[0].state; }
  get destination(){ return this.dest; }
  resume(){ return Promise.all(this.ctxs.map(c => c.resume())); }
  suspend(){ return Promise.all(this.ctxs.map(c => c.suspend())); }
  close(){ const i = instances.indexOf(this); if (i >= 0) instances.splice(i, 1); return Promise.all(this.ctxs.map(c => c.close())); }
  decodeAudioData(...a){ return this.ctxs[0].decodeAudioData(...a); }
  createBuffer(...a){ return this.ctxs[0].createBuffer(...a); }
  addEventListener(...a){ return this.ctxs[0].addEventListener(...a); }
  removeEventListener(...a){ return this.ctxs[0].removeEventListener(...a); }
}
['createBufferSource', 'createOscillator', 'createGain', 'createBiquadFilter', 'createAnalyser', 'createDelay',
 'createDynamicsCompressor', 'createWaveShaper', 'createConvolver', 'createPanner', 'createStereoPanner',
 'createChannelSplitter', 'createChannelMerger', 'createConstantSource', 'createIIRFilter']
  .forEach(name => {
    MultiContext.prototype[name] = function (...a) {
      const kind = name === 'createBufferSource' ? 'source' : name === 'createOscillator' ? 'osc' : name === 'createAnalyser' ? 'analyser' : 'node';
      return wrap(this.ctxs.map(c => c[name](...a)), this.ctxs, kind);
    };
  });
// Элемент <audio> захватывается в ctx0, а в ctx1/ctx2 его поток уходит через
// MediaStreamDestination -> MediaStreamSource: один clock, три выхода, без рассинхрона.
MultiContext.prototype.createMediaElementSource = function (el) {
  const src0 = this.ctxs[0].createMediaElementSource(el);
  const dest0 = this.ctxs[0].createMediaStreamDestination();
  src0.connect(dest0);
  const nodes = [src0];
  for (let i = 1; i < 3; i++) nodes.push(this.ctxs[i].createMediaStreamSource(dest0.stream));
  return wrap(nodes, this.ctxs, 'node');
};
MultiContext.prototype.createMediaStreamSource = function (stream) {
  return wrap(this.ctxs.map(c => c.createMediaStreamSource(stream)), this.ctxs, 'node');
};
MultiContext.prototype.createMediaStreamDestination = function () {
  return wrap(this.ctxs.map(c => c.createMediaStreamDestination()), this.ctxs, 'node');
};
MultiContext.prototype.createPeriodicWave = function (...a) { return this.ctxs[0].createPeriodicWave(...a); };
// Любой неожиданный метод/свойство AudioContext делегируется в ctx0 вместо TypeError.
function ACFactory(opts) {
  const inst = new MultiContext(opts);
  return new Proxy(inst, {
    get(t, p) { if (p in t) return t[p]; const v = t.ctxs[0][p]; return typeof v === 'function' ? v.bind(t.ctxs[0]) : v; },
    set(t, p, v) { t[p] = v; return true; },
  });
}
window.AudioContext = ACFactory;
window.webkitAudioContext = ACFactory;

function applySink(ctx, i){
  if (typeof ctx.setSinkId !== 'function') return;
  const id = sinks[i] || '';
  if (ctx.sinkId === id) return; // не трогаем живую привязку повторно
  ctx.setSinkId(id).catch(() => { try { ctx.setSinkId(''); } catch {} });
}
// Будим контексты и возвращаем mute-состояние, НЕ перепривязывая sinkId.
function reanimate(){
  instances.forEach(inst => {
    inst.ctxs.forEach((c, i) => {
      if (c.state === 'suspended') c.resume();
      inst.enableGains[i].gain.value = enabled[i] ? 1 : 0;
    });
  });
}
// Мягкий ресинхрон: сбрасываем повреждённый буфер драйвера и выравниваем фазу,
// перезапуская воспроизведение с текущей секунды (единый lead = 0.06 в wrap.start).
function resyncPlayback(){
  reanimate();
  if (!Player.current || !Player.playing) return;
  const off = Player.pos();
  if (Player.current.src === 'file' && Player.el) {
    const el = Player.el;
    el.pause();
    try { el.currentTime = off; } catch {}
    el.play().catch(() => {});
  } else {
    Player.seek(off); // пересоздаёт источники всех 3 контекстов с единой меткой старта
  }
}
let resyncTimer = 0;
function scheduleResync(){
  clearTimeout(resyncTimer); // защита от дребезга: один ресинхрон после последнего клика
  resyncTimer = setTimeout(resyncPlayback, 200);
}

const Outputs = {
  outs: OUTS, enabled, sinks, devices,
  setEnabled(i, on){
    enabled[i] = on; localStorage.setItem(LS_ON, JSON.stringify(enabled));
    instances.forEach(inst => {
      if (on && inst.ctxs[i].state === 'suspended') inst.ctxs[i].resume();
      const g = inst.enableGains[i]; g.gain.setTargetAtTime(on ? 1 : 0, g.context.currentTime, 0.012);
    });
    paintButtons();
    if (on) {
      const label = devices.find(d => d.deviceId === sinks[i])?.label;
      if (label) {
        const clean = label
          .replace(/^(по умолчанию|default)\s*[-–—:]\s*/i, '')
          .replace(/\(\s*[0-9a-f]{4}\s*:\s*[0-9a-f]{4}\s*\)\s*$/i, '')
          .trim();
        fetch('/api/set-default-audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: clean }) })
          .then(r => { if (r && r.ok) scheduleResync(); })
          .catch(() => {});
      }
    }
  },
  setSink(i, id){
    sinks[i] = id || null; localStorage.setItem(LS_SINK, JSON.stringify(sinks));
    instances.forEach(inst => applySink(inst.ctxs[i], i));
  },
  async refreshDevices(){
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); } catch {}
    const list = await navigator.mediaDevices.enumerateDevices();
    devices = list.filter(d => d.kind === 'audiooutput');
    return devices;
  },
};
window.MeLabOuts = Outputs;

// ---------- UI: 3 кнопки в плеере ----------
const css = `
.pb-outs{display:flex;gap:6px;align-items:center;margin-right:12px}
.out-btn{padding:6px 11px;border-radius:99px;border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--muted);font-size:11px;font-weight:800;letter-spacing:.3px;cursor:pointer;transition:.15s;white-space:nowrap}
.out-btn:hover{color:var(--text);border-color:var(--violet)}
.out-btn.on{color:#fff;border-color:transparent;background:linear-gradient(135deg,var(--violet),var(--magenta));box-shadow:0 0 14px rgba(139,92,246,.5)}
.outs-panel .field{margin-bottom:10px}
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

function mountButtons(){
  const host = document.querySelector('#playerbar .pb-right') || document.querySelector('#playerbar');
  if (!host || host.querySelector('.pb-outs')) return;
  const box = document.createElement('div'); box.className = 'pb-outs';
  OUTS.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'out-btn'; b.dataset.out = i; b.textContent = o.label; b.title = 'Выход ' + (i + 1);
    b.onclick = () => Outputs.setEnabled(i, !enabled[i]);
    box.appendChild(b);
  });
  host.prepend(box);
  paintButtons();
}
function paintButtons(){
  document.querySelectorAll('.out-btn').forEach(b => b.classList.toggle('on', enabled[+b.dataset.out]));
}

// ---------- UI: панель в Настройках ----------
function mountSettings(){
  if (!location.hash.startsWith('#/settings')) return;
  const grid = document.querySelector('.settings-grid');
  if (!grid || grid.querySelector('.outs-panel')) return;
  const panel = document.createElement('div'); panel.className = 'panel outs-panel';
  panel.innerHTML = `<h3>Аудиовыходы (3 ЦАП)</h3>
    <div class="p-sub">Привяжи каждый выход к устройству Windows. Громкость ЦАП регулируется в Windows. Кнопки в плеере включают/выключают выходы одновременно, без рассинхрона.</div>
    <button class="btn sm" id="outs-refresh">Обновить список аудиоустройств</button>
    <div style="height:12px"></div>
    ${OUTS.map((o, i) => `<div class="field"><label>${o.label} — выход ${i + 1}</label><select data-sink="${i}"></select></div>`).join('')}`;
  grid.prepend(panel);
  panel.querySelector('#outs-refresh').onclick = async () => { await Outputs.refreshDevices(); fillSelects(); };
  panel.querySelectorAll('select[data-sink]').forEach(sel => { sel.onchange = () => Outputs.setSink(+sel.dataset.sink, sel.value); });
  fillSelects();
  if (!devices.length) Outputs.refreshDevices().then(fillSelects);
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
Bus.on('change', mountSettings);
window.addEventListener('hashchange', mountSettings);
let moQueued = false;
const mo = new MutationObserver(() => {
  if (moQueued) return;
  moQueued = true;
  requestAnimationFrame(() => { moQueued = false; mountButtons(); mountSettings(); });
});
mo.observe(document.body, { childList: true, subtree: true });
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', () => { reanimate(); scheduleResync(); });
}