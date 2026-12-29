// Worker de Cloudflare: la página son archivos estáticos (out/) y acá solo se atiende la API.
import { DurableObject } from 'cloudflare:workers';
import { handlers } from '../lib/api.js';
import { GameError } from '../lib/game.js';

const TTL = 12 * 60 * 60 * 1000;

// Un solo objeto guarda todas las salas. Atiende de a un pedido, así que no hacen falta candados.
export class Salas extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const db = ctx.storage;
    const getRoom = async (code) => (await db.get(code))?.room ?? null;
    const save = async (room) => {
      await db.put(room.code, { room, expires: Date.now() + TTL });
      if (!(await db.getAlarm())) await db.setAlarm(Date.now() + TTL);
    };
    this.api = handlers({
      getRoom,
      async insertRoom(room) {
        if (await getRoom(room.code)) return false;
        await save(room);
        return true;
      },
      async updateRoom(code, change) {
        const room = await getRoom(code);
        if (!room) throw new GameError('Esa sala no existe o ya venció', 404);
        const result = change(room);
        await save(room);
        return { room, result };
      },
    });
  }

  fetch(request) {
    return this.api[request.method === 'POST' ? 'POST' : 'GET'](request);
  }

  // Borra las salas vencidas
  async alarm() {
    const rooms = await this.ctx.storage.list();
    for (const [code, { expires }] of rooms) if (expires < Date.now()) await this.ctx.storage.delete(code);
    if ((await this.ctx.storage.list({ limit: 1 })).size) await this.ctx.storage.setAlarm(Date.now() + TTL);
  }
}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/room') return env.ASSETS.fetch(request);
    return env.SALAS.get(env.SALAS.idFromName('global')).fetch(request);
  },
};
