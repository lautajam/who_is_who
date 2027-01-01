// Reglas del juego, sin nada de red ni de almacenamiento (ver scripts/test-game.mjs).
import characters from '../data/characters.json' with { type: 'json' };
import { dialAct, dialView, newDial } from './dial.js';
import { newTeams, teamsAct, teamsView } from './teams.js';

export const BOARD_SIZE = 24;
// Margen para distinguir una recarga de la página de alguien que cerró la pestaña.
export const GRACE_MS = 8000;
export const MODES = ['clasico', 'quiensoy', 'categorias', 'puntos', 'aguja', 'equipos'];
export const LIST_SIZE = 10; // personajes por jugador en el modo puntos
export const MAX_POINTS = 10;
export const TRIES = 3; // intentos para adivinar la categoría propia
export const WILDCARD = '~'; // ningún id del catálogo empieza así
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
const blank = () => ({ pick: null, revealed: false, found: [], out: [], scores: [], fails: 0, won: false });
const newPlayer = (name) => ({ token: crypto.randomUUID(), name: cleanName(name), ...blank() });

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
  start(room);
  room.v++;
  return player;
}

export function playerIndex(room, token) {
  const i = room.players.findIndex((p) => p.token === token);
  if (i < 0) throw new GameError('No sos parte de esta sala', 403);
  return i;
}

function reset(room) {
  room.players.forEach((p) => Object.assign(p, blank()));
  room.boards = null;
  room.dial = null;
  room.teams = null;
  if (room.players.length === 2) start(room);
  else room.phase = 'waiting';
}

// Con los dos adentro: "La Aguja" y "Equipos" arrancan jugando y el resto, eligiendo.
function start(room) {
  if (room.mode === 'aguja') room.dial = newDial();
  if (room.mode === 'equipos') room.teams = newTeams();
  room.phase = room.mode === 'aguja' || room.mode === 'equipos' ? 'playing' : 'picking';
}

// Un personaje del catálogo o un comodín: "~" y el nombre escrito a mano, para los que no están.
function cleanEntry(value) {
  if (typeof value === 'string' && value.startsWith(WILDCARD)) {
    const name = value.slice(1).trim().replace(/\s+/g, ' ').slice(0, 40).trim();
    if (!name) throw new GameError('Escribí un nombre');
    return WILDCARD + name;
  }
  if (!valid.has(value)) throw new GameError('Ese personaje no existe');
  return value;
}

// Lo que cada uno elige para el rival: un personaje, una categoría escrita o una lista de personajes.
function cleanPick(mode, value, other) {
  if (mode === 'categorias') {
    const text = String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!text) throw new GameError('Escribí una categoría');
    return text;
  }
  if (mode === 'puntos') {
    const list = Array.isArray(value) ? value : [];
    if (list.length !== LIST_SIZE || new Set(list).size !== LIST_SIZE) throw new GameError(`Tenés que elegir ${LIST_SIZE} personajes distintos`);
    if (!list.every((id) => valid.has(id))) throw new GameError('Ese personaje no existe');
    return list;
  }
  if (value === 'random') {
    let pick;
    do pick = ids[randomInt(ids.length)];
    while (pick === other);
    return pick;
  }
  if (!valid.has(value)) throw new GameError('Ese personaje no existe');
  return value;
}

export function act(room, token, body) {
  const { action, id, round, index, points, mode, fits, hit, fails } = body;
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

  if (['propose', 'accept', 'reject'].includes(action)) {
    changeMode(room, me, action, mode);
  } else if (room.mode === 'aguja' && action !== 'next') {
    if (!dialAct(room, me, body)) return room;
  } else if (room.mode === 'equipos' && action !== 'next') {
    if (!teamsAct(room, me, body)) return room;
  } else if (action === 'pick') {
    if (room.phase !== 'picking') throw new GameError('Ahora no se puede elegir', 409);
    room.players[me].pick = cleanPick(room.mode, id, room.players[1 - me].pick);
    const [a, b] = room.players.map((p) => p.pick);
    if (a && b) {
      if (room.mode === 'puntos') room.players.forEach((p) => (p.scores = Array(LIST_SIZE).fill(null)));
      // Solo el clásico tiene tablero, y cada uno contiene al personaje que eligió el rival.
      // En los otros modos no hay tablero.
      room.boards = room.mode === 'clasico' ? [buildBoard(b, a), buildBoard(a, b)] : null;
      room.phase = 'playing';
    }
  } else if (action === 'add' || action === 'remove') {
    // Categorías: cada uno anota en su lado a quiénes el rival le dijo que sí (found) y que no (out).
    if (room.mode !== 'categorias' || room.phase !== 'playing') return room;
    const entry = cleanEntry(id);
    const player = room.players[me];
    // Se saca de las dos listas, así nadie queda como que entra y no entra a la vez.
    const others = (list = []) => list.filter((other) => other.toLowerCase() !== entry.toLowerCase());
    player.found = others(player.found);
    player.out = others(player.out);
    if (action === 'add') (fits === false ? player.out : player.found).push(entry);
  } else if (action === 'score') {
    // Puntos: quien dio las pistas anota cuánto sacó el rival con ese personaje de su lista.
    if (room.mode !== 'puntos' || room.phase !== 'playing') return room;
    if (!Number.isInteger(index) || index < 0 || index >= LIST_SIZE) throw new GameError('Ese personaje no está en la lista');
    if (!Number.isInteger(points) || points < 1 || points > MAX_POINTS) throw new GameError(`Los puntos van de 1 a ${MAX_POINTS}`);
    room.players[me].scores[index] = points;
    if (room.players.every((p) => p.scores.every(Boolean))) room.phase = 'revealed';
  } else if (action === 'judge') {
    // Categorías: el otro marca si acertaste (hit) o si gastaste un intento. "fails" llega para
    // que un doble toque no tache dos.
    if (room.mode !== 'categorias' || room.phase !== 'playing') return room;
    const guesser = room.players[1 - me];
    if (guesser.revealed || fails !== (guesser.fails ?? 0)) return room;
    if (hit) guesser.won = true;
    else guesser.fails = fails + 1;
    // El que se queda sin intentos ya puede ver su categoría, y el otro sigue.
    if (hit || guesser.fails === TRIES) guesser.revealed = true;
    // Termina con el primero que acierta, o cuando los dos se quedaron sin intentos.
    if (hit || room.players.every((p) => p.revealed)) room.phase = 'revealed';
  } else if (action === 'reveal') {
    if (room.mode === 'puntos' || room.mode === 'categorias' || room.phase !== 'playing') return room;
    // Clásico: alguien ganó y se destapa todo. ¿Quién soy?: cada uno destapa solo
    // lo suyo y la ronda termina cuando lo hicieron los dos.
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

// Cambiar de juego sin salir de la sala: uno lo propone y solo se hace si el otro acepta.
function changeMode(room, me, action, mode) {
  if (action === 'reject') {
    // También sirve para cancelar la propuesta propia.
    room.proposal = null;
    return;
  }
  if (!MODES.includes(mode)) throw new GameError('Ese juego no existe');
  if (room.players.length < 2) throw new GameError('Todavía no entró tu rival', 409);
  const theirs = room.proposal && room.proposal.by !== me && room.proposal.mode === mode;
  if (theirs) {
    // Los dos quieren lo mismo: arranca una ronda nueva del otro juego.
    room.mode = mode;
    room.proposal = null;
    reset(room);
    room.round++;
  } else if (action === 'propose') {
    room.proposal = mode === room.mode ? null : { mode, by: me };
  }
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
    proposal: room.proposal ? { mode: room.proposal.mode, mine: room.proposal.by === me } : null,
    dial: room.mode === 'aguja' && room.dial ? dialView(room, me) : null,
    teams: room.mode === 'equipos' && room.teams ? teamsView(room, me) : null,
    ...lists(room, mine, other),
  };
}

// Las listas de cada lado, en los modos que las tienen.
function lists(room, mine, other) {
  if (room.phase !== 'playing' && room.phase !== 'revealed') return {};
  if (room.mode === 'categorias') {
    const score = (p) => ({ fails: p.fails ?? 0, won: Boolean(p.won) });
    return { myList: mine.found, rivalList: other.found, myOut: mine.out ?? [], rivalOut: other.out ?? [], myTries: score(mine), rivalTries: score(other) };
  }
  if (room.mode !== 'puntos') return {};
  const entry = (player) => (id, i) => ({ id, points: player.scores[i] });
  return {
    myList: mine.pick.map(entry(mine)),
    // De la lista del rival solo viaja lo que ya destapó.
    rivalList: other.pick.map(entry(other)).map((e) => (e.points ? e : { id: null, points: null })),
  };
}
