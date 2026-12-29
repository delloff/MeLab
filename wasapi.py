# MeLab — Bit-Perfect: серверный WASAPI Exclusive плеер (обход микшера Windows).
import threading, time, os, re, subprocess
import numpy as np
import sounddevice as sd
import soundfile as sf

FFMPEG = ''
_lock = threading.RLock()
_st = {'playing': False, 'position': 0.0, 'duration': 0.0, 'sample_rate': 0,
       'bit_depth': 0, 'ended': False, 'error': '', 'path': '', 'device': ''}
_worker = None
_stop = threading.Event()
_seek_to = [None]
_paused_pos = 0.0

def _norm(s):
    s = (s or '').lower()
    s = re.sub(r'^(по умолчанию|default)\s*[-–—:]\s*', '', s)
    s = re.sub(r'\(\s*[0-9a-f]{4}\s*:\s*[0-9a-f]{4}\s*\)\s*$', '', s)
    return re.sub(r'\s+', ' ', s).strip()

def find_device(name):
    want = _norm(name)
    apis = sd.query_hostapis()
    wasapi = [i for i, h in enumerate(apis) if 'wasapi' in h['name'].lower()]
    cand = [(i, _norm(d['name'])) for i, d in enumerate(sd.query_devices())
            if d['max_output_channels'] > 0 and (not wasapi or d['hostapi'] in wasapi)]
    if want:
        for i, n in cand:
            if n == want: return i
        for i, n in cand:
            if want in n or n in want: return i
        raise RuntimeError('Устройство не найдено: ' + name)
    if wasapi:
        di = apis[wasapi[0]]['default_output_device']
        if di >= 0: return di
    if cand: return cand[0][0]
    raise RuntimeError('Нет WASAPI-выходов')

def devices():
    apis = sd.query_hostapis()
    return [{'id': i, 'name': d['name'], 'api': apis[d['hostapi']]['name'],
             'rate': int(d['default_samplerate']), 'ch': d['max_output_channels']}
            for i, d in enumerate(sd.query_devices()) if d['max_output_channels'] > 0]

def _meta(path):
    e = path.lower().rsplit('.', 1)[-1]
    try:
        if e in ('m4a', 'mp4', 'aac'):
            from mutagen.mp4 import MP4
            i = MP4(path).info; return int(i.sample_rate), 16, int(i.channels), float(i.length)
        if e == 'mp3':
            from mutagen.mp3 import MP3
            i = MP3(path).info; return int(i.sample_rate), 16, int(i.channels), float(i.length)
        import mutagen
        i = mutagen.File(path).info
        return int(i.sample_rate), int(getattr(i, 'bits_per_sample', 16) or 16), int(getattr(i, 'channels', 2)), float(i.length)
    except Exception:
        return 44100, 16, 2, 0.0

class SFReader:
    def __init__(self, path, dtype):
        self.f = sf.SoundFile(path)
        self.rate = self.f.samplerate; self.ch = self.f.channels
        self.bits = {'PCM_16': 16, 'PCM_24': 24, 'PCM_32': 32, 'FLOAT': 32}.get(self.f.subtype, 16)
        self.dtype = dtype
        self.frames = len(self.f)
    def seek(self, fr): self.f.seek(max(0, min(fr, self.frames)))
    def read(self, n): return self.f.read(n, dtype=self.dtype, always_2d=True)
    def close(self): self.f.close()

class FFReader:
    CODECS = {'int16': ('s16le', 'pcm_s16le', '<i2'),
              'int32': ('s32le', 'pcm_s32le', '<i4'),
              'float32': ('f32le', 'pcm_f32le', '<f4')}
    def __init__(self, path, dtype, rate, offset=0):
        if not FFMPEG: raise RuntimeError('Нужен ffmpeg для этого формата')
        r, bits, ch, dur = _meta(path)
        self.rate = rate or r; self.ch = ch; self.dtype = dtype
        self.frames = int(dur * self.rate)
        self.np = self.CODECS[dtype][2]
        self.path = path; self.proc = None; self._spawn(offset)
    def _spawn(self, off):
        self.close()
        fmt, codec, _ = self.CODECS[self.dtype]
        cmd = [FFMPEG, '-v', 'error']
        if off > 0: cmd += ['-ss', '%.3f' % off]
        cmd += ['-i', self.path, '-f', fmt, '-acodec', codec,
                '-ar', str(self.rate), '-ac', str(self.ch), '-']
        self.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.left = self.frames - int(off * self.rate)
    def seek(self, fr): self._spawn(fr / self.rate)
    def read(self, n):
        if self.left <= 0: return np.zeros((0, self.ch), dtype=self.np)
        sz = self.ch * np.dtype(self.np).itemsize
        buf = self.proc.stdout.read(min(n, self.left) * sz)
        if not buf: self.left = 0; return np.zeros((0, self.ch), dtype=self.np)
        self.left -= len(buf) // sz
        return np.frombuffer(buf, dtype=self.np).reshape(-1, self.ch)
    def close(self):
        if self.proc:
            try: self.proc.stdout.close()
            except Exception: pass
            try: self.proc.kill()
            except Exception: pass
            self.proc = None

def _run(stream, reader, offset, stop):
    try:
        with stream:
            reader.seek(int(offset * reader.rate))
            written = int(offset * reader.rate)
            while not stop.is_set():
                if _seek_to[0] is not None:
                    fr = int(_seek_to[0] * reader.rate); _seek_to[0] = None
                    reader.seek(fr); written = fr
                data = reader.read(2048)
                if len(data) == 0:
                    with _lock: _st['ended'] = True; _st['playing'] = False
                    break
                stream.write(data)
                written += len(data)
                with _lock: _st['position'] = written / reader.rate
    except Exception as e:
        with _lock: _st['error'] = str(e); _st['playing'] = False
    finally:
        try: reader.close()
        except Exception: pass
        with _lock: _st['playing'] = False

def _join():
    global _worker
    _stop.set()
    if _worker:
        _worker.join(timeout=3)
        _worker = None
    _st['playing'] = False

def play(path, offset=0.0, device_name=''):
    global _worker, _stop
    with _lock:
        _join()
        _stop = threading.Event(); stop = _stop
        _seek_to[0] = None
        dev = find_device(device_name)
        dinfo = sd.query_devices(dev)
        native, bits, ch, dur = _meta(path)
        devrate = int(dinfo['default_samplerate'])
        ladder = list(dict.fromkeys(['int16' if bits == 16 else 'int32', 'int32', 'float32']))
        sf_ok = True
        try:
            p = sf.SoundFile(path); p.close()
        except Exception:
            sf_ok = False
        cands = ([('sf', dt, native) for dt in ladder] if sf_ok else []) + \
                [('ff', dt, native) for dt in ladder] + [('ff', 'int32', devrate)]
        last = None; reader = None; stream = None; used_rate = native
        for kind, dt, rate in cands:
            if not rate: continue
            try:
                reader = SFReader(path, dt) if kind == 'sf' else FFReader(path, dt, rate)
            except Exception as e:
                last = e; continue
            try:
                stream = sd.OutputStream(samplerate=rate, channels=reader.ch, dtype=dt,
                                         device=dev, blocksize=0,
                                         extra_settings=sd.WasapiSettings(exclusive=True))
                used_rate = rate
                break
            except Exception as e:
                last = e
                try: reader.close()
                except Exception: pass
                reader = None
        if stream is None:
            raise RuntimeError('WASAPI Exclusive не открылся на «%s»: %s' % (dinfo['name'], last))
        _st.update({'playing': True, 'position': float(offset), 'duration': reader.frames / used_rate,
                    'sample_rate': used_rate, 'bit_depth': bits, 'ended': False, 'error': '',
                    'path': path, 'device': dinfo['name']})
        _worker = threading.Thread(target=_run, args=(stream, reader, float(offset), stop), daemon=True)
        _worker.start()
        return {'ok': True, 'sample_rate': used_rate, 'bit_depth': bits,
                'duration': reader.frames / used_rate}

def pause():
    global _paused_pos
    with _lock:
        if not _st['playing']: return {'ok': True}
        _paused_pos = _st['position']
        _join()
        _st['position'] = _paused_pos
        return {'ok': True, 'position': _paused_pos}

def resume():
    with _lock:
        if _st['playing']: return {'ok': True}
        if not _st['path']: return {'error': 'Нечего продолжать'}
        return play(_st['path'], _paused_pos, _st['device'])

def seek(sec):
    global _paused_pos
    with _lock:
        if _st['playing']:
            _seek_to[0] = float(sec)
        else:
            _paused_pos = float(sec)
        _st['position'] = float(sec)
        return {'ok': True, 'position': float(sec)}

def stop():
    with _lock:
        _join()
        _st.update({'playing': False, 'ended': False, 'error': '', 'position': 0.0})
        return {'ok': True}

def status():
    with _lock:
        return dict(_st)