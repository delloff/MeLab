// MeLab — стартовые данные. Реальные папки подключаются в Настройках.
const T = (id, album, artist, title, no, dur, seed, genre, year, fmt) =>
  ({ id, album, artist, title, no, dur, seed, genre, year, fmt, src: 'demo',
     bitrate: fmt === 'flac' ? 900 + (seed % 180) : [320, 256, 192][seed % 3],
     srate: seed % 7 === 0 ? 48000 : 44100 });

export function buildSeed() {
  const now = Date.now(), day = 864e5;
  const artists = [
    { id: 'a1', name: 'Neon Harbor',      country: 'UK', genre: 'Indie rock', seed: 101 },
    { id: 'a2', name: 'The Paper Lanterns', country: 'UK', genre: 'Indie pop',  seed: 202 },
    { id: 'a3', name: 'Velvet Static',    country: 'US', genre: 'Indie rock', seed: 303 },
    { id: 'a4', name: 'Coastal Kids',     country: 'US', genre: 'Indie pop',  seed: 404 },
    { id: 'a5', name: 'Midnight Choir',   country: 'UK', genre: 'Dream pop',  seed: 505 },
    { id: 'a6', name: 'Glass Avenue',     country: 'US', genre: 'Synth pop',  seed: 606 },
    { id: 'a7', name: 'The Wildflowers',  country: 'US', genre: 'Indie rock', seed: 707 },
    { id: 'a8', name: 'Slow Meridian',    country: 'UK', genre: 'Ambient',    seed: 808 },
  ];
  const albumDefs = [
    ['al1','a1','Harbour Lights',2021,'Indie rock',11,['Ferry at Dawn','Sodium Glow','Pier 9','Harbour Lights','Cold Water Radio','Signal Flare','The Long Quay','Homecoming Tide']],
    ['al2','a1','Neon Tide',2024,'Indie rock',12,['Neon Tide','Undertow','Glass Beach','Midnight Ferry','Phosphor','Sea Spray','Blackpool Lights','Last Wave Home']],
    ['al3','a2','Paper Moons',2022,'Indie pop',21,['Paper Moons','Lantern Street','Honey & Static','Postcards','Sugar Rush','Balcony Song','Firefly Lane','Moonlight Paper']],
    ['al4','a2','Lantern Glow',2025,'Indie pop',22,['Lantern Glow','Cherry Cola','Night Market','Polaroid Summer','Glow','String Lights','Late Bloomer','Afterglow']],
    ['al5','a3','Static Bloom',2019,'Indie rock',31,['Static Bloom','Velvet Teeth','Garage Flowers','Rust & Roses','AM Radio','Bloom','Cassette Dirt','Wild Static']],
    ['al6','a3','Electric Gardens',2023,'Indie rock',32,['Electric Gardens','Neon Weeds','Greenhouse','Overgrown','Voltage Vine','Garden Gate','Petal Wire','Night Soil']],
    ['al7','a4','Coastline',2020,'Indie pop',41,['Coastline','Van Song','Salt Air','Boardwalk','Teenage Ocean','Sunburn','Pacific Motel','Coastline (Reprise)']],
    ['al8','a4','Summer Static',2022,'Indie pop',42,['Summer Static','Poolside','Lemonade Stand','Heatwave','Drive-In','August Haze','Sunkissed','Static Summer']],
    ['al9','a5','Midnight Mass',2023,'Dream pop',51,['Midnight Mass','Vespers','Candle Row','Choir of One','Stained Glass','Hymn for Nobody','Incense','Benediction']],
    ['al10','a5','Vesper',2021,'Dream pop',52,['Vesper','Evening Star','Low Tide Prayer','Lullaby in Reverse','Dusk Choir','Nightbell','Half-Light','Amen']],
    ['al11','a6','Glass Cities',2018,'Synth pop',61,['Glass Cities','Tower Lights','Elevator Music','Skyline','Mirror District','Night Grid','Glass Heart','Cityfade']],
    ['al12','a6','Avenue',2024,'Synth pop',62,['Avenue','Storefront','Neon Crosswalk','Boulevard','Window Shop','Taxi Lights','Avenue at 3AM','Closing Time']],
    ['al13','a7','Wildflower Hour',2024,'Indie rock',71,['Wildflower Hour','Meadow Static','Pollen','Golden Hour Weeds','Field Recording','Bramble','Sunbleached','Wildflower Hour (Acoustic)']],
    ['al14','a7','Petals & Rust',2020,'Indie rock',72,['Petals & Rust','Iron Garden','Thorn','Oxidize','Pressed Flowers','Rust Belt Bloom','Petal Metal','Compost']],
    ['al15','a8','Meridian',2017,'Ambient',81,['Meridian I','Meridian II','Slow Orbit','Tide Lock','Longitude','Drift','Apogee','Meridian IV']],
    ['al16','a8','Slow Light',2022,'Ambient',82,['Slow Light','Dawn Filter','Amber Room','Half Awake','Light Well','Dusk Filter','Still','Afterlight']],
  ];
  const albums = [], tracks = [];
  let tn = 0;
  for (const [id, artist, title, year, genre, seed, titles] of albumDefs) {
    albums.push({ id, artist, title, year, genre, seed, src: 'demo' });
    titles.forEach((t, i) => {
      tn++;
      const dur = 150 + ((seed * 37 + i * 53) % 130);
      tracks.push(T('t' + tn, id, artist, t, i + 1, dur, seed * 100 + i, genre, year, (seed + i) % 3 ? 'mp3' : 'flac'));
    });
  }
  const tags = [
    { id: 'tg1', name: 'Indie rock', color: '#a855f7', group: 'genre' },
    { id: 'tg2', name: 'Indie pop',  color: '#ff3df2', group: 'genre' },
    { id: 'tg3', name: 'US',        color: '#22d3ee', group: 'country' },
    { id: 'tg4', name: 'UK',        color: '#ffb020', group: 'country' },
  ];
  const itemTags = {
    al1:['tg1','tg4'], al2:['tg1','tg4'], al3:['tg2','tg4'], al4:['tg2','tg4'],
    al5:['tg1','tg3'], al6:['tg1','tg3'], al7:['tg2','tg3'], al8:['tg2','tg3'],
    al9:['tg2','tg4'], al10:['tg2','tg4'], al11:['tg2','tg3'], al12:['tg2','tg3'],
    al13:['tg1','tg3'], al14:['tg1','tg3'], al15:['tg4'], al16:['tg4'],
    m1:['tg3'], m2:['tg4'], m4:['tg3'], m5:['tg3'], m7:['tg3'], m10:['tg4'],
    g1:['tg3'], g2:['tg3'], g4:['tg3'], g6:['tg4'],
  };
  const ratings = {
    al1:9, al2:8, al3:9, al4:7, al5:8, al6:9, al7:7, al8:8, al9:10, al10:8,
    al11:7, al12:9, al13:8, al14:7, al15:9, al16:8,
    m1:9, m2:8, m3:7, m4:9, m5:8, m6:6, m7:8, m8:9, m9:8, m10:7,
    g1:9, g2:8, g3:9, g4:7, g5:8, g6:7, g7:10, g8:8,
  };
  const movies = [
    { id:'m1', title:'Неоновая гавань', year:2023, dur:7080, genre:'Фантастика', seed:911, resume:3240, watched:false },
    { id:'m2', title:'Последний рейс',  year:2021, dur:6240, genre:'Триллер',    seed:922, resume:0,    watched:false },
    { id:'m3', title:'Бумажные луны',   year:2019, dur:5820, genre:'Драма',      seed:933, resume:0,    watched:true },
    { id:'m4', title:'Тихий меридиан',  year:2022, dur:7560, genre:'Фантастика', seed:944, resume:1500, watched:false },
    { id:'m5', title:'Город стекла',    year:2020, dur:6600, genre:'Нуар',       seed:955, resume:0,    watched:false },
    { id:'m6', title:'Полночный хор',   year:2024, dur:5940, genre:'Хоррор',     seed:966, resume:0,    watched:true },
    { id:'m7', title:'Дикая тропа',     year:2018, dur:6900, genre:'Приключения',seed:977, resume:0,    watched:false },
    { id:'m8', title:'Северное сияние', year:2025, dur:6480, genre:'Драма',      seed:988, resume:0,    watched:false },
    { id:'m9', title:'Орбита 9',        year:2022, dur:7200, genre:'Фантастика', seed:999, resume:0,    watched:true },
    { id:'m10',title:'Летний шторм',    year:2021, dur:5700, genre:'Мелодрама',  seed:900, resume:0,    watched:false },
  ].map(m => ({ ...m, src:'demo', audio:['Русский дубляж 5.1','English 5.1','Original 2.0'], subs:['Русские','English','Выкл'], audioIdx:0, subIdx:0 }));
  const photoAlbums = [
    { id:'pa1', name:'Закаты над городом', variant:'sunset', seed:110 },
    { id:'pa2', name:'Север',              variant:'mountains', seed:220 },
    { id:'pa3', name:'Море',               variant:'sea', seed:330 },
    { id:'pa4', name:'Ночной город',       variant:'city', seed:440 },
  ];
  const photos = [];
  let pn = 0;
  for (const pa of photoAlbums) for (let i = 0; i < 10; i++) {
    pn++;
    photos.push({ id:'ph'+pn, album:pa.id, seed:pa.seed*10+i+1, variant:pa.variant, name:`${pa.name} — ${String(i+1).padStart(2,'0')}`, src:'demo' });
  }
  const games = [
    { id:'g1', title:'Starward',        year:2023, genre:'RPG',        seed:510, hours:47.2, last:now-2*day,  exe:'D:\\Games\\Starward\\Starward.exe' },
    { id:'g2', title:'Neon Drift',      year:2022, genre:'Гонки',      seed:520, hours:12.5, last:now-5*day,  exe:'D:\\Games\\NeonDrift\\NeonDrift.exe' },
    { id:'g3', title:'Hollow Signal',   year:2024, genre:'Хоррор',     seed:530, hours:8.1,  last:now-1*day,  exe:'D:\\Games\\HollowSignal\\HollowSignal.exe' },
    { id:'g4', title:'Pixel Foundry',   year:2021, genre:'Песочница',  seed:540, hours:63.8, last:now-9*day,  exe:'D:\\Games\\PixelFoundry\\foundry.exe' },
    { id:'g5', title:'Dusk Runner',     year:2020, genre:'Платформер', seed:550, hours:21.4, last:now-14*day, exe:'D:\\Games\\DuskRunner\\DuskRunner.exe' },
    { id:'g6', title:'Iron Harvest',    year:2019, genre:'Стратегия',  seed:560, hours:35.0, last:now-21*day, exe:'D:\\Games\\IronHarvest\\IronHarvest.exe' },
    { id:'g7', title:'Moonlighter Vale',year:2024, genre:'Ферма',      seed:570, hours:18.6, last:now-3*day,  exe:'D:\\Games\\MoonlighterVale\\MoonlighterVale.exe' },
    { id:'g8', title:'Void Circuit',    year:2025, genre:'Roguelike',  seed:580, hours:6.3,  last:now-1*day,  exe:'D:\\Games\\VoidCircuit\\VoidCircuit.exe' },
  ].map(g => ({ ...g, src:'demo' }));
  const pick = ids => ids.map(i => tracks[+i - 1].id);
  const playlists = [
    { id:'pl1', name:'Вечерний инди', type:'manual', seed:1, trackIds:pick([1,3,17,19,33,35,49,51,65,67,81,83]) },
    { id:'pl2', name:'Indie rock 9+', type:'smart', seed:2, rules:{ all:['tg1'], any:[], genre:'', y0:'', y1:'', minRating:9, fmt:'', sort:'rating', limit:50 } },
    { id:'pl3', name:'UK инди-поп',   type:'smart', seed:3, rules:{ all:['tg2','tg4'], any:[], genre:'', y0:'', y1:'', minRating:'', fmt:'', sort:'year', limit:50 } },
    { id:'pl4', name:'Дорога',        type:'manual', seed:4, trackIds:pick([9,11,25,27,41,43,57,59,73,75]) },
  ];
  const added = {};
  albums.forEach((a, i) => added[a.id] = now - (i * 2 + 1) * day);
  movies.forEach((m, i) => added[m.id] = now - (i * 3 + 2) * day);
  games.forEach((g, i) => added[g.id] = now - (i * 4 + 1) * day);
  return {
    v: 1, artists, albums, tracks, tags, itemTags, ratings, movies, photoAlbums, photos, games, playlists, added,
    plays: { t1: 14, t17: 11, t33: 9, t49: 12, t65: 7, t81: 10 },
    favs: { t1: 1, t19: 1, t51: 1 },
    settings: { vol: 0.8, muted: false, roots: [], mpcPort: 13579 },
    session: null,
  };
}