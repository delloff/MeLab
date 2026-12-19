# MeLab — перезапись тегов в аудиофайлах (MP3 ID3v2.4 / FLAC Vorbis Comment), standard library only
import os
import struct
import tempfile

def _syncsafe(n):
    return bytes([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F])

def _id3_frame(fid, text):
    body = b'\x03' + text.encode('utf-8')
    return fid.encode('ascii') + _syncsafe(len(body)) + b'\x00\x00' + body

def _build_id3(tags):
    frames = b''
    if tags.get('title'): frames += _id3_frame('TIT2', str(tags['title']))
    if tags.get('artist'): frames += _id3_frame('TPE1', str(tags['artist']))
    if tags.get('albumartist'): frames += _id3_frame('TPE2', str(tags['albumartist']))
    if tags.get('album'): frames += _id3_frame('TALB', str(tags['album']))
    if tags.get('genre'): frames += _id3_frame('TCON', str(tags['genre']))
    if tags.get('no'): frames += _id3_frame('TRCK', str(tags['no']))
    if tags.get('year'): frames += _id3_frame('TDRC', str(tags['year']))
    return b'ID3\x04\x00\x00' + _syncsafe(len(frames)) + frames

def _skip_id3(data):
    if data[:3] == b'ID3' and len(data) >= 10:
        size = (data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]
        return data[10 + size:]
    return data

def _build_vorbis(tags):
    pairs = []
    if tags.get('title'): pairs.append('TITLE=' + str(tags['title']))
    if tags.get('artist'): pairs.append('ARTIST=' + str(tags['artist']))
    if tags.get('albumartist'): pairs.append('ALBUMARTIST=' + str(tags['albumartist']))
    if tags.get('album'): pairs.append('ALBUM=' + str(tags['album']))
    if tags.get('genre'): pairs.append('GENRE=' + str(tags['genre']))
    if tags.get('no'): pairs.append('TRACKNUMBER=' + str(tags['no']))
    if tags.get('year'): pairs.append('DATE=' + str(tags['year']))
    vendor = b'MeLab'
    out = struct.pack('<I', len(vendor)) + vendor
    out += struct.pack('<I', len(pairs))
    for p in pairs:
        pb = p.encode('utf-8')
        out += struct.pack('<I', len(pb)) + pb
    return out

def _write_flac(data, tags):
    if data[:4] != b'fLaC':
        raise ValueError('Это не FLAC')
    chunks = [data[:4]]
    p = 4
    found = False
    while p + 4 <= len(data):
        head = data[p]
        last = head & 0x80
        btype = head & 0x7F
        ln = (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]
        end = p + 4 + ln
        if end > len(data):
            break
        if btype == 4:
            vc = _build_vorbis(tags)
            hdr = bytes([(0x80 if last else 0) | 4,
                         (len(vc) >> 16) & 255, (len(vc) >> 8) & 255, len(vc) & 255])
            chunks.append(hdr + vc)
            found = True
        else:
            chunks.append(data[p:end])
        p = end
        if last:
            break
    if not found:
        raise ValueError('В FLAC нет блока Vorbis Comment')
    chunks.append(data[p:])
    return b''.join(chunks)

def write_tags(path, tags, fmt):
    if not os.path.isfile(path):
        raise FileNotFoundError('Файл не найден: ' + path)
    with open(path, 'rb') as f:
        data = f.read()
    fmt = (fmt or os.path.splitext(path)[1][1:]).lower()
    if fmt == 'mp3':
        out = _build_id3(tags) + _skip_id3(data)
    elif fmt == 'flac':
        out = _write_flac(data, tags)
    else:
        raise ValueError('Формат не поддерживается: ' + fmt)
    d = os.path.dirname(path) or '.'
    fd, tmp = tempfile.mkstemp(dir=d, suffix='.melab.tmp')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(out)
        os.replace(tmp, path)
    except Exception:
        try: os.remove(tmp)
        except OSError: pass
        raise
    return True