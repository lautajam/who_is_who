// Guarda las salas en Upstash Redis (Vercel) o en memoria (en tu compu).
import { GameError } from './game.js';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 12;

const memory = (globalThis.__rooms ??= new Map());

async function redis(...command) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}

function ensureStore() {
  if (!URL_ && process.env.VERCEL) {
    throw new GameError('Falta conectar la base de datos Upstash Redis en Vercel (ver README)', 500);
  }
}

export async function getRoom(code) {
  ensureStore();
  const raw = URL_ ? await redis('GET', `sala:${code}`) : memory.get(code);
  return raw ? JSON.parse(raw) : null;
}

// Devuelve false si ya había una sala con ese código.
export async function insertRoom(room) {
  ensureStore();
  if (URL_) return (await redis('SET', `sala:${room.code}`, JSON.stringify(room), 'EX', TTL, 'NX')) === 'OK';
  if (memory.has(room.code)) return false;
  memory.set(room.code, JSON.stringify(room));
  return true;
}

// Lee, modifica y guarda con un candado, para que dos jugadas a la vez no se pisen.
export async function updateRoom(code, change) {
  ensureStore();
  const lock = `lock:${code}`;
  if (URL_) {
    let locked = false;
    for (let i = 0; i < 40 && !locked; i++) {
      locked = (await redis('SET', lock, '1', 'NX', 'PX', 4000)) === 'OK';
      if (!locked) await new Promise((r) => setTimeout(r, 100));
    }
    if (!locked) throw new GameError('La sala está ocupada, probá de nuevo', 503);
  }
  try {
    const room = await getRoom(code);
    if (!room) throw new GameError('Esa sala no existe o ya venció', 404);
    const result = change(room);
    if (URL_) await redis('SET', `sala:${code}`, JSON.stringify(room), 'EX', TTL);
    else memory.set(code, JSON.stringify(room));
    return { room, result };
  } finally {
    if (URL_) await redis('DEL', lock);
  }
}
