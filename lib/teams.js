// Reglas del modo "Equipos": por turnos sale un personaje al azar para cada uno y, con los dos
// equipos armados, se vota quién ganó. Es una sola tirada por partida.
import characters from '../data/characters.json' with { type: 'json' };
import { GameError } from './game.js';

export const ALL = 'Todos';
export const SIZES = [3, 5, 7, 11];

const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const pool = (category) => characters.filter((c) => category === ALL || c.category === category);

// step: 'setup' (elegir categoría y tamaño) → 'draft' (sacar por turnos) → 'vote'.
export const newTeams = () => ({ step: 'setup', category: ALL, size: 5, teams: [[], []], first: randomInt(2), votes: [null, null] });

const turnOf = (game) => (game.first + game.teams[0].length + game.teams[1].length) % 2;

// Devuelve false si la jugada llegó tarde y no cambió nada.
export function teamsAct(room, me, { action, category, size, choice }) {
  const game = room.teams;
  if (room.phase !== 'playing') return false;

  if (action === 'config' || action === 'start') {
    if (game.step !== 'setup') return false;
    const next = { category: category ?? game.category, size: size ?? game.size };
    if (!SIZES.includes(next.size)) throw new GameError('Ese tamaño de equipo no existe');
    const available = pool(next.category).length;
    if (!available) throw new GameError('Esa categoría no existe');
    if (available < next.size * 2) throw new GameError(`En esa categoría no alcanzan para dos equipos de ${next.size}`);
    Object.assign(game, next);
    if (action === 'start') game.step = 'draft';
  } else if (action === 'draw') {
    if (game.step !== 'draft' || me !== turnOf(game)) return false;
    const taken = new Set(game.teams.flat());
    const free = pool(game.category).filter((c) => !taken.has(c.id));
    game.teams[me].push(free[randomInt(free.length)].id);
    if (game.teams.every((team) => team.length === game.size)) game.step = 'vote';
  } else if (action === 'vote') {
    if (game.step !== 'vote') return false;
    const winner = { me, rival: 1 - me, tie: 'tie' }[choice];
    if (winner === undefined) throw new GameError('Ese voto no existe');
    game.votes[me] = winner;
    // Termina cuando los dos dicen lo mismo; si no, lo charlan y cambian el voto.
    if (game.votes[0] === game.votes[1]) room.phase = 'revealed';
  } else {
    throw new GameError('Acción desconocida');
  }
  return true;
}

// Lo que ve cada uno. El voto del otro no se muestra hasta que votaron los dos.
export function teamsView(room, me) {
  const game = room.teams;
  const name = (vote) => (vote === null ? null : vote === 'tie' ? 'tie' : vote === me ? 'me' : 'rival');
  const both = game.votes.every((vote) => vote !== null);
  return {
    step: game.step,
    category: game.category,
    size: game.size,
    myTurn: game.step === 'draft' && turnOf(game) === me,
    mine: game.teams[me],
    rival: game.teams[1 - me],
    myVote: name(game.votes[me]),
    rivalVoted: game.votes[1 - me] !== null,
    rivalVote: both ? name(game.votes[1 - me]) : null,
    winner: room.phase === 'revealed' ? name(game.votes[me]) : null,
  };
}
