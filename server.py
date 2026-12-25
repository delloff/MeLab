# MeLab — локальный сервер: сканирует папки по пути, читает теги, стримит файлы.
import http.server, socketserver, json, os, re, threading, webbrowser, sys, mimetypes, subprocess
import tagwrite
from urllib.parse import urlparse, parse_qs, unquote, quote

os.chdir(os.path.dirname(os.path.abspath(__file__)))
ROOTS_FILE = 'roots.json'
LIB_FILE = 'library.json'
COVERS = os.path.join(os.getcwd(),'covers')
def load_lib():
    try:
        with open(LIB_FILE,'r',encoding='utf-8') as f: return json.load(f)
    except Exception: return None
def save_lib(obj):
    tmp = LIB_FILE + '.tmp'
    with open(tmp,'w',encoding='utf-8') as f: json.dump(obj,f,ensure_ascii=False)
    os.replace(tmp,LIB_FILE)

def load_roots():
    try:
        with open(ROOTS_FILE, 'r', encoding='utf-8') as f: return json.load(f)
    except Exception: return []
def save_roots(r):
    with open(ROOTS_FILE, 'w', encoding='utf-8') as f: json.dump(r, f, ensure_ascii=False, indent=2)
def norm(p): return os.path.normcase(os.path.abspath(p))
def allowed(p):
    p = norm(p)
    tc = norm(os.path.join(os.getcwd(), 'transcode'))
    if p == tc or p.startswith(tc + os.sep): return True
    for r in load_roots():
        rp = norm(r['path'])
        if p == rp or p.startswith(rp + os.sep): return True
    return False

MPC_PATHS=[
    r'C:\Program Files (x86)\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe',
    r'C:\Program Files\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe',
    r'C:\Program Files (x86)\K-Lite Codec Pack\MPC-HC\mpc-hc.exe',
    r'C:\Program Files\MPC-HC\mpc-hc64.exe',
    r'C:\Program Files (x86)\MPC-HC\mpc-hc.exe',
]
def find_player():
    for p in MPC_PATHS:
        if os.path.isfile(p): return p
    return ''

def sync(b): return (b[0]<<21)|(b[1]<<14)|(b[2]<<7)|b[3]
def dec(b, enc):
    try:
        if enc==0: return b.decode('latin1')
        if enc==1: return b.decode('utf-16')
        if enc==2: return b.decode('utf-16be')
        return b.decode('utf-8')
    except Exception: return ''

def mp3_tags(path):
    out={}
    try:
        with open(path,'rb') as f:
            head=f.read(10)
            if head[:3]!=b'ID3': return out
            ver=head[3]; size=sync(head[6:10]); buf=f.read(size)
        o=0
        while o+10<len(buf):
            fid=buf[o:o+4]
            if not re.match(rb'[A-Z0-9]{4}',fid): break
            fs=sync(buf[o+4:o+8]) if ver==4 else int.from_bytes(buf[o+4:o+8],'big')
            if fs<=0 or o+10+fs>len(buf): break
            body=buf[o+10:o+10+fs]; fid=fid.decode('latin1')
            if fid in ('TIT2','TPE1','TPE2','TALB','TCON','TRCK','TDRC','TYER'):
                txt=dec(body[1:],body[0]).replace('\0','').strip()
                if fid=='TIT2': out['title']=txt
                if fid=='TPE1': out['artist']=txt
                if fid=='TPE2': out['albumartist']=txt
                if fid=='TALB': out['album']=txt
                if fid=='TCON': out['genre']=txt
                if fid=='TRCK': out['no']=int(re.sub(r'\D.*','',txt) or 0)
                if fid in ('TDRC','TYER'): out['year']=int(re.sub(r'\D.*','',txt) or 0)
            o+=10+fs
    except Exception: pass
    return out

def flac_tags(path):
    out={}
    try:
        with open(path,'rb') as f:
            if f.read(4)!=b'fLaC': return out
            while True:
                hdr=f.read(4)
                if len(hdr)<4: break
                t=hdr[0]&0x7f; last=hdr[0]&0x80; ln=int.from_bytes(hdr[1:4],'big')
                body=f.read(ln)
                if t==0 and len(body)>=18:
                    sr=(body[10]<<12)|(body[11]<<4)|(body[12]>>4)
                    total=((body[13]&0x0f)<<32)+(body[14]<<24)+(body[15]<<16)+(body[16]<<8)+body[17]
                    if sr: out['dur']=round(total/sr)
                if t==4:
                    p=4; vl=int.from_bytes(body[0:4],'little'); p=4+vl
                    n=int.from_bytes(body[p:p+4],'little'); p+=4
                    for _ in range(n):
                        l=int.from_bytes(body[p:p+4],'little'); p+=4
                        s=body[p:p+l].decode('utf-8','ignore'); p+=l
                        if '=' not in s: continue
                        k,v=s.split('=',1); k=k.upper()
                        if k=='TITLE': out['title']=v
                        if k=='ARTIST': out['artist']=v
                        if k in ('ALBUMARTIST','ALBUM ARTIST'): out['albumartist']=v
                        if k=='ALBUM': out['album']=v
                        if k=='GENRE': out['genre']=v
                        if k=='TRACKNUMBER': out['no']=int(re.sub(r'\D.*','',v) or 0)
                        if k in ('DATE','YEAR'): out['year']=int(re.sub(r'\D.*','',v) or 0)
                if last: break
    except Exception: pass
    return out

def m4a_tags(path):
    out={}
    try:
        from mutagen.mp4 import MP4
        a=MP4(path)
        out['dur']=int(a.info.length)
        tg=a.tags or {}
        def g(k):
            v=tg.get(k)
            return str(v[0]) if v else ''
        if g('\xa9nam'): out['title']=g('\xa9nam')
        if g('\xa9ART'): out['artist']=g('\xa9ART')
        if g('aART'): out['albumartist']=g('aART')
        if g('\xa9alb'): out['album']=g('\xa9alb')
        if g('\xa9gen'): out['genre']=g('\xa9gen')
        if tg.get('trkn'): out['no']=int(tg['trkn'][0][0])
        y=g('\xa9day')
        if y: out['year']=int(re.sub(r'\D.*','',y) or 0)
    except Exception: pass
    return out

def audio_info(path):
    out={}
    try:
        e=path.lower().rsplit('.',1)[-1]
        if e=='mp3':
            from mutagen.mp3 import MP3
            i=MP3(path).info
            out['bitrate']=int((i.bitrate or 0)/1000); out['srate']=int(i.sample_rate or 0)
        elif e=='flac':
            from mutagen.flac import FLAC
            i=FLAC(path).info
            br=getattr(i,'bitrate',0)
            br=br/1000 if br else os.path.getsize(path)*8/(i.length or 1)/1000
            out['bitrate']=int(br); out['srate']=int(i.sample_rate or 0)
        elif e in ('m4a','mp4','aac'):
            from mutagen.mp4 import MP4
            i=MP4(path).info
            out['bitrate']=int((i.bitrate or 0)/1000); out['srate']=int(i.sample_rate or 0)
    except Exception: pass
    return out

def tags(path):
    e=path.lower().rsplit('.',1)[-1]
    if e=='mp3': out=mp3_tags(path)
    elif e=='flac': out=flac_tags(path)
    elif e in ('m4a','mp4','aac'): out=m4a_tags(path)
    else: return {}
    out.update(audio_info(path))
    return out

def extract_cover(path):
    e=path.lower().rsplit('.',1)[-1]
    try:
        with open(path,'rb') as f:
            if e=='mp3':
                head=f.read(10)
                if head[:3]!=b'ID3': return None,None
                ver=head[3]; size=sync(head[6:10]); buf=f.read(size)
                o=0
                while o+10<len(buf):
                    fid=buf[o:o+4]
                    if not re.match(rb'[A-Z0-9]{4}',fid): break
                    fs=sync(buf[o+4:o+8]) if ver==4 else int.from_bytes(buf[o+4:o+8],'big')
                    body=buf[o+10:o+10+fs]
                    if fid==b'APIC':
                        p=1
                        while p<len(body) and body[p]!=0: p+=1
                        mime=body[1:p].decode('latin1') or 'image/jpeg'; p+=2
                        enc=body[0]
                        if enc in (1,2):
                            while p+1<len(body) and not(body[p]==0 and body[p+1]==0): p+=2
                            p+=2
                        else:
                            while p<len(body) and body[p]!=0: p+=1
                            p+=1
                        return mime, body[p:]
                    o+=10+fs
            if e=='flac':
                if f.read(4)!=b'fLaC': return None,None
                while True:
                    hdr=f.read(4)
                    if len(hdr)<4: break
                    t=hdr[0]&0x7f; last=hdr[0]&0x80; ln=int.from_bytes(hdr[1:4],'big')
                    body=f.read(ln)
                    if t==6:
                        p=4; ml=int.from_bytes(body[p:p+4],'big'); p+=4
                        mime=body[p:p+ml].decode('latin1','ignore'); p+=ml
                        dl=int.from_bytes(body[p:p+4],'big'); p+=4+dl; p+=16
                        il=int.from_bytes(body[p:p+4],'big'); p+=4
                        return mime or 'image/jpeg', body[p:p+il]
                    if last: break
    except Exception: pass
    return None,None

AUDIO={'mp3','flac','m4a','ogg','wav','opus'}
VIDEO={'mp4','webm','m4v','mkv','avi','mov'}
IMG={'jpg','jpeg','png','webp','gif','avif'}
PICN=['cover.jpg','folder.jpg','front.jpg','album.jpg','poster.jpg','cover.png','folder.png','front.png','album.png','poster.png']
def ext(n): return n.rsplit('.',1)[-1].lower()
def strip_year(s):
    return re.sub(r'\s*[\[(]\s*(?:19|20)\d{2}\s*[\])]\s*','',s).strip(' -–—_.')
def folder_info(folder):
    m=re.match(r'^(.+?)\s*-\s*(\d{4})\s*-\s*(.+?)(?:\s*\([^)]*\))?\s*$',folder)
    if m: return {'artist':m.group(1).strip(),'year':int(m.group(2)),'album':m.group(3).strip()}
    m=re.search(r'[\[(]\s*((?:19|20)\d{2})\s*[\])]',folder)
    if m: return {'artist':'','year':int(m.group(1)),'album':strip_year(folder)}
    return {'artist':'','year':0,'album':strip_year(folder)}
def find_pic(dirpath):
    try: names=os.listdir(dirpath)
    except Exception: return None
    low={n.lower():n for n in names}
    for n in PICN:
        if n in low: return os.path.join(dirpath,low[n])
    kw=[n for n in names if ext(n) in IMG and re.search(r'cover|front|folder|album|art|thumb',n,re.I)]
    if kw: return os.path.join(dirpath,kw[0])
    imgs=[n for n in names if ext(n) in IMG]
    if imgs:
        best=max(imgs,key=lambda n:os.path.getsize(os.path.join(dirpath,n)))
        return os.path.join(dirpath,best)
    return None

def scan_music(root):
    buckets={}
    for dirpath,dirs,files in os.walk(root):
        dirs[:]=[d for d in dirs if not d.startswith('.')]
        for fn in files:
            if ext(fn) not in AUDIO: continue
            p=os.path.join(dirpath,fn)
            # ALAC m4a -> FLAC прямо в папке, потом удаляем исходник
            if ext(fn) in ('m4a','mp4','aac') and FFMPEG and is_alac(p):
                flac=os.path.splitext(p)[0]+'.flac'
                try:
                    if not os.path.isfile(flac):
                        print('ALAC -> FLAC:', os.path.basename(p))
                        r=subprocess.run([FFMPEG,'-hide_banner','-loglevel','error','-y','-i',p,'-c:a','flac',flac],
                                         capture_output=True,timeout=120)
                        if r.returncode!=0:
                            print('  ошибка конвертации, пропускаю:', r.stderr.decode('utf-8','ignore')[:200])
                            continue
                    if os.path.isfile(flac) and os.path.getsize(flac)>0:
                        os.remove(p)
                        print('  удалил m4a:', os.path.basename(p))
                        p=flac
                    else:
                        continue
                except Exception as e:
                    print('  сбой конвертации:', e)
                    continue
            elif ext(fn) in ('m4a','mp4','aac') and not FFMPEG:
                print('ALAC пропущен (нет ffmpeg):', fn)
                continue
            t=tags(p)
            rel=os.path.relpath(p,root); parts=rel.split(os.sep)
            fi=folder_info(parts[-2]) if len(parts)>=2 else {'artist':'','year':0,'album':''}
            base=re.sub(r'/\s*\d+$','',dirpath,flags=re.I)
            base=re.sub(r'[/]\d+$','',base)
            key=base
            b=buckets.setdefault(key,{'fi':fi,'dir':dirpath,'abase':base,'entries':[],'years':[]})
            y=t.get('year') or 0
            if y: b['years'].append(y)
            b['entries'].append((p,t))
    parent_pics={}
    def parent_pic(base):
        par=os.path.dirname(base)
        if par not in parent_pics: parent_pics[par]=find_pic(par)
        return parent_pics[par]
    albums=[]
    for b in buckets.values():
        year=b['fi'].get('year') or 0
        if not year and b['years']: year=b['years'][0]
        aa=os.path.basename(os.path.dirname(b['abase'])) or ''
        if not aa:
            counts={}
            for p,t in b['entries']:
                if t.get('albumartist') and not aa: aa=t['albumartist']
                a=t.get('artist') or ''
                if a: counts[a]=counts.get(a,0)+1
            if not aa:
                best=''; bn=-1
                for a,n in counts.items():
                    if n>bn or (n==bn and len(a)<len(best)): best=a; bn=n
                aa=best
                if '&' in aa:
                    sh=[a for a in counts if len(a)<len(aa) and aa.startswith(a)]
                    if sh: aa=sh[0]
        aa=aa or 'Неизвестный артист'
        title=b['fi'].get('album') or 'Без альбома'
        apic=parent_pic(b['abase'])
        pic=find_pic(b['dir'])
        cover=pic if pic else (b['entries'][0][0] if b['entries'] else None)
        tracks=[]
        for p,t in sorted(b['entries'],key=lambda e:e[1].get('no',0)):
            tracks.append({'title':t.get('title') or re.sub(r'^\d+[\s._-]+','',os.path.splitext(os.path.basename(p))[0]),
                'no':t.get('no',0),'dur':t.get('dur',0),'fmt':ext(p),'path':p,
                'genre':t.get('genre',''),'year':t.get('year') or year,
                'bitrate':t.get('bitrate',0),'srate':t.get('srate',0)})
        albums.append({'artist':aa,'title':title,'year':year,
            'genre':b['entries'][0][1].get('genre','') if b['entries'] else '',
            'cover':cover,'artist_cover':apic,'tracks':tracks})
    return {'albums':albums}

def scan_movies(root):
    out=[]
    for dirpath,dirs,files in os.walk(root):
        dirs[:]=[d for d in dirs if not d.startswith('.')]
        for fn in files:
            if ext(fn) not in VIDEO: continue
            p=os.path.join(dirpath,fn); base=os.path.splitext(fn)[0]
            sub=None
            for s in files:
                if ext(s) in ('srt','vtt') and os.path.splitext(s)[0].startswith(base[:12]):
                    sub=os.path.join(dirpath,s); break
            out.append({'title':re.sub(r'[._]',' ',base),'path':p,'poster':find_pic(dirpath),
                'sub':sub,'playable':ext(fn) in ('mp4','webm','m4v')})
    return {'movies':out}

def scan_photos(root):
    al={}
    for dirpath,dirs,files in os.walk(root):
        dirs[:]=[d for d in dirs if not d.startswith('.')]
        for fn in files:
            if ext(fn) not in IMG: continue
            p=os.path.join(dirpath,fn)
            name=os.path.basename(dirpath) if os.path.normcase(dirpath)!=os.path.normcase(root) else os.path.basename(root)
            al.setdefault(name,[]).append({'name':fn,'path':p})
    return {'photoAlbums':[{'name':k,'photos':v} for k,v in al.items()]}

def scan_games(root):
    LAUNCH={'exe':4,'lnk':3,'bat':2,'cmd':2,'url':1}
    out=[]
    for entry in os.scandir(root):
        if not entry.is_dir(): continue
        best=None; bs=-1
        for f in os.scandir(entry.path):
            if not f.is_file(): continue
            e=ext(f.name)
            if e not in LAUNCH: continue
            sc=f.stat().st_size+LAUNCH[e]*1e9+(1e12 if entry.name.lower()[:5] in f.name.lower() else 0)
            if sc>bs: bs=sc; best=f
        if best:
            out.append({'title':entry.name,'exe':best.path,'cover':find_pic(entry.path)})
    return {'games':out}

# --- ffmpeg + конвертация ALAC в FLAC для проигрывания в браузере ---
FFMPEG=''
for cand in (os.path.join(os.getcwd(),'ffmpeg.exe'), os.path.join(os.getcwd(),'tools','ffmpeg.exe')):
    if os.path.isfile(cand): FFMPEG=cand
if not FFMPEG:
    import shutil
    FFMPEG=shutil.which('ffmpeg') or ''

_fix_lock=threading.Lock()
_game_proc=None
_alac_memo={}
def is_alac(path):
    k=(path,os.path.getmtime(path))
    if k in _alac_memo: return _alac_memo[k]
    found=False
    try:
        with open(path,'rb') as f:
            while True:
                b=f.read(1<<20)
                if not b: break
                if b'alac' in b: found=True; break
    except Exception: pass
    _alac_memo[k]=found
    return found

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
        '.flac':'audio/flac','.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/mp4',
        '.opus':'audio/ogg','.wav':'audio/wav','.mp4':'video/mp4','.webm':'video/webm'}
    def log_message(self,*a): pass
    def _json(self,obj,code=200):
        b=json.dumps(obj,ensure_ascii=False).encode('utf-8')
        self.send_response(code); self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        u=urlparse(self.path); q=parse_qs(u.query)
        if u.path=='/api/coverput':
            cid=re.sub(r'[^A-Za-z0-9_-]','',q.get('id',[''])[0])
            if not cid: return self._json({'error':'bad id'},400)
            ln=int(self.headers.get('Content-Length',0)); data=self.rfile.read(ln)
            if not data: return self._json({'error':'empty'},400)
            ct=self.headers.get('Content-Type','image/jpeg')
            extmap={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','image/avif':'.avif'}
            e=extmap.get(ct,'.jpg')
            os.makedirs(COVERS,exist_ok=True)
            for f in os.listdir(COVERS):
                if os.path.splitext(f)[0]==cid: os.remove(os.path.join(COVERS,f))
            with open(os.path.join(COVERS,cid+e),'wb') as f: f.write(data)
            return self._json({'ok':True,'url':'/api/coverfile?id='+cid})
        if u.path=='/api/coverdel':
            cid=re.sub(r'[^A-Za-z0-9_-]','',q.get('id',[''])[0])
            if os.path.isdir(COVERS):
                for f in os.listdir(COVERS):
                    if os.path.splitext(f)[0]==cid: os.remove(os.path.join(COVERS,f))
            return self._json({'ok':True})
        if u.path=='/api/db':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            if not isinstance(body,dict) or body.get('v')!=1: return self._json({'error':'bad db'},400)
            try: save_lib(body); return self._json({'ok':True})
            except Exception as e: return self._json({'error':str(e)},500)
        if u.path=='/api/roots':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            roots=load_roots()
            if body.get('remove'):
                roots=[r for r in roots if norm(r['path'])!=norm(body['remove'])]
            else:
                p=body.get('path','').strip()
                if p and os.path.isdir(p) and not any(norm(r['path'])==norm(p) for r in roots):
                    roots.append({'path':p,'kind':body.get('kind','music')})
            save_roots(roots); return self._json(roots)
        if u.path=='/api/play':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            p=body.get('path','')
            if not p or not os.path.isfile(p) or not allowed(p):
                return self._json({'error':'Файл не найден или не разрешён: '+str(p)},403)
            if body.get('game'):
                global _game_proc
                try:
                    p=(body.get('path') or '').strip().strip('"').strip()
                    if not p or not os.path.isfile(p):
                        return self._json({'error':'Файл не найден: '+p},404)
                    e=ext(p)
                    if e=='lnk':
                        tgt=args=wd=''
                        try:
                            ps=subprocess.run(['powershell','-NoProfile','-Command',
                                "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s');Write-Output $s.TargetPath;Write-Output $s.Arguments;Write-Output $s.WorkingDirectory"%p.replace("'","''")],
                                capture_output=True,text=True,timeout=10)
                            ln=ps.stdout.splitlines()
                            tgt=ln[0].strip() if ln else ''
                            args=ln[1].strip() if len(ln)>1 else ''
                            wd=ln[2].strip() if len(ln)>2 else ''
                        except Exception: pass
                        if tgt and os.path.isfile(tgt):
                            _game_proc=subprocess.Popen((tgt+' '+args).strip(),cwd=wd or os.path.dirname(tgt))
                        else:
                            os.startfile(p); _game_proc=None
                    elif e in ('bat','cmd'):
                        _game_proc=subprocess.Popen(['cmd','/c',p],cwd=os.path.dirname(p))
                    elif e=='url':
                        os.startfile(p); _game_proc=None
                    else:
                        _game_proc=subprocess.Popen([p],cwd=os.path.dirname(p))
                    return self._json({'ok':True,'player':'game'})
                except Exception as e:
                    return self._json({'error':str(e)},500)
            exe=body.get('exe') or find_player()
            try:
                if exe and os.path.isfile(exe):
                    subprocess.Popen([exe, p, '/play'])
                    return self._json({'ok':True,'player':'mpc'})
                os.startfile(p)
                return self._json({'ok':True,'player':'default'})
            except Exception as e:
                return self._json({'error':str(e)},500)
        if u.path=='/api/missing':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            ps=body.get('paths') or []
            out=[p for p in ps if isinstance(p,str) and not os.path.isfile(p)]
            return self._json(out)
        if u.path=='/api/writetags':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            p=body.get('path',''); fmt=body.get('fmt',''); tags=body.get('tags') or {}
            if not p or not os.path.isfile(p) or not allowed(p):
                return self._json({'error':'Путь не найден или не разрешён: '+str(p)},403)
            if fmt not in ('mp3','flac','m4a','mp4','aac'):
                return self._json({'error':'Формат не поддерживается: '+str(fmt)},400)
            try:
                tagwrite.write_tags(p, tags, fmt)
                return self._json({'ok':True,'path':p})
            except Exception as e:
                return self._json({'error':str(e)},500)
        self._json({'error':'bad'},400)
    def do_GET(self):
        u=urlparse(self.path); q=parse_qs(u.query)
        if u.path=='/api/version':
            info={'version':'1.0','build':0,'hash':'','dirty':False,'mode':'portable · local'}
            try:
                n=subprocess.run(['git','rev-list','--count','HEAD'],capture_output=True,text=True,timeout=5).stdout.strip()
                h=subprocess.run(['git','rev-parse','--short','HEAD'],capture_output=True,text=True,timeout=5).stdout.strip()
                d=subprocess.run(['git','status','--porcelain'],capture_output=True,text=True,timeout=5).stdout.strip()
                if n.isdigit(): info['build']=int(n)
                if h: info['hash']=h
                info['dirty']=bool(d)
            except Exception: pass
            return self._json(info)
        if u.path=='/api/session':
            global _game_proc
            running = False
            if _game_proc is not None:
                if _game_proc.poll() is None: running = True
                else: _game_proc = None
            return self._json({'running':running})
        if u.path=='/api/fix':
            p=unquote(q.get('path',[''])[0])
            if not allowed(p) or not os.path.isfile(p): return self._json({'error':'not allowed'},403)
            if not FFMPEG: return self._json({'error':'ffmpeg not found'},500)
            if ext(p)!='flac': return self._json({'error':'in-place fix only for flac'},400)
            with _fix_lock:
                d=os.path.dirname(p); base=os.path.splitext(os.path.basename(p))[0]
                tmp=os.path.join(d,base+'.melab-tmp.flac')
                r=subprocess.run([FFMPEG,'-hide_banner','-loglevel','error','-y','-i',p,'-map','0:a','-map','0:v?','-c:a','flac','-sample_fmt','s16','-ar','44100','-ac','2','-c:v','copy',tmp],capture_output=True,timeout=300)
                if r.returncode!=0 or not os.path.isfile(tmp) or os.path.getsize(tmp)==0:
                    try: os.remove(tmp)
                    except Exception: pass
                    return self._json({'error':r.stderr.decode('utf-8','ignore')[:200] or 'convert failed'},500)
                os.replace(tmp,p)
            info=audio_info(p); tg=flac_tags(p)
            return self._json({'ok':True,'url':'/api/file?path='+quote(p),'rate':44100,'bitrate':info.get('bitrate',0),'srate':info.get('srate',44100),'dur':tg.get('dur',0)})
        if u.path=='/api/db': return self._json(load_lib() or {})
        if u.path=='/api/coverlist':
            out={}
            if os.path.isdir(COVERS):
                for f in os.listdir(COVERS):
                    cid=os.path.splitext(f)[0]
                    out[cid]='/api/coverfile?id='+cid
            return self._json(out)
        if u.path=='/api/coverfile':
            cid=re.sub(r'[^A-Za-z0-9_-]','',q.get('id',[''])[0])
            hit=None
            if os.path.isdir(COVERS):
                for f in os.listdir(COVERS):
                    if os.path.splitext(f)[0]==cid: hit=os.path.join(COVERS,f); break
            if not hit: return self.send_error(404)
            mime=mimetypes.guess_type(hit)[0] or 'image/jpeg'
            data=open(hit,'rb').read()
            self.send_response(200); self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','no-store')
            self.end_headers(); self.wfile.write(data); return
        if u.path=='/api/roots': return self._json(load_roots())
        if u.path=='/api/scan':
            p=unquote(q.get('path',[''])[0]); kind=q.get('kind',['music'])[0]
            if not allowed(p): return self._json({'error':'not allowed'},403)
            if kind=='music': return self._json(scan_music(p))
            if kind=='movies': return self._json(scan_movies(p))
            if kind=='photos': return self._json(scan_photos(p))
            if kind=='games': return self._json(scan_games(p))
            return self._json({'error':'kind'},400)
        if u.path=='/api/cover':
            p=unquote(q.get('path',[''])[0])
            if not allowed(p): return self.send_error(403)
            if ext(p) in IMG:
                mime=mimetypes.guess_type(p)[0] or 'image/jpeg'
                data=open(p,'rb').read()
            else:
                pic=find_pic(os.path.dirname(p))
                if pic:
                    mime=mimetypes.guess_type(pic)[0] or 'image/jpeg'
                    data=open(pic,'rb').read()
                else:
                    mime,data=extract_cover(p)
                if not data: return self.send_error(404)
            self.send_response(200); self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','max-age=86400')
            self.end_headers(); self.wfile.write(data); return
        if u.path=='/api/file':
            p=unquote(q.get('path',[''])[0])
            if not allowed(p) or not os.path.isfile(p): return self.send_error(404)
            size=os.path.getsize(p); mime=mimetypes.guess_type(p)[0] or 'application/octet-stream'
            if ext(p)=='flac': mime='audio/flac'
            if ext(p) in ('m4a','aac','mp4'): mime='audio/mp4'
            if ext(p)=='opus': mime='audio/ogg'
            if ext(p)=='wav': mime='audio/wav'
            rng=self.headers.get('Range')
            start,end=0,size-1
            if rng:
                m=re.match(r'bytes=(\d*)-(\d*)',rng)
                if m:
                    if m.group(1): start=int(m.group(1))
                    if m.group(2): end=int(m.group(2))
                self.send_response(206); self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
            else:
                self.send_response(200)
            self.send_header('Content-Type',mime); self.send_header('Accept-Ranges','bytes')
            self.send_header('Content-Length',str(end-start+1)); self.end_headers()
            with open(p,'rb') as f:
                f.seek(start); left=end-start+1
                while left>0:
                    chunk=f.read(min(65536,left));
                    if not chunk: break
                    self.wfile.write(chunk); left-=len(chunk)
            return
        return super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control','no-store'); super().end_headers()

class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address=True; daemon_threads=True

print('FFmpeg:', FFMPEG or 'НЕ НАЙДЕН — положи ffmpeg.exe в MeLab\\tools\\ffmpeg.exe')
port=8765
for p in range(8765,8785):
    try: httpd=Server(('127.0.0.1',p),Handler); port=p; break
    except OSError: continue
else:
    print('No free port'); sys.exit(1)
url=f'http://localhost:{port}'
print('==============================\n  MeLab is running\n  '+url+'\n  Ctrl+C to stop\n==============================')
threading.Timer(0.8,lambda:webbrowser.open(url)).start()
try: httpd.serve_forever()
except KeyboardInterrupt: print('\nMeLab stopped.')