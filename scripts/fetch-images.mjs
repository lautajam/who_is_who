// Lee data/lists/*.txt, baja la foto de cada personaje a public/p y genera data/characters.json.
// Es re-ejecutable: lo que ya está bajado no se vuelve a pedir.
import { readFile, writeFile, readdir, mkdir, access } from 'node:fs/promises';
import sharp from 'sharp';

const UA = 'quien-es-quien-builder/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s) => slug(s).replace(/-/g, '');

async function get(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (res.status !== 429 && res.status < 500) return res;
      await sleep((Number(res.headers.get('retry-after')) || 3 * (i + 1)) * 1000);
    } catch {
      await sleep(2000);
    }
  }
  return null;
}

async function parseLists() {
  const entries = [];
  const seen = new Set();
  for (const file of (await readdir('data/lists')).sort()) {
    let category = '';
    let source = '';
    for (const raw of (await readFile(`data/lists/${file}`, 'utf8')).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('#')) category = line.slice(1);
      else if (line.startsWith('@')) source = line.slice(1);
      else {
        // Un tercer campo cambia la fuente solo para esa línea
        let [name, title, own] = line.split('|');
        title ||= name;
        // El nombre visible no lleva la aclaración de Wikipedia: "Sumo (band)" -> "Sumo"
        name = name.replace(/ \(.*\)$/, '');
        const id = slug(name);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        entries.push({ id, name, title, category, source: own || source });
      }
    }
  }
  return entries;
}

// Consulta de a 50 títulos a Wikipedia.
async function wikiImages(api, titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const q = new URLSearchParams({
      action: 'query', format: 'json', prop: 'pageimages', piprop: 'thumbnail',
      pithumbsize: '330', pilimit: '50', pilicense: 'any', redirects: '1', titles: batch.join('|'),
    });
    const res = await get(`${api}?${q}`);
    if (!res?.ok) continue;
    let query;
    try {
      ({ query } = await res.json());
    } catch {
      continue;
    }
    if (!query) continue;
    const normalized = new Map((query.normalized || []).map((x) => [x.from, x.to]));
    const redirects = new Map((query.redirects || []).map((x) => [x.from, x]));
    const pages = new Map(Object.values(query.pages).map((p) => [p.title, p]));
    for (const title of batch) {
      let t = normalized.get(title) || title;
      const r = redirects.get(t);
      if (r) {
        // Redirigir a una lista o a una sección suele traer una foto que no es del personaje.
        if (r.tofragment || /^(List of|Anexo:|Characters of)/i.test(r.to)) continue;
        t = r.to;
      }
      const url = pages.get(t)?.thumbnail?.source;
      if (url) out.set(title, url);
    }
    await sleep(250);
  }
  return out;
}

async function deezer(name) {
  const res = await get(`https://api.deezer.com/search/artist?limit=10&q=${encodeURIComponent(name)}`);
  await sleep(130);
  const data = (await res?.json().catch(() => null))?.data || [];
  const best = data.filter((a) => norm(a.name) === norm(name)).sort((a, b) => b.nb_fan - a.nb_fan)[0];
  const url = best?.picture_big;
  return url && !url.includes('/artist//') ? url : null;
}

async function twitch(user) {
  const res = await get(`https://decapi.me/twitch/avatar/${user}`);
  await sleep(700);
  const text = (await res?.text())?.trim() || '';
  return text.startsWith('https://') && !text.includes('user-default') ? text : null;
}

async function anilist(search) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify(
      /^\d+$/.test(search)
        ? { query: 'query($i:Int){Character(id:$i){image{large}}}', variables: { i: Number(search) } }
        : { query: 'query($s:String){Character(search:$s,sort:FAVOURITES_DESC){image{large}}}', variables: { s: search } },
    ),
  }).catch(() => null);
  await sleep(2100); // límite de la API: 30 pedidos por minuto
  if (res?.status === 429) {
    await sleep((Number(res.headers.get('retry-after')) || 60) * 1000);
    return anilist(search);
  }
  const url = (await res?.json().catch(() => null))?.data?.Character?.image?.large;
  return url && !url.endsWith('default.jpg') ? url : null;
}

async function save(url, path) {
  const res = await get(url);
  if (!res?.ok) return false;
  try {
    await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(300, 400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 74 })
      .toFile(path);
    return true;
  } catch {
    return false;
  }
}

const exists = (p) => access(p).then(() => true, () => false);

await mkdir('public/p', { recursive: true });
const all = await parseLists();
const pending = [];
// --indice: solo rearma data/characters.json con las fotos que ya están, sin bajar nada.
const onlyIndex = process.argv.includes('--indice');
for (const e of all) if (!onlyIndex && !(await exists(`public/p/${e.id}.webp`))) pending.push(e);
console.log(`${all.length} personajes en las listas, ${pending.length} fotos por bajar`);

const urls = new Map();
const bySource = Map.groupBy(pending, (e) => e.source);
const WIKI = { en: 'https://en.wikipedia.org/w/api.php', es: 'https://es.wikipedia.org/w/api.php' };

for (const [source, list] of bySource) {
  if (WIKI[source]) {
    const api = WIKI[source];
    const found = await wikiImages(api, list.map((e) => e.title));
    for (const e of list) if (found.has(e.title)) urls.set(e.id, found.get(e.title));
  }
}
// Segunda vuelta: probar la Wikipedia del otro idioma .
for (const [lang, other] of [['en', 'es'], ['es', 'en']]) {
  const list = (bySource.get(lang) || []).filter((e) => !urls.has(e.id));
  const found = await wikiImages(WIKI[other], list.map((e) => e.title));
  for (const e of list) if (found.has(e.title)) urls.set(e.id, found.get(e.title));
}

const memes = pending.length ? (await (await get('https://api.imgflip.com/get_memes'))?.json())?.data?.memes || [] : [];
for (const e of pending) {
  if (e.source === 'poke')
    urls.set(e.id, `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${e.title}.png`);
  else if (e.source === 'flip') {
    const m = memes.find((x) => norm(x.name) === norm(e.title));
    if (m) urls.set(e.id, m.url);
  } else if (e.source === 'dz') {
    const url = await deezer(e.title);
    if (url) urls.set(e.id, url);
  } else if (e.source === 'anilist') {
    const url = await anilist(e.title);
    if (url) urls.set(e.id, url);
  } else if (e.source === 'tw') {
    const url = await twitch(e.title);
    if (url) urls.set(e.id, url);
  }
}
console.log(`${urls.size} fotos encontradas, descargando...`);

let done = 0;
for (const e of pending) {
  const url = urls.get(e.id);
  if (url) {
    await save(url, `public/p/${e.id}.webp`);
    await sleep(120);
    if (++done % 100 === 0) console.log(`  ${done}/${urls.size}`);
  }
}

const characters = [];
const missing = [];
for (const e of all) {
  if (await exists(`public/p/${e.id}.webp`)) {
    const contain = /^(anilist|poke|flip)/.test(e.source);
    characters.push({ id: e.id, name: e.name, category: e.category, ...(contain && { contain: true }) });
  } else missing.push(`${e.source}\t${e.name}\t${e.title}`);
}
await writeFile('data/characters.json', JSON.stringify(characters));
if (!onlyIndex) await writeFile('data/missing.txt', missing.join('\n'));
console.log(`LISTO: ${characters.length} personajes con foto, ${missing.length} sin foto (data/missing.txt)`);
