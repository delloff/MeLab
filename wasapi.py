# MeLab — Bit-Perfect: серверный WASAPI Exclusive плеер (обход микшера Windows).
import threading, time, os, re, subprocess
import numpy as np
import sounddevice as sd
import soundfile as sf

FFMPEG = ''
_lock = threading.RLock()
_st = {'playing': False, 'position': 0.0, 'duration': 0.0, 'sample_rate': 0,
       'bit_depth': 0, 'ended': False, 'error': '', 'path': '', 'device': '', 'channels': 0}
_worker = None
_stream = None
_stop = threading.Event()
_seek_to = [None]
_paused_pos = 0.0
CHUNK = 4096

def _norm(s):
    s = (s or '').lower()
    s = re.sub(r'^(по умолчанию|default)\s*[-–—:]\s*', '', s)
    s = re.sub(r'\(\s*[0-9a-f]{4}\s*:\s*[0-9a-f]{4}\s*\)\s*$', '', s)
    return re.sub(r'\s+', ' ', s).strip()

def _key(s):
    m = re.search(r'\(([^)]+)\)\s*$', s or '')
    return m.group(1).strip() if m else ''

def _refresh():
    try:
        sd._terminate(); sd._initialize()
    except Exception:
        pass

def _wasapi_devices():
    wa = None
    for i, h in enumerate(sd.query_hostapis()):
        if 'wasapi' in h['name'].lower(): wa = i; break
    if wa is None: raise RuntimeError('Host API Windows WASAPI не найден')
    return wa, [(i, d) for i, d in enumerate(sd.query_devices())
                if d['hostapi'] == wa and d['max_output_channels'] > 0]

def _match_devices(name):
    wa, devs = _wasapi_devices()
    want = _norm(name); wkey = _key(want)
    scored = []
    for i, d in devs:
        dn = _norm(d['name']); dk = _key(dn)
        if dn == want: s = 100
        elif wkey and dk == wkey: s = 90
        elif wkey and dk and (wkey in dk or dk in wkey): s = 80
        elif want and (want in dn or dn in want): s = 70
        elif wkey and wkey in dn: s = 60
        else: s = 0
        if s: scored.append((s, i, d))
    scored.sort(key=lambda x: -x[0])
    if scored: return [(i, d) for _, i, d in scored]
    di = sd.query_hostapis()[wa]['default_output_device']
    return [(i, d) for i, d in devs if i == di] or devs

def devices():
    apis = sd.query_hostapis()
    return [{'id': i, 'name': d['name'], 'api': apis[d['hostapi']]['name'],
             'rate': int(d['default_samplerate']), 'ch': d['max_output_channels']}
            for i, d in enumerate(sd.query_devices()) if d['max_output_channels'] > 0]

def _open(dev, rate, ch, dt, lat, preflight):
    ex = sd.WasapiSettings(exclusive=True)
    if preflight:
        sd.check_output_settings(device=dev, samplerate=rate, channels=ch, dtype=dt, extra_settings=ex)
    return sd.OutputStream(samplerate=rate, channels=ch, dtype=dt, device=dev,
                           latency=lat, extra_settings=ex)

def diag():
    out = {'portaudio': str(sd.get_portaudio_version()), 'wasapi_index': None,
           'hostapis': [], 'devices': [], 'probe': []}
    for i, h in enumerate(sd.query_hostapis()):
        out['hostapis'].append({'id': i, 'name': h['name'], 'default_out': h['default_output_device']})
    wa, devs = _wasapi_devices()
    out['wasapi_index'] = wa
    for i, d in devs:
        out['devices'].append({'id': i, 'name': d['name'], 'rate': int(d['default_samplerate']),
                               'ch': d['max_output_channels']})
        rec = {'id': i, 'name': d['name']}
        for mode in ('shared', 'exclusive'):
            ok = None; err = ''
            for dt in ('float32', 'int32', 'int16'):
                for ch in dict.fromkeys([2, d['max_output_channels']]):
                    try:
                        kw = {'samplerate': int(d['default_samplerate']), 'channels': ch,
                              'dtype': dt, 'device': i, 'latency': 'high'}
                        if mode == 'exclusive': kw['extra_settings'] = sd.WasapiSettings(exclusive=True)
                        s = sd.OutputStream(**kw); s.close()
                        ok = dt + '/' + str(ch) + 'ch'; break
                    except Exception as e:
                        err = str(e)
                if ok: break
            rec[mode] = ok or err
        out['probe'].append(rec)
    return out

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

def _fit(data, ch):
    if data.shape[1] == ch: return data
    out = np.zeros((len(data), ch), dtype=data.dtype)
    src = np.repeat(data, 2, axis=1) if data.shape[1] == 1 else data
    k = min(ch, src.shape[1])
    out[:, :k] = src[:, :k]
    return out

def _run(stream, reader, offset, stop, stream_ch):
    rate = stream.samplerate
    try:
        with stream:
            reader.seek(int(offset * rate))
            written = int(offset * rate)
            with _lock: _st['position'] = written / rate
            while not stop.is_set():
                if _seek_to[0] is not None:
                    fr = int(_seek_to[0] * rate); _seek_to[0] = None
                    reader.seek(fr); written = fr
                data = reader.read(CHUNK)
                if len(data) == 0:
                    with _lock: _st['ended'] = True; _st['playing'] = False
                    break
                if stop.is_set(): break
                stream.write(_fit(data, stream_ch))
                written += len(data)
                with _lock: _st['position'] = written / rate
    except Exception as e:
        if not stop.is_set():
            with _lock: _st['error'] = str(e)
    finally:
        try: reader.close()
        except Exception: pass
        with _lock: _st['playing'] = False

def _join():
    # БЕЗ удержания _lock: abort мгновенно гасит аппаратный буфер, поток успевает выйти
    global _worker, _stream
    _stop.set()
    s = _stream
    if s is not None:
        try: s.abort()
        except Exception: pass
    w = _worker
    if w is not None:
        w.join(timeout=2)
    _worker = None; _stream = None
    with _lock: _st['playing'] = False

def play(path, offset=0.0, device_name=''):
    global _worker, _stop, _stream
    _join()
    _refresh()
    with _lock:
        _stop = threading.Event(); stop = _stop
        _seek_to[0] = None
        native, bits, ch, dur = _meta(path)
        dts = list(dict.fromkeys(['int16' if bits == 16 else 'int32', 'int32', 'float32']))
        sf_ok = True
        try:
            p = sf.SoundFile(path); p.close()
        except Exception:
            sf_ok = False
        cands = _match_devices(device_name)
        if not cands: raise RuntimeError('WASAPI-устройство не найдено: ' + device_name)
        last = None; opened = None
        for dev, dinfo in cands:
            devrate = int(dinfo['default_samplerate'])
            maxch = int(dinfo['max_output_channels'])
            chs = list(dict.fromkeys([2, maxch]))
            lats = [0.05, 'high', 'low']
            rates = [(native, True)] + [(r, False) for r in dict.fromkeys([48000, 96000, 192000, 384000, devrate]) if r != native]
            for rate, allow_sf in rates:
                if not rate: continue
                for dt in dts:
                    for sch in chs:
                        for lat in lats:
                            for preflight in (True, False):
                                reader = None
                                try:
                                    if allow_sf and sf_ok:
                                        reader = SFReader(path, dt)
                                    else:
                                        reader = FFReader(path, dt, rate)
                                    stream = _open(dev, rate, sch, dt, lat, preflight)
                                    opened = (dev, dinfo, reader, stream, rate, sch)
                                    break
                                except Exception as e:
                                    last = e
                                    if reader:
                                        try: reader.close()
                                        except Exception: pass
                            if opened: break
                        if opened: break
                    if opened: break
                if opened: break
            if opened: break
        if not opened:
            dev, dinfo = cands[0]
            shared = False
            try:
                s = sd.OutputStream(samplerate=int(dinfo['default_samplerate']),
                                    channels=min(2, dinfo['max_output_channels']),
                                    dtype='float32', device=dev, latency='low')
                s.close(); shared = True
            except Exception:
                pass
            if shared:
                raise RuntimeError('«%s»: Shared работает, Exclusive запрещён/занят. Проверь галки '
                                   'монопольного режима и закрой приложения, держащие ЦАП. Ошибка: %s'
                                   % (dinfo['name'], last))
            raise RuntimeError('WASAPI не открылся на «%s»: %s. Открой /api/direct/diag и пришли JSON'
                               % (dinfo['name'], last))
        dev, dinfo, reader, stream, used_rate, sch = opened
        _stream = stream
        _st.update({'playing': True, 'position': float(offset), 'duration': reader.frames / used_rate,
                    'sample_rate': used_rate, 'bit_depth': bits, 'ended': False, 'error': '',
                    'path': path, 'device': dinfo['name'], 'channels': sch})
        _worker = threading.Thread(target=_run, args=(stream, reader, float(offset), stop, sch), daemon=True)
        _worker.start()
        return {'ok': True, 'sample_rate': used_rate, 'bit_depth': bits, 'channels': sch,
                'duration': reader.frames / used_rate}

def pause():
    global _paused_pos
    with _lock:
        if not _st['playing']: return {'ok': True}
        _paused_pos = _st['position']
    _join()
    with _lock: _st['position'] = _paused_pos
    return {'ok': True, 'position': _paused_pos}

def resume():
    with _lock:
        if _st['playing']: return {'ok': True}
        if not _st['path']: return {'error': 'Нечего продолжать'}
        path, pos, dev = _st['path'], _paused_pos, _st['device']
    return play(path, pos, dev)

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
    _join()
    with _lock:
        _st.update({'playing': False, 'ended': False, 'error': '', 'position': 0.0})
    return {'ok': True}

def set_device(name):
    with _lock:
        if not _st['playing']:
            _st['device'] = name or ''
        return {'ok': True, 'device': _st['device']}

def set_device(name):
    with _lock:
        _st['device'] = name or ''
        playing = _st['playing']; path = _st['path']; pos = _st['position']
    # play() вне _lock: его _join() ждёт рабочий поток, которому нужен _lock
    if playing and path:
        return play(path, pos, name)
    return {'ok': True, 'device': name or ''}

def status():
    with _lock:
        return dict(_st)