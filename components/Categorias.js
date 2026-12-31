'use client';
import { useState } from 'react';
import { motion } from 'motion/react';
import { PickerSheet } from './Picker';
import { drawCategories } from '../lib/categories';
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

// Los personajes que ya sabés que entran en una categoría.
function Found({ ids, onRemove, empty }) {
  if (!ids.length) return <p className="hint">{empty}</p>;
  return (
    <div className="list">
      {ids.map((id) => {
        const character = BY_ID.get(id);
        if (!character) return null;
        return (
          <motion.div key={id} className="item" initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }}>
            <div className="tile">
              <Photo character={character} />
              <Caption character={character} />
            </div>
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

export function CategoryBoard({ state, send, busy }) {
  const over = state.phase === 'revealed';
  const uncovered = Boolean(state.rivalPick); // mi categoría ya se ve
  const [adding, setAdding] = useState(false);
  useCelebration(uncovered);

  const add = (id) => {
    send({ action: 'add', id });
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
          <Found ids={state.myList} empty="Cuando te digan que sí, agregalo y aparece acá." onRemove={over ? null : (id) => send({ action: 'remove', id })} />
        </section>
        <section className="panel side">
          <h2>La de {state.rival}</h2>
          <p className="category">{state.myPick}</p>
          <Found ids={state.rivalList} empty={`${state.rival} todavía no anotó a nadie.`} />
        </section>
      </div>

      {adding && !uncovered && (
        <PickerSheet label="Agregar personaje" onClose={() => setAdding(false)} title="¿Quién entra en tu categoría?" action="Agregar a mi lado" taken={state.myList} withRandom={false} busy={busy} onPick={add} />
      )}
    </div>
  );
}
