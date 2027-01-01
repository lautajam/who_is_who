'use client';
import { motion } from 'motion/react';
import { BY_ID, CHARACTERS, Caption, Photo, useCelebration } from './Card';
import { ALL, SIZES } from '../lib/teams.js';

const CATEGORIES = [ALL, ...new Set(CHARACTERS.map((c) => c.category))];
const count = (category) => CHARACTERS.filter((c) => category === ALL || c.category === category).length;

function Setup({ state, send, busy }) {
  const { category, size } = state.teams;
  const available = count(category);
  return (
    <section className="panel center">
      <h2>Armen sus equipos</h2>
      <label className="field">
        De dónde salen
        <select value={category} onChange={(e) => send({ action: 'config', category: e.target.value, size: count(e.target.value) < size * 2 ? SIZES[0] : size })}>
          {CATEGORIES.map((name) => (
            <option key={name} value={name}>
              {name} ({count(name)})
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        Personajes por equipo
        <div className="sizes">
          {SIZES.map((n) => (
            <button type="button" key={n} className={n === size ? 'btn' : 'btn ghost'} aria-pressed={n === size} disabled={available < n * 2} onClick={() => send({ action: 'config', size: n })}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="btn big pink" disabled={busy} onClick={() => send({ action: 'start' })}>
        Empezar ⚔️
      </button>
    </section>
  );
}

// Un equipo: las cartas que ya salieron y los lugares que faltan.
function Team({ title, ids, size, winner }) {
  return (
    <section className={winner ? 'panel team winner' : 'panel team'}>
      <h3>{title}</h3>
      <div className="roster">
        {Array.from({ length: size }, (_, i) => {
          const character = BY_ID.get(ids[i]);
          return character ? (
            <motion.div key={character.id} className="tile" initial={{ rotateY: 180, scale: 0.6 }} animate={{ rotateY: 0, scale: 1 }}>
              <Photo character={character} />
              <Caption character={character} />
            </motion.div>
          ) : (
            <div key={i} className="item unknown">
              ?
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Vote({ state, send, busy }) {
  const { myVote, rivalVoted, rivalVote } = state.teams;
  const options = { me: 'Mi equipo', tie: 'Empate', rival: `El de ${state.rival}` };
  return (
    <>
      <h2>¿Quién ganó?</h2>
      <div className="sizes">
        {Object.entries(options).map(([choice, label]) => (
          <button type="button" key={choice} className={myVote === choice ? 'btn' : 'btn ghost'} aria-pressed={myVote === choice} disabled={busy} onClick={() => send({ action: 'vote', choice })}>
            {label}
          </button>
        ))}
      </div>
      <p className="hint">
        {rivalVote
          ? 'No coinciden. Defiendan su equipo y cambien el voto.'
          : rivalVoted
            ? `${state.rival} ya votó. ¡Te toca!`
            : myVote
              ? `Esperando el voto de ${state.rival}…`
              : 'Charlenlo y voten los dos.'}
      </p>
    </>
  );
}

export function TeamsBoard({ state, send, busy }) {
  const { step, category, size, myTurn, mine, rival, winner } = state.teams;
  useCelebration(winner === 'me');
  if (step === 'setup') return <Setup state={state} send={send} busy={busy} />;

  return (
    <div className="stack">
      <section className="panel center versus">
        {winner ? (
          <>
            <h2>{winner === 'tie' ? '¡Empate! 🤝' : winner === 'me' ? '¡Ganó tu equipo! 🏆' : `Ganó el equipo de ${state.rival} 🏆`}</h2>
            <button type="button" className="btn big" disabled={busy} onClick={() => send({ action: 'next' })}>
              Jugar otra vez 🔁
            </button>
          </>
        ) : step === 'vote' ? (
          <Vote state={state} send={send} busy={busy} />
        ) : myTurn ? (
          <motion.button type="button" className="btn big pink" whileTap={{ rotate: 12, scale: 0.92 }} disabled={busy} onClick={() => send({ action: 'draw' })}>
            🎲 Sacar personaje
          </motion.button>
        ) : (
          <h2>Le toca a {state.rival}…</h2>
        )}
        <p className="hint">
          {category} · {size} por equipo
        </p>
      </section>

      <div className="teams">
        <Team title="Tu equipo" ids={mine} size={size} winner={winner === 'me'} />
        <Team title={`Equipo de ${state.rival}`} ids={rival} size={size} winner={winner === 'rival'} />
      </div>
    </div>
  );
}
