// MeLab — генератор обложек: альбомы, постеры, игры, фото, аватары.
import { DB } from './store.js';
export function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
export function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const HUES=[268,288,310,195,225,330,255,45];
const cache=new Map();
export const Covers={
  custom:new Map(), // itemId -> objectURL (пользовательские и извлечённые обложки)
  remote:new Map(), // itemId -> URL обложки с сервера
  setRemote(id,url){ if(url) this.remote.set(id,url) },
  setCustom(id,blob){const old=this.custom.get(id);if(old)URL.revokeObjectURL(old);this.custom.set(id,URL.createObjectURL(blob));idbPut('covers',id,blob).catch(()=>{})},
  async loadCustom(){try{const all=await idbAll('covers');for(const[k,v]of all)this.custom.set(k,URL.createObjectURL(v))}catch(e){}},
  src(kind,item){const c=this.custom.get(item.id)||this.remote.get(item.id)||item.cover||item.poster;if(c)return c;
    if(kind==='artist'){try{const al=DB&&DB.albums.find(a=>a.artist===item.id);if(al){const ac=this.custom.get(al.id)||this.remote.get(al.id)||al.cover||al.poster;if(ac)return ac}}catch{}}
    const key=kind+item.id+(item.seed||0);if(!cache.has(key))cache.set(key,this.make(kind,item));return cache.get(key)},
  make(kind,item){
    if(kind==='album')return this.album(item.seed,item.title);
    if(kind==='poster')return this.poster(item.seed,item.title,item.year);
    if(kind==='game')return this.game(item.seed,item.title);
    if(kind==='photo')return this.photo(item.seed,item.variant);
    if(kind==='artist')return this.artist(item.seed,item.name);
    return this.album(item.seed||1,'');
  },
  cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]},
  grain(x,w,h,r,a){x.save();x.globalAlpha=a;for(let i=0;i<w*h/380;i++){x.fillStyle=r()>.5?'#fff':'#000';x.fillRect(r()*w,r()*h,1.2,1.2)}x.restore()},
  mesh(x,w,h,r,hues){
    x.fillStyle='#0a0817';x.fillRect(0,0,w,h);
    for(let i=0;i<4;i++){const g=x.createRadialGradient(r()*w,r()*h,0,r()*w,r()*h,w*(.4+r()*.5));
      const hu=hues[Math.floor(r()*hues.length)];
      g.addColorStop(0,`hsla(${hu},85%,${45+r()*20}%,.85)`);g.addColorStop(1,'transparent');
      x.fillStyle=g;x.fillRect(0,0,w,h)}
  },
  album(seed,title){
    const[c,x]=this.cv(480,480),r=rng(seed*7919+11);
    const hs=[HUES[seed%HUES.length],HUES[(seed+3)%HUES.length],HUES[(seed+5)%HUES.length]];
    this.mesh(x,480,480,r,hs);
    const mode=seed%4;
    x.globalCompositeOperation='lighter';
    if(mode===0){for(let i=0;i<5;i++){x.beginPath();x.arc(240+(r()-.5)*160,240+(r()-.5)*160,40+r()*130,0,7);x.strokeStyle=`hsla(${hs[i%3]},90%,70%,.5)`;x.lineWidth=2+r()*5;x.stroke()}}
    else if(mode===1){for(let i=0;i<9;i++){x.fillStyle=`hsla(${hs[i%3]},85%,65%,.28)`;const s=30+r()*110;x.fillRect(r()*480,r()*480,s,s*(.3+r()))}}
    else if(mode===2){x.strokeStyle=`hsla(${hs[0]},90%,72%,.6)`;for(let i=0;i<14;i++){x.beginPath();x.moveTo(0,i*38+r()*20);x.bezierCurveTo(160,i*38+(r()-.5)*120,320,i*38+(r()-.5)*120,480,i*38+r()*20);x.lineWidth=1.5+r()*2.5;x.stroke()}}
    else{for(let i=0;i<26;i++){x.beginPath();x.arc(r()*480,r()*480,2+r()*9,0,7);x.fillStyle=`hsla(${hs[i%3]},95%,75%,.7)`;x.fill()}}
    x.globalCompositeOperation='source-over';
    const g=x.createLinearGradient(0,300,0,480);g.addColorStop(0,'transparent');g.addColorStop(1,'rgba(5,4,12,.88)');x.fillStyle=g;x.fillRect(0,0,480,480);
    this.grain(x,480,480,r,.06);
    if(title){x.fillStyle='rgba(255,255,255,.94)';x.font='800 30px Manrope,sans-serif';x.fillText(title.slice(0,22),26,436);
      x.fillStyle='rgba(255,255,255,.5)';x.font='700 15px Manrope,sans-serif';x.fillText('MELAB · STEREO',26,462)}
    return c.toDataURL('image/png');
  },
  poster(seed,title,year){
    const[c,x]=this.cv(400,600),r=rng(seed*331+7);
    const hs=[HUES[seed%HUES.length],HUES[(seed+2)%HUES.length]];
    this.mesh(x,400,600,r,hs);
    x.globalCompositeOperation='lighter';
    const hy=180+r()*180;
    const g=x.createRadialGradient(200,hy,10,200,hy,220);g.addColorStop(0,`hsla(${hs[0]},95%,80%,.9)`);g.addColorStop(1,'transparent');x.fillStyle=g;x.fillRect(0,0,400,600);
    x.fillStyle='rgba(4,3,10,.85)';
    x.beginPath();x.moveTo(0,600);for(let i=0;i<=8;i++)x.lineTo(i*50,hy+80+(r()-.5)*140);x.lineTo(400,600);x.fill();
    x.globalCompositeOperation='source-over';
    x.fillStyle='rgba(3,2,8,.55)';x.fillRect(0,0,400,54);x.fillRect(0,546,400,54);
    this.grain(x,400,600,r,.08);
    x.fillStyle='#fff';x.font='900 34px Unbounded,Manrope,sans-serif';
    const words=title.split(' ');let line='',yy=470;
    for(const w of words){if((line+' '+w).length>12){x.fillText(line,26,yy);yy+=40;line=w}else line=line?line+' '+w:w}
    x.fillText(line,26,yy);
    x.fillStyle=`hsla(${hs[1]},90%,75%,1)`;x.font='700 17px JetBrains Mono,monospace';x.fillText(String(year||''),26,530);
    return c.toDataURL('image/png');
  },
  game(seed,title){
    const[c,x]=this.cv(420,560),r=rng(seed*911+3);
    const hs=[HUES[seed%HUES.length],HUES[(seed+4)%HUES.length],HUES[(seed+6)%HUES.length]];
    this.mesh(x,420,560,r,hs);
    x.globalCompositeOperation='lighter';
    for(let i=0;i<7;i++){x.save();x.translate(210+(r()-.5)*220,240+(r()-.5)*260);x.rotate(r()*Math.PI);
      x.strokeStyle=`hsla(${hs[i%3]},90%,70%,.55)`;x.lineWidth=3+r()*6;const s=36+r()*90;
      x.strokeRect(-s/2,-s/2,s,s);x.restore()}
    x.beginPath();x.arc(210,230,70+r()*40,0,7);x.strokeStyle=`hsla(${hs[0]},95%,78%,.8)`;x.lineWidth=5;x.stroke();
    x.globalCompositeOperation='source-over';
    const g=x.createLinearGradient(0,380,0,560);g.addColorStop(0,'transparent');g.addColorStop(1,'rgba(4,3,10,.92)');x.fillStyle=g;x.fillRect(0,0,420,560);
    this.grain(x,420,560,r,.07);
    x.fillStyle='#fff';x.font='900 30px Unbounded,Manrope,sans-serif';x.fillText(title.slice(0,16),24,506);
    x.fillStyle=`hsla(${hs[1]},90%,75%,1)`;x.font='700 13px JetBrains Mono,monospace';x.fillText('PRESS START',24,534);
    return c.toDataURL('image/png');
  },
  photo(seed,variant){
    const[c,x]=this.cv(800,500),r=rng(seed*1777+5);
    const pal={sunset:[[288,330,35],[18,45,300]],mountains:[[225,255,195],[260,210,280]],sea:[[195,225,268],[180,210,240]],city:[[268,310,225],[280,320,200]]}[variant]||[[268,310,195],[280,220,330]];
    const sky=x.createLinearGradient(0,0,0,500);
    sky.addColorStop(0,`hsl(${pal[0][0]},70%,${12+r()*10}%)`);sky.addColorStop(.55,`hsl(${pal[0][1]},80%,${30+r()*15}%)`);sky.addColorStop(1,`hsl(${pal[0][2]},85%,${45+r()*15}%)`);
    x.fillStyle=sky;x.fillRect(0,0,800,500);
    const sx=200+r()*400,sy=140+r()*140,sr=34+r()*40;
    const sg=x.createRadialGradient(sx,sy,4,sx,sy,sr*4);sg.addColorStop(0,`hsla(${pal[1][1]},100%,88%,1)`);sg.addColorStop(.25,`hsla(${pal[1][1]},95%,70%,.8)`);sg.addColorStop(1,'transparent');
    x.fillStyle=sg;x.fillRect(0,0,800,500);
    x.beginPath();x.arc(sx,sy,sr,0,7);x.fillStyle=`hsla(${pal[1][1]},100%,92%,1)`;x.fill();
    if(variant==='city'){for(let i=0;i<16;i++){const bw=30+r()*60,bh=120+r()*220,bx=i*52+r()*14;
      x.fillStyle=`hsla(${pal[1][0]},45%,${6+r()*8}%,1)`;x.fillRect(bx,500-bh,bw,bh);
      x.fillStyle=`hsla(${pal[1][1]},95%,75%,.85)`;
      for(let wy=500-bh+12;wy<488;wy+=18)for(let wx=bx+6;wx<bx+bw-8;wx+=14)if(r()>.55)x.fillRect(wx,wy,5,7)}}
    else{for(let L=0;L<3;L++){x.beginPath();x.moveTo(0,500);const base=300+L*70;
      for(let i=0;i<=10;i++)x.lineTo(i*80,base+(r()-.5)*(130-L*30));
      x.lineTo(800,500);x.fillStyle=`hsla(${pal[1][L%3]},${55-L*12}%,${16-L*4}%,1)`;x.fill()}}
    if(variant==='sea'){x.fillStyle=`hsla(${pal[0][2]},80%,55%,.35)`;x.fillRect(0,330,800,170);
      x.strokeStyle=`hsla(${pal[1][1]},95%,85%,.5)`;for(let i=0;i<26;i++){const y=340+r()*150;x.beginPath();x.moveTo(sx-60-r()*120,y);x.lineTo(sx+60+r()*120,y);x.lineWidth=1+r()*1.6;x.stroke()}}
    this.grain(x,800,500,r,.05);
    return c.toDataURL('image/jpeg',.9);
  },
  artist(seed,name){
    const[c,x]=this.cv(360,360),r=rng(seed*557+13);
    const hs=[HUES[seed%HUES.length],HUES[(seed+3)%HUES.length]];
    this.mesh(x,360,360,r,hs);
    x.globalCompositeOperation='lighter';
    for(let i=0;i<3;i++){x.beginPath();x.arc(180,180,60+i*42+r()*18,0,7);x.strokeStyle=`hsla(${hs[i%2]},90%,72%,.5)`;x.lineWidth=3;x.stroke()}
    x.globalCompositeOperation='source-over';this.grain(x,360,360,r,.06);
    x.fillStyle='rgba(255,255,255,.95)';x.font='900 92px Unbounded,Manrope,sans-serif';x.textAlign='center';
    x.fillText(name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase(),180,212);
    return c.toDataURL('image/png');
  },
};
// IndexedDB для обложек (чтобы не забивать localStorage). Не блокирует запуск.
let _db;
function idb(){ return new Promise(res => { if (_db) return res(_db);
  let done = false; const finish = v => { if (!done) { done = true; res(v) } };
  const to = setTimeout(() => finish(null), 2500);
  let q; try { q = indexedDB.open('melab-covers', 1) } catch { clearTimeout(to); return finish(null) }
  q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('covers')) q.result.createObjectStore('covers') };
  q.onsuccess = () => { clearTimeout(to); _db = q.result;
    _db.onversionchange = () => { try { _db.close() } catch {} _db = null };
    finish(_db) };
  q.onblocked = () => { clearTimeout(to); finish(null) };
  q.onerror = () => { clearTimeout(to); finish(null) };
}) }
export async function idbPut(store, key, val){ const d = await idb(); if (!d) return;
  return new Promise(res => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).put(val, key); t.oncomplete = res; t.onerror = res; t.onabort = res }) }
export async function idbAll(store){ const d = await idb(); if (!d) return [];
  return new Promise(res => { const out = []; const t = d.transaction(store, 'readonly');
    const q = t.objectStore(store).openCursor();
    q.onsuccess = () => { const c = q.result; if (c) { out.push([c.key, c.value]); c.continue() } else res(out) };
    q.onerror = () => res(out) }) }
export async function idbDel(store, key){ const d = await idb(); if (!d) return;
  return new Promise(res => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = res; t.onerror = res; t.onabort = res }) }