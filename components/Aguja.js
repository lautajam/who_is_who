'use client';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useCelebration } from './Card';
import { BLUE, RED } from '../lib/dial.js';

// Punto sobre el semicírculo para un valor de 0 a 100.
const point = (value, radius) => {
  const angle = Math.PI * (1 - value / 100);
  return [100 + radius * Math.cos(angle), 100 - radius * Math.sin(angle)];
};

// Porción de la rueda entre dos valores.
const wedge = (from, to) => {
  const a = Math.max(0, from);
  const b = Math.min(100, to);
  return `M100 100 L${point(a, 92)} A92 92 0 0 1 ${point(b, 92)} Z`;
};

// La rueda. Sin "target" está tapada, sin "needle" no hay aguja y con "onMove" se puede arrastrar
// (la aguja al adivinar, la zona al dar la pista).
function Wheel({ target, needle, onMove }) {
  const svg = useRef(null);
  const move = (e) => {
    const box = svg.current.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 212 - 106;
    const y = 106 - ((e.clientY - box.top) / box.height) * 118;
    const angle = y < 0 ? (x < 0 ? Math.PI : 0) : Math.atan2(y, x);
    onMove(Math.round((1 - angle / Math.PI) * 100));
  };
  return (
    <svg
      ref={svg}
      className={onMove ? 'wheel movable' : 'wheel'}
      viewBox="-6 -6 212 118"
      aria-hidden="true"
      onPointerDown={
        onMove &&
        ((e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        })
      }
      onPointerMove={onMove && ((e) => e.buttons && move(e))}
    >
      <path className="rim" d="M0 100 A100 100 0 0 1 200 100 Z" />
      <path className="face-plate" d={wedge(0, 100)} />
      {target != null && (
        <>
          <path className="zone-red" d={wedge(target - RED, target + RED)} />
          <path className="zone-blue" d={wedge(target - BLUE, target + BLUE)} />
        </>
      )}
      {/* Apunta a la izquierda (0) y gira media vuelta hasta la derecha (100) */}
      {needle != null && <line className="needle" x1="100" y1="100" x2="14" y2="100" style={{ transform: `rotate(${needle * 1.8}deg)` }} />}
      <circle className="hub" cx="100" cy="100" r="11" />
    </svg>
  );
}

const Ends = ({ left, right }) => (
  <div className="ends">
    <b>⬅ {left ?? '?????'}</b>
    <b>{right ?? '?????'} ➡</b>
  </div>
);

// Las dos puntas para escribirlas. Se guardan junto con la pista.
function ScaleEditor({ left, right, busy, onChange, onReroll, onRetarget }) {
  return (
    <div className="scale-editor">
      <div className="row">
        <input aria-label="Punta izquierda" value={left} maxLength={50} onChange={(e) => onChange({ left: e.target.value, right })} />
        <input aria-label="Punta derecha" value={right} maxLength={50} onChange={(e) => onChange({ left, right: e.target.value })} />
      </div>
      <div className="toolbar">
        <button type="button" className="btn ghost" disabled={busy} onClick={onRetarget}>
          🎯 Mover la zona
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onReroll}>
          🎲 Otras puntas
        </button>
      </div>
    </div>
  );
}

function Turn({ state, send, busy }) {
  const dial = state.dial;
  const [needle, setNeedle] = useState(dial.needle);
  const sentAt = useRef(0);
  const [clue, setClue] = useState('');
  const [draft, setDraft] = useState({ left: dial.left, right: dial.right });
  const [aim, setAim] = useState(dial.target); // dónde dejo la zona antes de dar la pista
  useEffect(() => setAim(dial.target), [dial.target]);
  // Con 🎲 las puntas cambian en el servidor: se actualiza lo escrito.
  useEffect(() => setDraft({ left: dial.left, right: dial.right }), [dial.left, dial.right]);
  useCelebration(dial.step === 'result' && dial.history.at(-1).points === 10);

  const play = (body) => send({ turn: dial.turn, ...body });
  const choosing = dial.step === 'clue';
  const guessing = dial.step === 'guess' && !dial.giver;
  const result = dial.step === 'result' ? dial.history.at(-1) : null;

  // Mientras muevo la aguja le aviso al otro, como mucho cada 300 ms.
  useEffect(() => {
    if (!guessing || needle === dial.needle) return;
    const wait = Math.max(0, 300 - (Date.now() - sentAt.current));
    const timer = setTimeout(() => {
      sentAt.current = Date.now();
      send({ action: 'move', turn: dial.turn, guess: needle }, { quiet: true });
    }, wait);
    return () => clearTimeout(timer);
  }, [needle, guessing, dial.needle, dial.turn, send]);

  const title = {
    clue: dial.giver ? '¡Te toca!' : `${state.rival} está pensando…`,
    guess: dial.giver ? `${state.rival} está moviendo la aguja…` : '¿Dónde cae? Mové la aguja',
    result: result && (result.points === 10 ? '¡En el clavo! 🎯' : result.points ? '¡Cerca! 👏' : 'Ni ahí 😅'),
  }[dial.step];

  return (
    <section className="panel center dial">
      <h2>{title}</h2>
      {dial.clue && (
        <p className="category clamp" title={dial.clue}>
          {dial.clue}
        </p>
      )}
      <Wheel
        target={choosing && dial.giver ? aim : dial.target}
        needle={guessing ? needle : dial.step === 'guess' ? dial.needle : dial.guess} onMove={guessing ? setNeedle : choosing && dial.giver ? setAim : null}
      />
      <Ends {...(choosing && dial.giver ? draft : dial)} />
      {choosing && dial.giver && (
        <ScaleEditor {...draft} busy={busy} onChange={setDraft} onReroll={() => play({ action: 'reroll' })} onRetarget={() => play({ action: 'retarget' })} />
      )}
      {choosing && dial.giver && (
        <form
          className="row clue"
          onSubmit={(e) => {
            e.preventDefault();
            play({ action: 'clue', clue, target: aim, ...draft });
          }}
        >
          <input aria-label="Tu pista" placeholder="Escribí tu pista" value={clue} maxLength={40} onChange={(e) => setClue(e.target.value)} />
          <button type="submit" className="btn pink" disabled={busy || !clue.trim()}>
            Dar pista
          </button>
        </form>
      )}

      {guessing && (
        <>
          <input type="range" className="slider" aria-label="Posición de la aguja" min="0" max="100" value={needle} onChange={(e) => setNeedle(Number(e.target.value))} />
          <button type="button" className="btn big" disabled={busy} onClick={() => play({ action: 'guess', guess: needle })}>
            Va acá ✅
          </button>
        </>
      )}

      {result && (
        <>
          <p className="category">
            {result.mine ? `${state.rival} suma` : 'Sumás'} {result.points}
          </p>
          {!dial.over && (
            <button type="button" className="btn big" disabled={busy} onClick={() => play({ action: 'turn' })}>
              Siguiente turno ➡
            </button>
          )}
        </>
      )}
    </section>
  );
}

// Proponer el final de la partida y contestar la propuesta del otro.
function Ending({ state, send, busy }) {
  const { end, history } = state.dial;
  if (end === 'agreed') {
    return <p className="notice">Última vuelta: termina cuando los dos hayan adivinado la misma cantidad de veces.</p>;
  }
  if (end === 'theirs') {
    return (
      <div className="notice ending">
        <span>{state.rival} quiere terminar la partida</span>
        <button type="button" className="btn pink" disabled={busy} onClick={() => send({ action: 'end' })}>
          Aceptar
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => send({ action: 'keep' })}>
          Seguir jugando
        </button>
      </div>
    );
  }
  return (
    <div className="toolbar">
      {end === 'mine' ? (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => send({ action: 'keep' })}>
          Esperando que {state.rival} acepte terminar… (cancelar)
        </button>
      ) : (
        <button type="button" className="btn ghost" disabled={busy || !history.length} onClick={() => send({ action: 'end' })}>
          🏁 Terminar partida
        </button>
      )}
    </div>
  );
}

// Las agujas que puso uno de los dos, la más nueva arriba.
function History({ title, history, mine }) {
  const turns = history.map((turn, i) => ({ ...turn, number: i + 1 })).filter((turn) => turn.mine === mine);
  return (
    <section className="panel log">
      <h3>{title}</h3>
      {!turns.length && <p className="hint">Todavía ninguna.</p>}
      <ol>
        {turns.reverse().map((turn) => (
          <li key={turn.number}>
            <Wheel target={turn.target} needle={turn.guess} />
            <b className="clamp" title={turn.clue}>
              {turn.clue}
            </b>
            <small className="clamp" title={`${turn.left} ↔ ${turn.right}`}>
              {turn.left} ↔ {turn.right}
            </small>
            <span>
              Turno {turn.number}: {turn.points} puntos
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DialBoard({ state, send, busy }) {
  const { dial } = state;
  const { myScore, rivalScore, over, history } = dial;
  return (
    <div className="dial-layout">
      {/* "mine" marca los turnos en que la pista fue mía, o sea que la aguja la puso el otro. */}
      <History title="Tus agujas" history={history} mine={false} />

      <div className="dial-center">
        <section className="panel center score">
          {over && <h2>{myScore === rivalScore ? '¡Empate! 🤝' : myScore > rivalScore ? '¡Ganaste! 🏆' : `Ganó ${state.rival} 🏆`}</h2>}
          <p className="category">
            {state.me} {myScore} — {rivalScore} {state.rival}
          </p>
          {over && (
            <motion.button type="button" className="btn" initial={{ scale: 0 }} animate={{ scale: 1 }} disabled={busy} onClick={() => send({ action: 'next' })}>
              Jugar otra partida 🔁
            </motion.button>
          )}
        </section>

        {/* La clave reinicia la aguja y lo escrito en cada turno */}
        {(!over || dial.step === 'result') && <Turn key={dial.turn} state={state} send={send} busy={busy} />}
        {!over && <Ending state={state} send={send} busy={busy} />}
      </div>

      <History title={`Las de ${state.rival}`} history={history} mine />
    </div>
  );
}
