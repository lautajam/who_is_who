'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { PickerSheet } from './Picker';
import { BY_ID, Caption, NextRoundButton, Photo, useCelebration } from './Card';

const SIZE = 10;
const MAX = 10;

// Armar la lista de 10 que el rival va a tener que adivinar.
export function ListPicker({ state, onPick, busy }) {
  const storageKey = `quien-lista-${state.code}-${state.round}`;
  const [list, setList] = useState(() => JSON.parse(sessionStorage.getItem(storageKey) || '[]'));
  const update = (next) => {
    sessionStorage.setItem(storageKey, JSON.stringify(next));
    setList(next);
  };
  const full = list.length === SIZE;
  const [adding, setAdding] = useState(false);
  // La ventana queda abierta para ir sumando, y se cierra sola al llegar a 10.
  const add = (id) => {
    update([...list, id]);
    if (list.length + 1 === SIZE) setAdding(false);
  };

  return (
    <div className="stack">
      <section className="panel side">
        <h2>
          Tu lista: {list.length} de {SIZE}
        </h2>
        {list.length > 0 && (
          <div className="list draft">
            {list.map((id) => (
              <div key={id} className="item">
                <div className="tile">
                  <Photo character={BY_ID.get(id)} />
                  <Caption character={BY_ID.get(id)} />
                </div>
                <button type="button" className="badge" aria-label={`Sacar a ${BY_ID.get(id).name}`} onClick={() => update(list.filter((other) => other !== id))}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="hint">Estos son los que va a adivinar {state.rival}.</p>
        <div className="toolbar">
          {!full && (
            <button type="button" className="btn big pink" onClick={() => setAdding(true)}>
              ➕ Agregar personaje
            </button>
          )}
          <button type="button" className="btn big" disabled={busy || !full} onClick={() => onPick(list)}>
            Listo ✅
          </button>
        </div>
      </section>
      {adding && !full && (
        <PickerSheet label="Agregar personaje" onClose={() => setAdding(false)} title={`Elegí personajes (${list.length} de ${SIZE})`} action="Agregar a la lista" taken={list} busy={busy} onPick={add} />
      )}
    </div>
  );
}

// Una casilla: tapada, o el personaje con sus puntos.
function Slot({ entry, onClick, label }) {
  const character = entry.id ? BY_ID.get(entry.id) : null;
  if (!character) return <div className="item unknown">?</div>;
  return (
    <motion.div key={entry.points ?? 'pendiente'} className="item" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }}>
      <button type="button" className="tile" disabled={!onClick} aria-label={onClick ? `${label} a ${character.name}` : undefined} onClick={onClick}>
        <Photo character={character} />
        <Caption character={character} />
      </button>
      {entry.points && <span className="badge">{entry.points}</span>}
    </motion.div>
  );
}

// Contador para quien da las palabras: arranca en 10 y baja con cada palabra.
function Counter({ entry, rival, busy, value, onChange, onSave, onClose }) {
  const character = BY_ID.get(entry.id);
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="popup" role="dialog" aria-modal="true" aria-label={character.name} onClick={(e) => e.stopPropagation()}>
        <h2>{character.name}</h2>
        <p className="counter">{value}</p>
        <p className="hint">
          {value === 1 ? '10 palabras o más' : `${MAX + 1 - value} ${value === MAX ? 'palabra' : 'palabras'}`}
        </p>
        <div className="row">
          <button type="button" className="btn pink" disabled={value === 1} onClick={() => onChange(value - 1)}>
            Otra palabra −1
          </button>
          <button type="button" className="btn ghost" disabled={value === MAX} onClick={() => onChange(value + 1)} aria-label="Sumar un punto">
            +1
          </button>
        </div>
        <button type="button" className="btn big" disabled={busy} onClick={onSave}>
          Anotar y destapar
        </button>
        <p className="hint">{rival} lo va a ver con {value} {value === 1 ? 'punto' : 'puntos'}.</p>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </div>,
    document.body,
  );
}

const total = (list) => list.reduce((sum, e) => sum + (e.points ?? 0), 0);

export function PointsBoard({ state, send, busy }) {
  const over = state.phase === 'revealed';
  const [open, setOpen] = useState(null); // casilla de mi lista con el contador abierto
  const [counts, setCounts] = useState({});
  useCelebration(over);

  // Mis puntos salen de la lista del rival (la que yo adivino) y los suyos de la mía.
  const mine = total(state.rivalList);
  const theirs = total(state.myList);
  const value = counts[open] ?? state.myList[open]?.points ?? MAX;

  return (
    <div className="stack">
      {over && (
        <section className="panel center">
          <h2>{mine === theirs ? '¡Empate! 🤝' : mine > theirs ? '¡Ganaste! 🏆' : `Ganó ${state.rival} 🏆`}</h2>
          <p className="category">
            {state.me} {mine} — {theirs} {state.rival}
          </p>
          <NextRoundButton busy={busy} onNext={() => send({ action: 'next' })} />
        </section>
      )}

      <div className="sides">
        <section className="panel side">
          <h2>Vos adivinás: {mine} puntos</h2>
          <p className="hint">{state.rival} te dice las palabras y destapa cada uno.</p>
          <div className="list">
            {state.rivalList.map((entry, i) => (
              <Slot key={i} entry={entry} />
            ))}
          </div>
        </section>
        <section className="panel side">
          <h2>
            {state.rival} adivina: {theirs} puntos
          </h2>
          <p className="hint">{over ? 'Tu lista.' : 'Tu lista. Tocá un personaje para contar las palabras y destaparlo.'}</p>
          <div className="list">
            {state.myList.map((entry, i) => (
              <Slot key={i} entry={entry} label="Puntuar" onClick={over ? null : () => setOpen(i)} />
            ))}
          </div>
        </section>
      </div>

      {open !== null && !over && (
        <Counter
          entry={state.myList[open]}
          rival={state.rival}
          busy={busy}
          value={value}
          onChange={(next) => setCounts((all) => ({ ...all, [open]: next }))}
          onSave={() => {
            send({ action: 'score', index: open, points: value });
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
