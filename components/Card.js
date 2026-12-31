'use client';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import characters from '../data/characters.json';

export const CHARACTERS = characters;
export const BY_ID = new Map(characters.map((c) => [c.id, c]));

export function Photo({ character, lazy }) {
  return (
    <img
      className={character.contain ? 'photo contain' : 'photo'}
      src={`/p/${character.id}.webp`}
      alt={character.name}
      loading={lazy ? 'lazy' : undefined}
      draggable={false}
    />
  );
}

// Nombre del personaje con su categoría abajo.
export function Caption({ character }) {
  return (
    <span className="name">
      {character.name}
      <small>{character.category}</small>
    </span>
  );
}

// Casilla del tablero: se reparte dándose vuelta y se "baja" al tocarla, como las del juego de mesa.
export function Tile({ id, index, down, onToggle }) {
  const character = BY_ID.get(id);
  if (!character) return null;
  return (
    <motion.div
      className="slot"
      initial={{ opacity: 0, y: -60, rotateY: 180, scale: 0.6 }}
      animate={{ opacity: 1, y: 0, rotateY: 0, scale: 1 }}
      transition={{ delay: index * 0.045, type: 'spring', stiffness: 180, damping: 18 }}
    >
      <motion.button
        type="button"
        className={down ? 'tile down' : 'tile'}
        aria-pressed={down}
        aria-label={`${down ? 'Levantar' : 'Bajar'} a ${character.name}`}
        onClick={onToggle}
        animate={{ rotateX: down ? -68 : 0 }}
        whileHover={{ y: -6, scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      >
        <Photo character={character} />
        <Caption character={character} />
      </motion.button>
    </motion.div>
  );
}

// Festejo cuando "active" pasa a ser verdadero.
export function useCelebration(active) {
  useEffect(() => {
    if (!active) return;
    const burst = (x) => confetti({ particleCount: 110, spread: 75, origin: { x, y: 0.7 }, disableForReducedMotion: true });
    burst(0.2);
    const timer = setTimeout(() => burst(0.8), 250);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => clearTimeout(timer);
  }, [active]);
}

// Botón que pide un segundo toque, para no revelar sin querer.
export function RevealButton({ onReveal, busy }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <motion.button
      type="button"
      className={asking ? 'btn big pink' : 'btn big'}
      animate={asking ? { rotate: [0, -3, 3, -3, 3, 0] } : { rotate: 0 }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.93 }}
      disabled={busy}
      onClick={() => (asking ? onReveal() : setAsking(true))}
    >
      {asking ? '¿Seguro? Tocá de nuevo' : '👀 Revelar'}
    </motion.button>
  );
}

export function NextRoundButton({ onNext, busy }) {
  return (
    <motion.button type="button" className="btn big" initial={{ scale: 0 }} animate={{ scale: 1 }} disabled={busy} onClick={onNext}>
      Jugar otra ronda 🔁
    </motion.button>
  );
}

// Carta grande de dos caras: muestra "?" hasta que hay un personaje para revelar.
export function SecretCard({ id, label, hiddenText }) {
  const character = id ? BY_ID.get(id) : null;
  return (
    <figure className="secret">
      <figcaption>{label}</figcaption>
      <motion.div
        className="flipper"
        initial={{ rotateY: 180 }}
        animate={{ rotateY: character ? 0 : 180 }}
        transition={{ type: 'spring', stiffness: 90, damping: 13 }}
      >
        <div className="face front">
          {character && (
            <>
              <Photo character={character} />
              <Caption character={character} />
            </>
          )}
        </div>
        <div className="face back">
          <motion.b animate={{ rotate: [-8, 8, -8], scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 2.4 }}>
            ?
          </motion.b>
          <span>{hiddenText}</span>
        </div>
      </motion.div>
    </figure>
  );
}
