// Reglas del juego, sin nada de red ni de almacenamiento (ver scripts/test-game.mjs).
import characters from '../data/characters.json' with { type: 'json' };

export const BOARD_SIZE = 24;
// Margen para distinguir una recarga de la página de alguien que cerró la pestaña.
export const GRACE_MS = 8000;
export const MODES = ['clasico', 'quiensoy'];
const ids = characters.map((c) => c.id);
const valid = new Set(ids);

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// 24 casillas: el que hay que adivinar + 23 al azar, todo mezclado.
export function buildBoard(target, exclude) {
  const board = new Set([target]);
  while (board.size < BOARD_SIZE) {
    const id = ids[randomInt(ids.length)];
    if (id !== exclude) board.add(id);
  }
  return shuffle([...board]);
}

const cleanName = (name) => {
  const n = String(name ?? '').trim().slice(0, 20);
  if (!n) throw new GameError('Falta el nombre de usuario');
  return n;
};
const cleanMode = (mode) => (MODES.includes(mode) ? mode : MODES[0]);
const newPlayer = (name) => ({ token: crypto.randomUUID(), name: cleanName(name), pick: null, revealed: false });

export function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('');
}

export function createRoom(code, name, mode) {
  return { code, mode: cleanMode(mode), phase: 'waiting', round: 1, v: 1, players: [newPlayer(name)], boards: null };
}

// Nombre de quien abandonó la sala, o null si siguen los dos.
export function goneName(room, now = Date.now()) {
  if (room.closedBy) return room.closedBy;
  return room.players.find((p) => p.leftAt && now - p.leftAt > GRACE_MS)?.name ?? null;
}

export function joinRoom(room, name) {
  if (goneName(room)) throw new GameError('Esa sala ya se cerró', 410);
  if (room.players.length >= 2) throw new GameError('La sala ya está llena', 409);
  const player = newPlayer(name);
  if (player.name === room.players[0].name) player.name += ' 2';
  room.players.push(player);
  room.phase = 'picking';
  room.v++;
  return player;
}

export function playerIndex(room, token) {
  const i = room.players.findIndex((p) => p.token === token);
  if (i < 0) throw new GameError('No sos parte de esta sala', 403);
  return i;
}

function reset(room) {
  room.players.forEach((p) => Object.assign(p, { pick: null, revealed: false }));
  room.boards = null;
  room.phase = room.players.length === 2 ? 'picking' : 'waiting';
}

export function act(room, token, { action, id, mode, round }) {
  const me = playerIndex(room, token);
  // "leave" es el botón Salir; "bye" es la pestaña que se cierra y "back" la que volvió tras recargar.
  if (action === 'leave') {
    room.closedBy = room.players[me].name;
    return room;
  }
  if (action === 'bye' || action === 'back') {
    room.players[me].leftAt = action === 'bye' ? Date.now() : null;
    return room;
  }
  // Un botón apretado en una ronda que ya terminó no tiene que afectar la siguiente.
  if (round !== undefined && round !== room.round) return room;

  if (action === 'pick') {
    if (room.phase !== 'picking') throw new GameError('Ahora no se puede elegir', 409);
    if (id !== 'random' && !valid.has(id)) throw new GameError('Ese personaje no existe');
    const other = room.players[1 - me].pick;
    let pick = id;
    if (id === 'random') {
      do pick = ids[randomInt(ids.length)];
      while (pick === other);
    }
    room.players[me].pick = pick;
    const [a, b] = room.players.map((p) => p.pick);
    if (a && b) {
      // Solo el clásico tiene tablero, y cada uno contiene al personaje que eligió el rival.
      // En ¿Quién soy? están únicamente las dos cartas.
      room.boards = room.mode === 'clasico' ? [buildBoard(b, a), buildBoard(a, b)] : null;
      room.phase = 'playing';
    }
  } else if (action === 'mode') {
    if (room.phase === 'playing') throw new GameError('Terminen la ronda antes de cambiar de juego', 409);
    room.mode = cleanMode(mode);
    if (room.phase !== 'revealed') reset(room);
  } else if (action === 'reveal') {
    if (room.phase !== 'playing') return room;
    // Clásico: alguien ganó y se destapa todo. ¿Quién soy?: cada uno destapa solo lo suyo
    // y la ronda termina cuando lo hicieron los dos.
    room.players[me].revealed = true;
    if (room.mode === 'clasico' || room.players.every((p) => p.revealed)) room.phase = 'revealed';
  } else if (action === 'next') {
    if (room.phase !== 'revealed') return room;
    reset(room);
    room.round++;
  } else {
    throw new GameError('Acción desconocida');
  }
  room.v++;
  return room;
}

// Lo que ve cada jugador. Nunca se manda el secreto antes de tiempo.
export function view(room, token) {
  const me = playerIndex(room, token);
  const mine = room.players[me];
  const other = room.players[1 - me];
  const revealed = room.phase === 'revealed' || mine.revealed;
  return {
    code: room.code,
    mode: room.mode,
    phase: room.phase,
    round: room.round,
    v: room.v,
    me: mine.name,
    rival: other?.name ?? null,
    myPick: mine.pick,
    rivalReady: Boolean(other?.pick),
    rivalPick: revealed ? other.pick : null,
    rivalRevealed: Boolean(other?.revealed),
    board: room.boards?.[me] ?? null,
  };
}
