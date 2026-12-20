"""
MeLab — запись тегов в MP3, FLAC и M4A файлы (через mutagen).
"""
from mutagen.mp3 import MP3
from mutagen.id3 import ID3, TIT2, TPE1, TPE2, TALB, TCON, TRCK, TDRC, ID3NoHeaderError
from mutagen.flac import FLAC
from mutagen.mp4 import MP4

def write_tags(path, tags, fmt):
    fmt = fmt.lower()
    if fmt == 'mp3':
        write_mp3(path, tags)
    elif fmt == 'flac':
        write_flac(path, tags)
    elif fmt in ('m4a', 'mp4', 'aac'):
        write_m4a(path, tags)
    else:
        raise ValueError(f'Формат {fmt} не поддерживается для записи тегов')

def write_mp3(path, tags):
    try:
        audio = ID3(path)
    except ID3NoHeaderError:
        audio = ID3()
    if tags.get('title'): audio['TIT2'] = TIT2(encoding=3, text=tags['title'])
    if tags.get('artist'): audio['TPE1'] = TPE1(encoding=3, text=tags['artist'])
    if tags.get('albumartist'): audio['TPE2'] = TPE2(encoding=3, text=tags['albumartist'])
    if tags.get('album'): audio['TALB'] = TALB(encoding=3, text=tags['album'])
    if tags.get('genre'): audio['TCON'] = TCON(encoding=3, text=tags['genre'])
    if tags.get('no'): audio['TRCK'] = TRCK(encoding=3, text=str(tags['no']))
    if tags.get('year'): audio['TDRC'] = TDRC(encoding=3, text=str(tags['year']))
    audio.save(path)

def write_flac(path, tags):
    audio = FLAC(path)
    if tags.get('title'): audio['TITLE'] = tags['title']
    if tags.get('artist'): audio['ARTIST'] = tags['artist']
    if tags.get('albumartist'): audio['ALBUMARTIST'] = tags['albumartist']
    if tags.get('album'): audio['ALBUM'] = tags['album']
    if tags.get('genre'): audio['GENRE'] = tags['genre']
    if tags.get('no'): audio['TRACKNUMBER'] = str(tags['no'])
    if tags.get('year'): audio['DATE'] = str(tags['year'])
    audio.save()

def write_m4a(path, tags):
    audio = MP4(path)
    if tags.get('title'): audio['\xa9nam'] = tags['title']
    if tags.get('artist'): audio['\xa9ART'] = tags['artist']
    if tags.get('albumartist'): audio['aART'] = tags['albumartist']
    if tags.get('album'): audio['\xa9alb'] = tags['album']
    if tags.get('genre'): audio['\xa9gen'] = tags['genre']
    if tags.get('no'): audio['trkn'] = [(int(tags['no']), 0)]
    if tags.get('year'): audio['\xa9day'] = str(tags['year'])
    audio.save()