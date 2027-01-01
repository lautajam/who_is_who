// Reglas del modo "La Aguja". La rueda va de 0 (punta izquierda) a 100 (punta derecha).
// Uno ve dónde está la zona y escribe una pista (lo que quiera); el otro mueve la aguja hasta ahí.
import { GameError } from './game.js';
import { SCALES } from './scales.js';

export const BLUE = 4; // a esta distancia del centro o menos: 10 puntos
export const RED = 12; // hasta acá: 5 puntos

export const scoreFor = (target, guess) => {
  const distance = Math.abs(target - guess);
  return distance <= BLUE ? 10 : distance <= RED ? 5 : 0;
};

const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const clean = (text, max) => String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, max).trim();

// Una escala que no haya salido en la partida (ni sea la que está puesta).
function drawScale(history, current) {
  const used = new Set(history.map((h) => `${h.left}|${h.right}`));
  if (current) used.add(`${current.left}|${current.right}`);
  const fresh = SCALES.filter(([left, right]) => !used.has(`${left}|${right}`));
  const pool = fresh.length ? fresh : SCALES;
  const [left, right] = pool[randomInt(pool.length)];
  return { left, right };
}

// La zona queda entre 5 y 95 para que no se corte mucho.
const drawTarget = () => 5 + randomInt(91);

// Datos de un turno nuevo. Las puntas se mantienen hasta que alguien las cambie.
const newTurn = ({ left, right }) => ({ left, right, step: 'clue', target: drawTarget(), clue: null, needle: 50, guess: null });

// end: null, { by } si uno propuso terminar, o 'agreed' si el otro aceptó.
// behind: quién sigue mirando el resultado anterior porque todavía no pasó de turno.
export const newDial = () => ({ history: [], end: null, behind: null, ...newTurn(drawScale([])) });

// Los turnos se alternan: en los pares da la pista el primero y en los impares el segundo.
const giverOf = (turn) => turn % 2;
const turnOf = (dial) => (dial.step === 'result' ? dial.history.length - 1 : dial.history.length);
// La partida se cierra solo si los dos adivinaron la misma cantidad de veces.
const even = (dial) => dial.history.length % 2 === 0;

function setScale(dial, left, right) {
  const next = { left: clean(left, 50), right: clean(right, 50) };
  if (!next.left || !next.right) throw new GameError('Completá las dos puntas');
  Object.assign(dial, next);
}

// Devuelve false si la jugada llegó tarde y no cambió nada.
export function dialAct(room, me, { action, turn, left, right, clue, guess, target }) {
  const dial = room.dial;
  if (room.phase !== 'playing') return false;
  // Cada uno pasa de turno cuando quiere: el que quedó atrás solo se pone al día.
  if (action === 'turn' && dial.behind === me) {
    dial.behind = null;
    return true;
  }
  if (turn !== undefined && turn !== turnOf(dial)) return false;
  const giver = me === giverOf(turnOf(dial));

  if (action === 'reroll') {
    // Las puntas las cambia solo quien da la pista, y hasta que la da.
    if (dial.step !== 'clue' || !giver) return false;
    Object.assign(dial, drawScale(dial.history, dial));
  } else if (action === 'retarget') {
    // Otro lugar para la zona, también antes de dar la pista.
    if (dial.step !== 'clue' || !giver) return false;
    const previous = dial.target;
    // Que se note el cambio: lejos de donde estaba.
    do dial.target = drawTarget();
    while (Math.abs(dial.target - previous) <= RED);
  } else if (action === 'clue') {
    if (dial.step !== 'clue' || !giver) return false;
    const text = clean(clue, 40);
    if (!text) throw new GameError('Escribí la pista');
    if (left !== undefined) setScale(dial, left, right);
    // La zona que se acomodó a mano viaja con la pista.
    if (target !== undefined) {
      if (!Number.isInteger(target) || target < 0 || target > 100) throw new GameError('La zona está fuera de la rueda');
      dial.target = target;
    }
    dial.clue = text;
    dial.step = 'guess';
  } else if (action === 'move' || action === 'guess') {
    if (dial.step !== 'guess' || giver) return false;
    if (!Number.isInteger(guess) || guess < 0 || guess > 100) throw new GameError('La aguja está fuera de la rueda');
    // "move" es la aguja en movimiento, para que el otro la vea en vivo; "guess" la deja puesta.
    dial.needle = guess;
    if (action === 'move') return true;
    // Poner la aguja destapa la rueda para los dos.
    dial.guess = guess;
    const { left, right, clue, target } = dial;
    dial.history.push({ by: giverOf(turnOf(dial)), left, right, clue, target, guess, points: scoreFor(target, guess) });
    dial.step = 'result';
    if (dial.end === 'agreed' && even(dial)) room.phase = 'revealed';
  } else if (action === 'turn') {
    if (dial.step !== 'result') return false;
    // El primero que pasa arranca el turno nuevo; el otro sigue viendo el resultado.
    Object.assign(dial, newTurn(dial));
    dial.behind = 1 - me;
  } else if (action === 'end') {
    if (dial.end === 'agreed') return false;
    if (!dial.end) dial.end = { by: me };
    else if (dial.end.by !== me) {
      dial.end = 'agreed';
      // Con un turno a medias primero hay que terminarlo.
      if (even(dial) && (dial.step === 'clue' || dial.step === 'result')) room.phase = 'revealed';
    }
  } else if (action === 'keep') {
    // Seguir jugando: rechaza o cancela la propuesta de terminar.
    if (dial.end === 'agreed') return false;
    dial.end = null;
  } else {
    throw new GameError('Acción desconocida');
  }
  return true;
}

// Lo que ve cada uno. La zona solo la conoce quien da la pista hasta que se destapa.
export function dialView(room, me) {
  const { history: turns, end, behind } = room.dial;
  // Quien no pasó de turno sigue viendo el anterior, ya destapado.
  const late = behind === me;
  const last = turns.at(-1);
  const dial = late ? { ...last, step: 'result', needle: last.guess } : room.dial;
  const turn = late ? turns.length - 1 : turnOf(room.dial);
  const giver = me === giverOf(turn);
  const over = room.phase === 'revealed';
  const history = turns.map(({ by, ...entry }) => ({ ...entry, mine: by === me }));
  return {
    turn,
    step: dial.step,
    giver,
    over,
    // Las puntas tampoco viajan al rival hasta que está la pista.
    left: giver || dial.step !== 'clue' ? dial.left : null,
    right: giver || dial.step !== 'clue' ? dial.right : null,
    clue: dial.clue,
    guess: dial.guess,
    needle: dial.needle,
    target: giver || dial.step === 'result' ? dial.target : null,
    end: !end ? null : end === 'agreed' ? 'agreed' : end.by === me ? 'mine' : 'theirs',
    // Mis puntos son los que saqué adivinando (cuando la pista la dio el otro).
    myScore: history.reduce((sum, h) => sum + (h.mine ? 0 : h.points), 0),
    rivalScore: history.reduce((sum, h) => sum + (h.mine ? h.points : 0), 0),
    history,
  };
}
