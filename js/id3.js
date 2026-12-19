// MeLab — сборка и запись ID3v2.4 (MP3) и Vorbis Comment (FLAC)
const UTF8 = new TextEncoder();

function u32be(v){ return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255] }
function u32le(v){ return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255] }
function synchsafe(v){
  return [
    (v >>> 21) & 0x7f, (v >>> 14) & 0x7f, (v >>> 7) & 0x7f, v & 0x7f
  ];
}

// Собрать ID3v2.4 шапку: только текстовые кадры UTF-8 (encoding=3)
function buildID3Header(tags){
  const frames = [];
  const putText = (id, val) => {
    if (!val) return;
    const body = new Uint8Array([3, ...UTF8.encode(String(val))]);
    const header = new Uint8Array([
      ...UTF8.encode(id),
      ...synchsafe(body.length),
      0, 0
    ]);
    frames.push(header, body);
  };
  putText('TIT2', tags.title);
  putText('TPE1', tags.artist);
  putText('TPE2', tags.albumartist);
  putText('TALB', tags.album);
  putText('TCON', tags.genre);
  if (tags.no) putText('TRCK', String(tags.no));
  if (tags.year) putText('TDRC', String(tags.year));
  let total = 0;
  for (const f of frames) total += f.length;
  const head = new Uint8Array([
    0x49, 0x44, 0x33,       // "ID3"
    0x04, 0x00,             // версия 2.4.0
    0x00,                   // флаги
    ...synchsafe(total)     // размер без 10-байтового заголовка
  ]);
  const out = new Uint8Array(head.length + total);
  out.set(head, 0); let p = head.length;
  for (const f of frames) { out.set(f, p); p += f.length }
  return out;
}

// Удалить существующий ID3 из начала файла (вернуть байты после него)
function skipExistingID3(bytes){
  if (bytes.length < 10) return bytes;
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return bytes;
  const size = (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9];
  const skip = 10 + size;
  if (skip >= bytes.length) return new Uint8Array(0);
  return bytes.subarray(skip);
}

// Собрать Vorbis Comment блок для FLAC
function buildVorbisComment(tags){
  const pairs = [];
  const put = (k, v) => { if (v) pairs.push(k.toUpperCase() + '=' + String(v)) };
  put('TITLE', tags.title);
  put('ARTIST', tags.artist);
  put('ALBUMARTIST', tags.albumartist);
  put('ALBUM', tags.album);
  put('GENRE', tags.genre);
  if (tags.no) put('TRACKNUMBER', tags.no);
  if (tags.year) put('DATE', tags.year);
  const vendor = UTF8.encode('MeLab');
  const parts = [];
  parts.push(...u32le(vendor.length));
  parts.push(...vendor);
  parts.push(...u32le(pairs.length));
  for (const p of pairs) {
    const pb = UTF8.encode(p);
    parts.push(...u32le(pb.length));
    parts.push(...pb);
  }
  return new Uint8Array(parts);
}

export const ID3 = {
  async writeMP3(file, handle, tags){
    const bytes = new Uint8Array(await file.arrayBuffer());
    const audio = skipExistingID3(bytes);
    const header = buildID3Header(tags);
    const out = new Uint8Array(header.length + audio.length);
    out.set(header, 0); out.set(audio, header.length);
    if (handle) {
      const w = await handle.createWritable();
      await w.write(out); await w.close();
    }
    return new Blob([out], { type: 'audio/mpeg' });
  },
  async writeFLAC(file, handle, tags){
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length < 4 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'fLaC') {
      throw new Error('Not a FLAC file');
    }
    const vc = buildVorbisComment(tags);
    const chunks = [bytes.subarray(0, 4)]; // "fLaC"
    let p = 4, found = false;
    for (let g = 0; g < 64; g++) {
      if (p + 4 > bytes.length) break;
      const type = bytes[p] & 0x7f; const last = bytes[p] & 0x80;
      const len = (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3];
      const blockEnd = p + 4 + len;
      if (blockEnd > bytes.length) break;
      if (type === 4) {
        // Заменить VORBIS_COMMENT новым; last-bit оставляем от старого
        const newHdr = new Uint8Array([
          (last ? 0x80 : 0) | 0x04,
          (vc.length >>> 16) & 255,
          (vc.length >>> 8) & 255,
          vc.length & 255
        ]);
        chunks.push(newHdr, vc);
        found = true;
      } else {
        chunks.push(bytes.subarray(p, blockEnd));
      }
      p = blockEnd;
      if (last) break;
    }
    // Хвост (аудио-фреймы)
    if (p < bytes.length) chunks.push(bytes.subarray(p));
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let o = 0; for (const c of chunks) { out.set(c, o); o += c.length }
    if (!found) throw new Error('Vorbis comment block not found');
    if (handle) {
      const w = await handle.createWritable();
      await w.write(out); await w.close();
    }
    return new Blob([out], { type: 'audio/flac' });
  },
  async write(file, handle, tags, fmt){
    if (fmt === 'mp3') return this.writeMP3(file, handle, tags);
    if (fmt === 'flac') return this.writeFLAC(file, handle, tags);
    throw new Error('Формат ' + fmt + ' не поддерживается для записи тегов');
  }
};