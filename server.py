# MeLab — локальный сервер: сканирует папки по пути, читает теги, стримит файлы.
import http.server, socketserver, json, os, re, threading, webbrowser, sys, mimetypes, subprocess
import tagwrite, time, ctypes, wasapi
from ctypes import wintypes
from urllib.parse import urlparse, parse_qs, unquote, quote

# Windows API для отслеживания процессов
kernel32 = ctypes.windll.kernel32
TH32CS_SNAPPROCESS = 0x2

class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", ctypes.c_wchar * 260)
    ]

def get_all_processes():
    """Возвращает list of (pid, ppid, name)"""
    kernel32.CreateToolhelp32Snapshot.restype=wintypes.HANDLE
    kernel32.CreateToolhelp32Snapshot.argtypes=[wintypes.DWORD,wintypes.DWORD]
    kernel32.Process32FirstW.argtypes=[wintypes.HANDLE,ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.Process32NextW.argtypes=[wintypes.HANDLE,ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.CloseHandle.argtypes=[wintypes.HANDLE]
    snapshot=kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0)
    if not snapshot or snapshot==wintypes.HANDLE(-1).value:
        return []
    pe=PROCESSENTRY32W()
    pe.dwSize=ctypes.sizeof(PROCESSENTRY32W)
    result=[]
    if kernel32.Process32FirstW(snapshot,ctypes.byref(pe)):
        while True:
            result.append((pe.th32ProcessID,pe.th32ParentProcessID,pe.szExeFile))
            if not kernel32.Process32NextW(snapshot,ctypes.byref(pe)):
                break
    kernel32.CloseHandle(snapshot)
    return result

os.chdir(os.path.dirname(os.path.abspath(__file__)))
ROOTS_FILE = 'roots.json'
LIB_FILE = 'library.json'
RESTART_FILE = 'restart.flag'
INSTANCE = os.urandom(6).hex()

# --- лог с ротацией: melab.log (1 МБ) -> melab.log.1, всего максимум 2 МБ ---
import logging, logging.handlers
_log = logging.getLogger('melab')
_log.setLevel(logging.INFO)
_lh = logging.handlers.RotatingFileHandler('melab.log', maxBytes=1000000, backupCount=1, encoding='utf-8')
_lh.setFormatter(logging.Formatter('[%(asctime)s] %(message)s', '%d.%m %H:%M:%S'))
_log.addHandler(_lh)
class _Tee:
    def __init__(self, orig): self.orig = orig; self.buf = ''; self.busy = False
    def write(self, s):
        try: self.orig.write(s)
        except Exception: pass
        if self.busy: return
        self.busy = True
        try:
            self.buf += s
            while '\n' in self.buf:
                line, self.buf = self.buf.split('\n', 1)
                line = line.rstrip()
                if line: _log.info(line)
        finally: self.busy = False
    def flush(self):
        try: self.orig.flush()
        except Exception: pass
sys.stdout = _Tee(sys.stdout); sys.stderr = _Tee(sys.stderr)
COVERS = os.path.join(os.getcwd(),'covers')
def load_lib():
    try:
        with open(LIB_FILE,'r',encoding='utf-8') as f: return json.load(f)
    except Exception: return None
def save_lib(obj):
    tmp = LIB_FILE + '.tmp'
    with open(tmp,'w',encoding='utf-8') as f: json.dump(obj,f,ensure_ascii=False)
    try:
        if os.path.isfile(LIB_FILE): os.replace(LIB_FILE, LIB_FILE + '.prev')
    except Exception: pass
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

def shell_open(p, cwd=None):
    import ctypes
    r=ctypes.windll.shell32.ShellExecuteW(None,'open',p,None,cwd,1)
    if r<=32: raise OSError('ShellExecute code %s'%r)

# --- переключение устройства воспроизведения по умолчанию в Windows (IPolicyConfig) ---
import ctypes as _ct
class _GUID(_ct.Structure):
    _fields_=[('Data1',_ct.c_ulong),('Data2',_ct.c_ushort),('Data3',_ct.c_ushort),('Data4',_ct.c_ubyte*8)]
def _guid(s):
    b=bytes.fromhex(s.replace('-','')); g=_GUID()
    g.Data1=int.from_bytes(b[0:4],'big'); g.Data2=int.from_bytes(b[4:6],'big'); g.Data3=int.from_bytes(b[6:8],'big')
    g.Data4=(_ct.c_ubyte*8)(*b[8:16]); return g
class _PROPVARIANT(_ct.Structure):
    _fields_=[('vt',_ct.c_ushort),('r1',_ct.c_ushort),('r2',_ct.c_ushort),('r3',_ct.c_ushort),('p',_ct.c_void_p)]
class _PROPERTYKEY(_ct.Structure):
    _fields_=[('fmtid',_GUID),('pid',_ct.c_ulong)]
def _call(ptr, idx, restype, argtypes, *a):
    vt=_ct.cast(ptr,_ct.POINTER(_ct.c_void_p))[0]
    fp=_ct.cast(vt,_ct.POINTER(_ct.c_void_p))[idx]
    return _ct.WINFUNCTYPE(restype,_ct.c_void_p,*argtypes)(fp)(ptr,*a)
def _norm_audio_name(s):
    s=(s or '').lower()
    s=re.sub(r'^(по умолчанию|default)\s*[-–—:]\s*','',s)
    s=re.sub(r'\(\s*[0-9a-f]{4}\s*:\s*[0-9a-f]{4}\s*\)\s*$','',s)
    return re.sub(r'\s+',' ',s).strip()
def set_default_audio(name):
    if os.name!='nt': return False,'only windows'
    want=_norm_audio_name(name)
    if not want: return False,'empty name'
    ole=_ct.windll.ole32
    ole.CoInitializeEx(None,0x0)
    try:
        clsid=_guid('BCDE0395-E52F-467C-8E3D-C4579291692E'); iid=_guid('A95664D2-9614-4F35-A746-DE8DB63617E6')
        enum=_ct.c_void_p()
        if ole.CoCreateInstance(_ct.byref(clsid),None,0x17,_ct.byref(iid),_ct.byref(enum))!=0 or not enum:
            return False,'CoCreateInstance enumerator failed'
        col=_ct.c_void_p()
        if _call(enum,3,_ct.c_long,[_ct.c_int,_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],0,0x1,_ct.byref(col))!=0 or not col:
            return False,'EnumAudioEndpoints failed'
        cnt=_ct.c_ulong(); _call(col,3,_ct.c_long,[_ct.POINTER(_ct.c_ulong)],_ct.byref(cnt))
        key=_PROPERTYKEY(); key.fmtid=_guid('A45C254E-DF1C-4EFD-8020-67D146A850E0'); key.pid=14
        best=None; best_name=''
        for i in range(cnt.value):
            dev=_ct.c_void_p()
            if _call(col,4,_ct.c_long,[_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],i,_ct.byref(dev))!=0 or not dev: continue
            idp=_ct.c_void_p(); devid=''
            if _call(dev,5,_ct.c_long,[_ct.POINTER(_ct.c_void_p)],_ct.byref(idp))==0 and idp:
                devid=_ct.wstring_at(idp); ole.CoTaskMemFree(idp)
            st=_ct.c_void_p(); dname=''
            if _call(dev,4,_ct.c_long,[_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],0,_ct.byref(st))==0 and st:
                pv=_PROPVARIANT()
                if _call(st,5,_ct.c_long,[_ct.POINTER(_PROPERTYKEY),_ct.POINTER(_PROPVARIANT)],_ct.byref(key),_ct.byref(pv))==0 and pv.vt==31 and pv.p:
                    dname=_ct.wstring_at(pv.p)
                ole.PropVariantClear(_ct.byref(pv)); _call(st,2,_ct.c_ulong,[])
            _call(dev,2,_ct.c_ulong,[])
            d=_norm_audio_name(dname)
            if not d or not devid: continue
            if d==want: best=devid; best_name=dname; break
            if best is None and (want in d or d in want): best=devid; best_name=dname
        _call(col,2,_ct.c_ulong,[]); _call(enum,2,_ct.c_ulong,[])
        if not best: return False,'device not found: '+name
        pclsid=_guid('870AF99C-171D-4F9E-AF0D-E63DF40C2BC9'); piid=_guid('F8679F50-850A-41CF-9C72-430F290290C8')
        pc=_ct.c_void_p()
        if ole.CoCreateInstance(_ct.byref(pclsid),None,0x17,_ct.byref(piid),_ct.byref(pc))!=0 or not pc:
            return False,'IPolicyConfig unavailable'
        okall=True
        for role in (0,1,2):  # eConsole, eMultimedia, eCommunications
            if _call(pc,13,_ct.c_long,[_ct.c_wchar_p,_ct.c_int],best,role)!=0: okall=False
        _call(pc,2,_ct.c_ulong,[])
        return okall, ('default -> '+best_name) if okall else 'SetDefaultEndpoint failed'
    except Exception as e:
        return False, str(e)
    finally:
        try: ole.CoUninitialize()
        except Exception: pass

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
TYPE_DIRS={'albums':'album','album':'album','singles':'single','single':'single','ep':'ep','eps':'ep','compilations':'comp','compilation':'comp','сборники':'comp'}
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
            base=re.sub(r'[\\/]\s*(?:cd|disc|disk|диск)\s*\d+$','',dirpath,flags=re.I)
            base=re.sub(r'[\\/]\s*\d+$','',base)
            rel=os.path.relpath(dirpath,root).split(os.sep)
            kind='album'
            if len(rel)>=2 and rel[1].lower() in TYPE_DIRS:
                kind=TYPE_DIRS[rel[1].lower()]
                if len(rel)>=3: base=os.path.join(root,rel[0],rel[1],rel[2])
            elif len(rel)>=3:
                base=os.path.join(root,rel[0],rel[1])
            fi=folder_info(os.path.basename(base)) if os.path.normpath(base)!=os.path.normpath(root) else {'artist':'','year':0,'album':''}
            key=base
            b=buckets.setdefault(key,{'fi':fi,'dir':dirpath,'abase':base,'kind':kind,'entries':[],'years':[]})
            y=t.get('year') or 0
            if y: b['years'].append(y)
            b['entries'].append((p,t))
    def parent_pic(base):
        d=os.path.dirname(base)
        if os.path.basename(d).lower() in TYPE_DIRS: d=os.path.dirname(d)
        return find_pic(d) or find_pic(base)
    albums=[]
    for b in buckets.values():
        year=b['fi'].get('year') or 0
        if not year and b['years']: year=b['years'][0]
        adir=os.path.dirname(b['abase'])
        if os.path.basename(adir).lower() in TYPE_DIRS: adir=os.path.dirname(adir)
        aa=os.path.basename(adir) or ''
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
        pic=find_pic(b['dir']) or find_pic(b['abase'])
        cover=pic if pic else (b['entries'][0][0] if b['entries'] else None)
        tracks=[]
        def sec_key(e):
            rel=os.path.relpath(os.path.dirname(e[0]),b['abase'])
            part='' if rel=='.' else rel.split(os.sep)[0]
            m=re.match(r'^(?:cd|disc|disk|диск)\s*(\d+)$',part,re.I) or re.match(r'^(\d+)$',part)
            if m: o=int(m.group(1))
            elif re.search(r'bonus|бонус',part,re.I): o=900
            elif re.match(r'^(album|main|основн)',part,re.I): o=0
            else: o=1
            return (o,e[1].get('no',0))
        for p,t in sorted(b['entries'],key=sec_key):
            tracks.append({'title':t.get('title') or re.sub(r'^\d+[\s._-]+','',os.path.splitext(os.path.basename(p))[0]),
                'no':t.get('no',0),'dur':t.get('dur',0),'fmt':ext(p),'path':p,
                'genre':t.get('genre',''),'year':t.get('year') or year,
                'bitrate':t.get('bitrate',0),'srate':t.get('srate',0)})
        albums.append({'artist':aa,'title':title,'year':year,'kind':b.get('kind','album'),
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
    SKIP_DIR=re.compile(r'^(_?commonredist|_?redist|redistributables?|directx|vcredist|dotnetfx?|easyanticheat|battleye|support)$',re.I)
    SKIP_FILE=re.compile(r'^(unins|uninstall|setup|install|vcredist|vc_redist|dxsetup|dxwebsetup|dotnet|oalinst|physx|ue\dprereq|unitycrashhandler|crashpad|crashreport|notification_helper|beservice)',re.I)
    out=[]
    for entry in os.scandir(root):
        if not entry.is_dir(): continue
        best=None; bs=-1
        for dirpath,dirs,files in os.walk(entry.path):
            rel=os.path.relpath(dirpath,entry.path)
            depth=0 if rel=='.' else rel.count(os.sep)+1
            if depth>=5: dirs[:]=[]; continue
            dirs[:]=[d for d in dirs if not SKIP_DIR.match(d) and not d.startswith('.')]
            for name in files:
                e=ext(name)
                if e not in LAUNCH or SKIP_FILE.match(name): continue
                p=os.path.join(dirpath,name)
                try: size=os.path.getsize(p)
                except OSError: continue
                sc=size+LAUNCH[e]*1e9-depth*2e9+(1e12 if entry.name.lower()[:5] in name.lower() else 0)
                if sc>bs: bs=sc; best=p
        if best:
            out.append({'title':entry.name,'exe':best,'cover':find_pic(entry.path)})
    return {'games':out}

# --- ffmpeg + конвертация ALAC в FLAC для проигрывания в браузере ---
FFMPEG=''
for cand in (os.path.join(os.getcwd(),'ffmpeg.exe'), os.path.join(os.getcwd(),'tools','ffmpeg.exe')):
    if os.path.isfile(cand): FFMPEG=cand
if not FFMPEG:
    import shutil
    FFMPEG=shutil.which('ffmpeg') or ''
wasapi.FFMPEG = FFMPEG

_fix_lock=threading.Lock()
_game_root_pids={}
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

def game_tree_alive():
    global _game_root_pids
    if not _game_root_pids: return False
    procs=get_all_processes()
    live={pid:name.lower() for pid,ppid,name in procs}
    roots={pid for pid,nm in _game_root_pids.items() if live.get(pid)==nm}
    if not roots:
        _game_root_pids={}
        return False
    children={}
    for pid,ppid,name in procs:
        children.setdefault(ppid,[]).append(pid)
    stack=list(roots); seen=set(roots)
    while stack:
        pid=stack.pop()
        for ch in children.get(pid,[]):
            if ch in seen: continue
            seen.add(ch); _game_root_pids[ch]=live[ch]; stack.append(ch)
    _game_root_pids={pid:nm for pid,nm in _game_root_pids.items() if live.get(pid)==nm}
    return True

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
        global _game_root_pids
        u=urlparse(self.path); q=parse_qs(u.query)
        if u.path.startswith('/api/direct/'):
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            op=u.path.rsplit('/',1)[-1]
            try:
                if op=='play':
                    p=(body.get('path') or '').strip().strip('"')
                    if not p or not os.path.isfile(p) or not allowed(p): return self._json({'error':'Файл не найден или не разрешён'},403)
                    return self._json(wasapi.play(p, float(body.get('offset') or 0), body.get('device_name') or ''))
                if op=='pause': return self._json(wasapi.pause())
                if op=='resume': return self._json(wasapi.resume())
                if op=='seek': return self._json(wasapi.seek(float(body.get('position') or 0)))
                if op=='stop': return self._json(wasapi.stop())
                if op=='device': return self._json(wasapi.set_device(body.get('name') or ''))
            except Exception as e:
                return self._json({'error':str(e)},500)
            return self._json({'error':'bad direct op'},400)
        if u.path=='/api/restart':
            if game_tree_alive(): return self._json({'error':'game running'},409)
            try:
                with open(RESTART_FILE,'w') as f: f.write(str(port))
            except Exception as e:
                return self._json({'error':str(e)},500)
            wasapi.stop()
            self._json({'ok':True})
            threading.Timer(0.4,lambda:os._exit(42)).start()
            return
        if u.path=='/api/session-stop':
            _game_root_pids.clear()
            return self._json({'ok':True})
        if u.path=='/api/stop':
            if game_tree_alive(): return self._json({'error':'game running'},409)
            wasapi.stop()
            self._json({'ok':True})
            threading.Timer(0.4,lambda:os._exit(0)).start()
            return
        if u.path=='/api/set-default-audio':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            name=(body.get('name') or '').strip()
            if not name: return self._json({'error':'empty name'},400)
            ok,msg=set_default_audio(name)
            return self._json({'ok':ok,'message':msg}, 200 if ok else 500)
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
            p=(body.get('path') or '').strip().strip('"').strip()
            if body.get('game'):
                try:
                    if not p or not os.path.isfile(p):
                        return self._json({'error':'Файл не найден: '+p},404)
                    e=ext(p)
                    before={x[0] for x in get_all_processes()}
                    try:
                        shell_open(p,os.path.dirname(p) if e in ('exe','bat','cmd') else None)
                    except Exception:
                        subprocess.Popen([p],cwd=os.path.dirname(p),creationflags=0x00000008|0x00000200,stdin=subprocess.DEVNULL)
                    time.sleep(1.0)
                    procs=get_all_processes()
                    new=[x for x in procs if x[0] not in before]
                    want=os.path.basename(p).lower()
                    roots={x[0] for x in new if x[2].lower()==want} or {x[0] for x in new}
                    children={}
                    for pid,ppid,name in procs:
                        children.setdefault(ppid,[]).append(pid)
                    names={pid:name.lower() for pid,ppid,name in procs}
                    stack=list(roots); tree=set()
                    while stack:
                        pid=stack.pop()
                        if pid in tree: continue
                        tree.add(pid)
                        stack.extend(children.get(pid,[]))
                    _game_root_pids={pid:names.get(pid,'') for pid in tree}
                    return self._json({'ok':True,'player':'game','pids':sorted(tree)[:10]})
                except Exception as ex:
                    return self._json({'error':str(ex)},500)
            if not p or not os.path.isfile(p) or not allowed(p):
                return self._json({'error':'Файл не найден или не разрешён: '+str(p)},403)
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
        if u.path=='/api/direct/status': return self._json(wasapi.status())
        if u.path=='/api/direct/devices': return self._json(wasapi.devices())
        if u.path=='/api/direct/diag': return self._json(wasapi.diag())
        if u.path=='/api/ping':
            return self._json({'ok':True,'instance':INSTANCE,'port':port})
        if u.path=='/api/log':
            lines=[]
            for fn in ('melab.log.1','melab.log'):
                try:
                    with open(fn,'rb') as f:
                        f.seek(0,2); sz=f.tell(); f.seek(max(0,sz-65536))
                        lines += f.read().decode('utf-8','replace').splitlines()
                except Exception: pass
            return self._json({'lines':lines[-200:]})
        if u.path=='/api/version':
            info={'version':'1.0','build':0,'hash':'','dirty':False,'mode':'portable · local','instance':INSTANCE,'port':port}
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
            return self._json({'running':game_tree_alive()})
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
restart_port=0
if os.path.isfile(RESTART_FILE):
    try: restart_port=int(open(RESTART_FILE).read().strip() or 0)
    except Exception: restart_port=0
    try: os.remove(RESTART_FILE)
    except Exception: pass
NO_BROWSER='--no-browser' in sys.argv
_k32=ctypes.WinDLL('kernel32',use_last_error=True)
_k32.CreateMutexW.restype=wintypes.HANDLE
_k32.CreateMutexW.argtypes=[wintypes.LPVOID,wintypes.BOOL,wintypes.LPCWSTR]
_mutex=None; _already=False
for _ in range(20 if restart_port else 1):
    _mutex=_k32.CreateMutexW(None,False,'MeLab_server_delloff')
    _already=ctypes.get_last_error()==183
    if not _already: break
    time.sleep(0.25)
if _already:
    u='http://localhost:8765'
    import urllib.request
    for p in range(8765,8785):
        try:
            with urllib.request.urlopen('http://127.0.0.1:%d/api/ping'%p,timeout=0.3) as r:
                j=json.loads(r.read().decode('utf-8'))
            if j.get('ok'): u='http://localhost:%d'%j.get('port',p); break
        except Exception: pass
    print('MeLab уже запущен: '+u)
    if not NO_BROWSER: webbrowser.open(u)
    sys.exit(0)
port=8765; httpd=None
if restart_port:
    for _ in range(20):
        try: httpd=Server(('127.0.0.1',restart_port),Handler); port=restart_port; break
        except OSError: time.sleep(0.25)
if httpd is None:
    for p in range(8765,8785):
        try: httpd=Server(('127.0.0.1',p),Handler); port=p; break
        except OSError: continue
    else:
        print('No free port'); sys.exit(1)
url=f'http://localhost:{port}'
print('==============================\n  MeLab is running\n  '+url+'\n  Ctrl+C to stop\n==============================')
if not restart_port and not NO_BROWSER:
    threading.Timer(0.8,lambda:webbrowser.open(url)).start()
try: httpd.serve_forever()
except KeyboardInterrupt: print('\nMeLab stopped.')