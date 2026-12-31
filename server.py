# MeLab — локальный сервер: инициализация, лог, roots/library, HTTP-маршруты.
import http.server, socketserver, json, os, re, threading, webbrowser, sys, mimetypes, subprocess
import tagwrite, time, ctypes, wasapi
import tags, scanner, win_sys
from tags import audio_info, flac_tags, extract_cover
from scanner import ext, IMG, find_pic, scan_music, scan_movies, scan_photos, scan_games
from win_sys import set_default_audio, get_all_processes, game_tree_alive, shell_open, find_player
from ctypes import wintypes
from urllib.parse import urlparse, parse_qs, unquote, quote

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
    for r in load_roots():
        rp = norm(r['path'])
        if p == rp or p.startswith(rp + os.sep): return True
    return False

# --- ffmpeg + конвертация ALAC в FLAC для проигрывания в браузере ---
FFMPEG=''
for cand in (os.path.join(os.getcwd(),'ffmpeg.exe'), os.path.join(os.getcwd(),'tools','ffmpeg.exe')):
    if os.path.isfile(cand): FFMPEG=cand
if not FFMPEG:
    import shutil
    FFMPEG=shutil.which('ffmpeg') or ''
wasapi.FFMPEG = FFMPEG
scanner.FFMPEG = FFMPEG

_fix_lock=threading.Lock()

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
            win_sys._game_root_pids.clear()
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
                    win_sys._game_root_pids={pid:names.get(pid,'') for pid in tree}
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
        if u.path=='/api/open-folder':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            p=(body.get('path') or '').strip().strip('"')
            if not p or not allowed(p) or not (os.path.isfile(p) or os.path.isdir(p)):
                return self._json({'error':'Путь не найден или не разрешён'},403)
            try:
                if os.path.isfile(p): subprocess.Popen(['explorer', '/select,', os.path.normpath(p)])
                else: os.startfile(os.path.normpath(p))
                return self._json({'ok':True})
            except Exception as e:
                return self._json({'error':str(e)},500)
        if u.path=='/api/writetags':
            ln=int(self.headers.get('Content-Length',0)); body=json.loads(self.rfile.read(ln) or b'{}')
            p=body.get('path',''); fmt=body.get('fmt',''); tags=body.get('tags') or {}
            if not p or not os.path.isfile(p) or not allowed(p):
                return self._json({'error':'Путь не найден или не разрешён: '+str(p)},403)
            if fmt not in ('mp3','flac','m4a','mp4','aac'):
                return self._json({'error':'Формат не поддерживается: '+str(fmt)},400)
            try:
                if not os.access(p, os.W_OK): os.chmod(p, os.stat(p).st_mode | 0o200)
            except Exception: pass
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