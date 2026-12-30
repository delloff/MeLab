# MeLab — теги и обложки: родные парсеры mp3/flac/m4a, инфо через mutagen, детект ALAC.
import os, re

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