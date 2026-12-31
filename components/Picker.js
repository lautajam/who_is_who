'use client';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CHARACTERS, Caption, Photo } from './Card';

const PAGE = 60;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CATEGORIES = ['Todos', ...new Set(CHARACTERS.map((c) => c.category))];

// Con "taken" se arma una lista: los ya elegidos quedan marcados y la ventana se cierra al elegir.
export default function Picker({ title, onPick, busy, taken, action = 'Elegir', withRandom = true, onWildcard, onReject }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState(null);

  const results = useMemo(() => {
    const q = plain(query.trim());
    return CHARACTERS.filter(
      (c) => (category === 'Todos' || c.category === category) && (!q || plain(c.name).includes(q)),
    );
  }, [query, category]);

  useEffect(() => setLimit(PAGE), [query, category]);

  // El azar sale de la categoría o búsqueda que esté puesta.
  const random = () => {
    const free = (list) => list.filter((c) => c.id !== selected?.id && !taken?.includes(c.id));
    const pool = free(results).length ? free(results) : free(CHARACTERS);
    setSelected(pool[Math.floor(Math.random() * pool.length)]);
  };

  useEffect(() => {
    const close = (e) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  return (
    <section className="panel picker">
      <h2>{title}</h2>
      <div className="row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Buscá entre ${CHARACTERS.length} personajes…`}
          aria-label="Buscar personaje"
        />
        {withRandom && (
          <motion.button type="button" className="btn pink" whileTap={{ scale: 0.92, rotate: -3 }} disabled={busy} onClick={random}>
            🎲 Al azar
          </motion.button>
        )}
      </div>
      <div className="chips">
        {CATEGORIES.map((c) => (
          <button type="button" key={c} className={c === category ? 'chip on' : 'chip'} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="catalog">
        {results.slice(0, limit).map((c) => (
          <motion.button
            type="button"
            key={c.id}
            className={selected?.id === c.id || taken?.includes(c.id) ? 'tile selected' : 'tile'}
            onClick={() => setSelected(c)}
            whileHover={{ y: -4, scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
          >
            <Photo character={c} lazy />
            <Caption character={c} />
          </motion.button>
        ))}
        {!results.length && <p className="hint">No hay nadie con ese nombre.</p>}
      </div>
      {!results.length && onWildcard && query.trim() && (
        <button type="button" className="btn" disabled={busy} onClick={() => onWildcard(query.trim().slice(0, 40))}>
          🃏 Agregar “{query.trim().slice(0, 40)}” como comodín
        </button>
      )}
      {!results.length && onWildcard && onReject && query.trim() && (
        <button type="button" className="btn no" disabled={busy} onClick={() => onReject('~' + query.trim().slice(0, 40))}>
          ❌ “{query.trim().slice(0, 40)}” no entra
        </button>
      )}
      {results.length > limit && (
        <button type="button" className="btn ghost" onClick={() => setLimit((n) => n + PAGE)}>
          Ver más ({results.length - limit})
        </button>
      )}
      {/* En el body, para que las animaciones de la pantalla no le corran la posición */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selected && (
              <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelected(null)}>
                <motion.div
                  className="popup"
                  role="dialog"
                  aria-modal="true"
                  aria-label={selected.name}
                  initial={{ scale: 0.5, y: 80 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.7, y: 40 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <motion.div key={selected.id} className="popup-card" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }}>
                    <Photo character={selected} />
                    <Caption character={selected} />
                  </motion.div>
                  <button
                    type="button"
                    className="btn big"
                    autoFocus
                    disabled={busy || taken?.includes(selected.id)}
                    onClick={() => {
                      onPick(selected.id);
                      if (taken) setSelected(null);
                    }}
                  >
                    {taken?.includes(selected.id) ? 'Ya está en tu lista' : action}
                  </button>
                  {onReject && !taken?.includes(selected.id) && (
                    <button
                      type="button"
                      className="btn big no"
                      disabled={busy}
                      onClick={() => {
                        onReject(selected.id);
                        setSelected(null);
                      }}
                    >
                      ❌ No entra
                    </button>
                  )}
                  <div className="row">
                    {withRandom && (
                      <button type="button" className="btn pink" onClick={random}>
                        🎲 Otro
                      </button>
                    )}
                    <button type="button" className="btn ghost" onClick={() => setSelected(null)}>
                      Cancelar
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </section>
  );
}

// El catálogo en una ventana emergente. En el body, para que las animaciones no le corran la posición.
export function PickerSheet({ label, onClose, ...picker }) {
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn ghost" onClick={onClose}>
          ✕ Cerrar
        </button>
        <Picker {...picker} />
      </div>
    </div>,
    document.body,
  );
}
