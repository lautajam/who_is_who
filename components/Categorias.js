'use client';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { PickerSheet } from './Picker';
import { drawCategories } from '../lib/categories';
import { TRIES, WILDCARD } from '../lib/game';
import { BY_ID, Caption, NextRoundButton, Photo, useCelebration } from './Card';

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

// Los intentos gastados se van tachando.
function Tries({ fails, won }) {
  return (
    <p className="tries" aria-label={won ? 'Adivinó' : `Quedan ${TRIES - fails} de ${TRIES} intentos`}>
      {Array.from({ length: TRIES }, (_, i) => (
        <span key={i} className={i < fails ? 'used' : ''}>
          {i < fails ? '✕' : i + 1}
        </span>
      ))}
      {won ? <b>¡Adivinó! ✅</b> : fails === TRIES ? <b>Sin intentos</b> : null}
    </p>
  );
}

// Lo que marca el rival. Pide un segundo toque para no tachar sin querer.
function Judge({ tries, busy, onJudge }) {
  const [asking, setAsking] = useState(null);
  useEffect(() => {
    setAsking(null);
  }, [tries.fails]);
  useEffect(() => {
    if (asking === null) return;
    const timer = setTimeout(() => setAsking(null), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  const button = (hit, label, style) => (
    <button type="button" className={style} disabled={busy} onClick={() => (asking === hit ? onJudge(hit) : setAsking(hit))}>
      {asking === hit ? '¿Seguro? Tocá de nuevo' : label}
    </button>
  );
  return (
    <div className="toolbar">
      {button(false, '❌ Falló', 'btn no')}
      {button(true, '✅ ¡Acertó!', 'btn')}
    </div>
  );
}

export function CategoryBoard({ state, send, busy }) {
  const over = state.phase === 'revealed';
  const uncovered = Boolean(state.rivalPick); // ya no adivino más: se ve mi categoría
  const { myTries, rivalTries } = state;
  const lost = myTries.fails === TRIES;
  const [adding, setAdding] = useState(false);
  useCelebration(myTries.won);

  const add = (id, fits = true) => {
    send({ action: 'add', id, fits });
    setAdding(false);
  };

  return (
    <div className="stack cats">
      {over && <p className="notice">{myTries.won ? '¡Ganaste! 🏆' : rivalTries.won ? `Ganó ${state.rival} 🏆` : 'Nadie adivinó 🤷'}</p>}
      {!over && rivalTries.fails === TRIES && <p className="notice">{state.rival} se quedó sin intentos. ¡Seguí vos!</p>}
      {!over && lost && <p className="notice">Perdiste: te quedaste sin intentos. {state.rival} sigue jugando.</p>}

      <div className="toolbar">
        {over && <NextRoundButton busy={busy} onNext={() => send({ action: 'next' })} />}
        {!uncovered && (
          <>
            <button type="button" className="btn big pink" onClick={() => setAdding(true)}>
              ➕ Agregar personaje
            </button>
          </>
        )}
      </div>

      <div className="sides">
        <section className="panel side">
          <h2>Tu categoría</h2>
          <p className="category">{state.rivalPick ?? '???'}</p>
          <Tries {...myTries} />
          <Lists yes={state.myList} no={state.myOut} onRemove={over ? null : (id) => send({ action: 'remove', id })} />
        </section>
        <section className="panel side">
          <h2>La de {state.rival}</h2>
          <p className="category">{state.myPick}</p>
          <Tries {...rivalTries} />
          {!over && !state.rivalRevealed && <Judge tries={rivalTries} busy={busy} onJudge={(hit) => send({ action: 'judge', hit, fails: rivalTries.fails })} />}
          <Lists yes={state.rivalList} no={state.rivalOut} />
        </section>
      </div>

      {adding && !uncovered && (
        <PickerSheet label="Agregar personaje" onClose={() => setAdding(false)} title="¿Por quién preguntaste?" action="✅ Entra" taken={[...state.myList, ...state.myOut]} withRandom={false} busy={busy} onPick={(id) => add(id)} onReject={(id) => add(id, false)} onWildcard={(name) => add(WILDCARD + name)} />
      )}
    </div>
  );
}
