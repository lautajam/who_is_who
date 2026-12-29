// La API de las salas, sin saber dónde se guardan: la usan Vercel (app/api) y el Worker de Cloudflare.
import { GameError, act, createRoom, goneName, joinRoom, playerIndex, newCode, view } from './game.js';

const cleanCode = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

function fail(error) {
  const known = error instanceof GameError;
  if (!known) console.error(error);
  return Response.json({ error: known ? error.message : 'Algo falló en el servidor' }, { status: known ? error.status : 500 });
}

export function handlers({ getRoom, insertRoom, updateRoom }) {
  async function GET(request) {
    try {
      const params = new URL(request.url).searchParams;
      const code = cleanCode(params.get('code'));
      const token = request.headers.get('x-token');
      let room = await getRoom(code);
      if (!room) throw new GameError('Esa sala no existe o ya venció', 404);
      if (room.players[playerIndex(room, token)].leftAt) ({ room } = await updateRoom(code, (r) => act(r, token, { action: 'back' })));
      const gone = goneName(room);
      if (gone) throw new GameError(`${gone} salió de la sala`, 410);
      const state = view(room, token);
      return Response.json(Number(params.get('v')) === room.v ? { unchanged: true } : { state });
    } catch (error) {
      return fail(error);
    }
  }

  async function POST(request) {
    try {
      const body = await request.json().catch(() => ({}));

      if (body.action === 'create') {
        for (let i = 0; i < 8; i++) {
          const room = createRoom(newCode(), body.name, body.mode);
          if (await insertRoom(room)) {
            const { token } = room.players[0];
            return Response.json({ token, state: view(room, token) });
          }
        }
        throw new GameError('No pude crear la sala, probá de nuevo', 503);
      }

      const code = cleanCode(body.code);
      if (body.action === 'join') {
        const { room, result } = await updateRoom(code, (r) => joinRoom(r, body.name));
        return Response.json({ token: result.token, state: view(room, result.token) });
      }

      // Al cerrar la pestaña el token viaja en el cuerpo.
      const token = request.headers.get('x-token') || body.token;
      const { room } = await updateRoom(code, (r) => act(r, token, body));
      return Response.json({ state: view(room, token) });
    } catch (error) {
      return fail(error);
    }
  }

  return { GET, POST };
}
