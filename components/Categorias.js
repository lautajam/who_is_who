'use client';
import { useState } from 'react';
import { motion } from 'motion/react';
import { PickerSheet } from './Picker';
import { drawCategories } from '../lib/categories';
import { WILDCARD } from '../lib/game';
import { BY_ID, Caption, NextRoundButton, Photo, RevealButton, useCelebration } from './Card';

// Las ideas de esta ronda. Quedan guardadas para que no cambien al recargar.
function roundIdeas(key) {
  const saved = sessionStorage.getItem(key);
  if (saved) return JSON.parse(saved);
  const { drawn, seen } = drawCategories(JSON.parse(localStorage.getItem('quien-categorias') || '[]'));
  localStorage.setItem('quien-categorias', JSON.stringify(seen));
  sessionStorage.setItem(key, JSON.stringify(drawn));
  return drawn;
}

// Elegir la categoría del rival: escrita por vos o sacada de las ideas.
export function CategoryForm({ rival, onPick, busy, storageKey }) {
  const [text, setText] = useState('');
  const [ideas] = useState(() => roundIdeas(storageKey));
  const random = () => {
    const pool = ideas.filter((idea) => idea !== text);
    setText(pool[Math.floor(Math.random() * pool.length)]);
  };
  return (
    <section className="panel cat-form">
      <h2>Ponele una categoría a {rival}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onPick(text);
        }}
      >
        <div className="row">
          <input value={text} maxLength={60} placeholder="Inventá una…" aria-label="Categoría" onChange={(e) => setText(e.target.value)} />
          <button type="button" className="btn pink" onClick={random}>
            🎲 Al azar
          </button>
        </div>
        <button type="submit" className="btn big" disabled={busy || !text.trim()}>
          Elegir
        </button>
      </form>
      <div className="chips">
        {ideas.map((idea) => (
          <button type="button" key={idea} className={idea === text ? 'chip on' : 'chip'} onClick={() => setText(idea)}>
            {idea}
          </button>
        ))}
      </div>
    </section>
  );
}

// Una lista de personajes anotados.
function Found({ ids, onRemove, empty }) {
  if (!ids.length) return <p className="hint">{empty}</p>;
  return (
    <div className="list">
      {ids.map((id) => {
        const wild = id.startsWith(WILDCARD);
        const character = wild ? { name: id.slice(1) } : BY_ID.get(id);
        if (!character) return null;
        return (
          <motion.div key={id} className="item" initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }}>
            {wild ? (
              <div className="tile wild">{character.name}</div>
            ) : (
              <div className="tile">
                <Photo character={character} />
                <Caption character={character} />
              </div>
            )}
            {onRemove && (
              <button type="button" className="badge" aria-label={`Sacar a ${character.name}`} onClick={() => onRemove(id)}>
                ✕
              </button>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// Los que entran en la categoría y los que no, uno al lado del otro.
function Lists({ yes, no, onRemove }) {
  return (
    <div className="split">
      <div>
        <h3>✅ Entran</h3>
        <Found ids={yes} empty="Nadie todavía." onRemove={onRemove} />
      </div>
      <div className="out">
        <h3>❌ No entran</h3>
        <Found ids={no} empty="Nadie todavía." onRemove={onRemove} />
      </div>
    </div>
  );
}

export function CategoryBoard({ state, send, busy }) {
  const over = state.phase === 'revealed';
  const uncovered = Boolean(state.rivalPick); // mi categoría ya se ve
  const [adding, setAdding] = useState(false);
  useCelebration(uncovered);

  const add = (id, fits = true) => {
    send({ action: 'add', id, fits });
    setAdding(false);
  };

  return (
    <div className="stack cats">
      {!over && state.rivalRevealed && <p className="notice">{state.rival} ya reveló. ¡Seguí hasta adivinar la tuya!</p>}
      {uncovered && !over && <p className="notice">Esperando a que {state.rival} adivine y revele…</p>}

      <div className="toolbar">
        {over && <NextRoundButton busy={busy} onNext={() => send({ action: 'next' })} />}
        {!uncovered && (
          <>
            <button type="button" className="btn big pink" onClick={() => setAdding(true)}>
              ➕ Agregar personaje
            </button>
            <RevealButton busy={busy} onReveal={() => send({ action: 'reveal' })} />
          </>
        )}
      </div>

      <div className="sides">
        <section className="panel side">
          <h2>Tu categoría</h2>
          <p className="category">{state.rivalPick ?? '???'}</p>
          <Lists yes={state.myList} no={state.myOut} onRemove={over ? null : (id) => send({ action: 'remove', id })} />
        </section>
        <section className="panel side">
          <h2>La de {state.rival}</h2>
          <p className="category">{state.myPick}</p>
          <Lists yes={state.rivalList} no={state.rivalOut} />
        </section>
      </div>

      {adding && !uncovered && (
        <PickerSheet label="Agregar personaje" onClose={() => setAdding(false)} title="¿Por quién preguntaste?" action="✅ Entra" taken={[...state.myList, ...state.myOut]} withRandom={false} busy={busy} onPick={(id) => add(id)} onReject={(id) => add(id, false)} onWildcard={(name) => add(WILDCARD + name)} />
      )}
    </div>
  );
}
