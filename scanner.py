# MeLab — сканеры разделов: музыка/фильмы/фото/игры, обложки папок, разбор имён папок.
import os, re, subprocess
from tags import tags, is_alac

FFMPEG = ''  # проставляется server.py после инициализации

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
            base=re.sub(r'[/\\]\s*(?:cd|disc|disk|диск)\s*\d+$','',dirpath,flags=re.I)
            base=re.sub(r'[/\\]\s*\d+$','',base)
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