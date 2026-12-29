'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import Picker from './Picker';
import { CHARACTERS, Photo, SecretCard, Tile } from './Card';

const POLL_MS = 1500;
const MODES = {
  clasico: { icon: '🕵️', name: 'Clásico', help: 'El de siempre: elegís tu personaje secreto y adivinás el de tu rival preguntando por sí o no, con un tablero de 24.' },
  quiensoy: { icon: '🤔', name: '¿Quién soy?', help: 'Sin tablero: vos elegís el personaje de tu rival y tu rival el tuyo. Cada uno tiene que adivinar quién es.' },
};
const NAMES_A = ['Capibara', 'Mate', 'Alfajor', 'Carpincho', 'Choripán', 'Michi', 'Fernet', 'Ñandú'];
const NAMES_B = ['Picante', 'Místico', 'Turbo', 'Sigma', 'Feroz', 'Cósmico', 'Fachero', 'God'];
const any = (list) => list[Math.floor(Math.random() * list.length)];
const randomName = () => `${any(NAMES_A)} ${any(NAMES_B)}`;

const screen = {
  initial: { opacity: 0, y: 30, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -30, scale: 0.97 },
  transition: { duration: 0.3 },
};

// La sesión va en sessionStorage: aguanta recargas y permite probar con dos pestañas.
const SESSION = 'quien-sesion';

async function api(url, token, body) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-token': token ?? '', 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({ error: 'El servidor no respondió' }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

export default function Game() {
  const [session, setSession] = useState(null);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const version = useRef(0);

  const apply = useCallback((next) => {
    // Una respuesta vieja que llega tarde no tiene que pisar a una más nueva.
    if (next.v < version.current) return;
    version.current = next.v;
    setState(next);
  }, []);

  const leave = useCallback(() => {
    sessionStorage.removeItem(SESSION);
    version.current = 0;
    setSession(null);
    setState(null);
    window.history.replaceState(null, '', '/');
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION);
    if (saved) setSession(JSON.parse(saved));
  }, []);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    let timer;
    const poll = async () => {
      try {
        if (!document.hidden) {
          const data = await api(`/api/room?code=${session.code}&v=${version.current}`, session.token);
          if (alive && data.state) apply(data.state);
          if (alive) setError('');
        }
      } catch (e) {
        if (!alive) return;
        setError(e.message);
        if ([403, 404, 410].includes(e.status)) return leave();
      }
      if (alive) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [session, apply, leave]);

  // Si se cierra la pestaña, avisa para que la sala se cierre también para el otro.
  useEffect(() => {
    if (!session) return;
    const bye = () =>
      fetch('/api/room', { method: 'POST', keepalive: true, body: JSON.stringify({ action: 'bye', ...session }) });
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [session]);

  const exit = () => {
    api('/api/room', session?.token, { action: 'leave', code: session?.code }).catch(() => {});
    setError('');
    leave();
  };

  const send = useCallback(
    async (body) => {
      setBusy(true);
      setError('');
      try {
        const data = await api('/api/room', session?.token, { code: session?.code, round: state?.round, ...body });
        if (data.token) {
          const next = { token: data.token, code: data.state.code };
          sessionStorage.setItem(SESSION, JSON.stringify(next));
          version.current = 0;
          setSession(next);
          window.history.replaceState(null, '', `?sala=${next.code}`);
        }
        apply(data.state);
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    },
    [session, state?.round, apply],
  );

  const key = !state ? 'home' : state.phase === 'picking' && state.myPick ? 'ready' : state.phase === 'revealed' ? 'playing' : state.phase;

  return (
    <MotionConfig reducedMotion="user">
      <main>
        <header>
          <motion.img className="logo" src="/logo.svg" alt="" initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }} whileHover={{ rotate: 12, scale: 1.15 }} />
          <motion.h1 initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring' }}>
            ¿Quién es <span>Quién</span>?
          </motion.h1>
          {state && (
            <div className="bar">
              <b>Sala {state.code}</b>
              <span>
                {MODES[state.mode].icon} {MODES[state.mode].name}
              </span>
              <span>
                {state.me} vs {state.rival ?? '…'}
              </span>
              <button type="button" className="link" onClick={exit}>
                Salir
              </button>
            </div>
          )}
        </header>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <AnimatePresence mode="wait">
          <motion.div key={key} {...screen}>
            {!state && <Home onSend={send} busy={busy} />}
            {state?.phase === 'waiting' && <Waiting state={state} />}
            {state?.phase === 'picking' && <Picking state={state} send={send} busy={busy} />}
            {(state?.phase === 'playing' || state?.phase === 'revealed') && <Board key={state.round} state={state} send={send} busy={busy} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}

function ModeSelector({ value, onChange }) {
  return (
    <div className="modes">
      {Object.entries(MODES).map(([id, mode]) => (
        <motion.button
          type="button"
          key={id}
          className={id === value ? 'mode on' : 'mode'}
          aria-pressed={id === value}
          onClick={() => id !== value && onChange(id)}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
        >
          <b>
            {mode.icon} {mode.name}
          </b>
          <span>{mode.help}</span>
        </motion.button>
      ))}
    </div>
  );
}

function Home({ onSend, busy }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState('clasico');
  const [marquee, setMarquee] = useState([]);

  useEffect(() => {
    setName(localStorage.getItem('quien-nombre') || randomName());
    setCode(new URLSearchParams(location.search).get('sala')?.toUpperCase().slice(0, 4) || '');
    setMarquee(Array.from({ length: 14 }, () => any(CHARACTERS)));
  }, []);

  const go = (body) => {
    localStorage.setItem('quien-nombre', name);
    onSend({ name, ...body });
  };

  return (
    <>
      <section className="panel home">
        <label htmlFor="name">Tu nombre</label>
        <div className="row">
          <input id="name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
          <motion.button type="button" className="btn ghost" whileTap={{ rotate: 180 }} onClick={() => setName(randomName())} aria-label="Generar otro nombre">
            🎲
          </motion.button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            go({ action: 'join', code });
          }}
        >
          <label htmlFor="code">¿Te pasaron un código?</label>
          <div className="row">
            <input id="code" className="code" value={code} maxLength={4} placeholder="ABCD" onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="submit" className="btn pink" disabled={busy || code.length !== 4 || !name.trim()}>
              Entrar
            </button>
          </div>
        </form>

        <label>O creá una sala</label>
        <ModeSelector value={mode} onChange={setMode} />
        <motion.button type="button" className="btn big" whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} disabled={busy || !name.trim()} onClick={() => go({ action: 'create', mode })}>
          Crear sala
        </motion.button>
      </section>

      <div className="marquee" aria-hidden="true">
        {/* La lista va dos veces para que la vuelta no se note */}
        <div>
          {[...marquee, ...marquee].map((c, i) => (
            <Photo key={i} character={c} />
          ))}
        </div>
      </div>
    </>
  );
}

function Waiting({ state }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(state.code);
    setCopied(true);
  };
  return (
    <section className="panel center">
      <h2>Pasale este código a tu rival</h2>
      <div className="bigcode">
        {[...state.code].map((letter, i) => (
          <motion.span key={i} animate={{ y: [0, -14, 0] }} transition={{ repeat: Infinity, duration: 1.4, delay: i * 0.15 }}>
            {letter}
          </motion.span>
        ))}
      </div>
      <button type="button" className="btn" onClick={copy}>
        {copied ? '¡Código copiado! ✅' : 'Copiar código'}
      </button>
      <p className="hint">Esperando que entre…</p>
    </section>
  );
}

function Picking({ state, send, busy }) {
  const classic = state.mode === 'clasico';
  if (state.myPick) {
    return (
      <section className="panel center">
        <SecretCard id={state.myPick} label={classic ? 'Tu personaje' : `${state.rival} es…`} />
        <h2>Esperando a {state.rival}…</h2>
        <div className="dots">
          <i />
          <i />
          <i />
        </div>
      </section>
    );
  }
  return (
    <>
      <ModeSelector value={state.mode} onChange={(mode) => send({ action: 'mode', mode })} />
      {state.rivalReady && <p className="notice">{state.rival} ya eligió. ¡Te toca!</p>}
      <Picker
        key={state.mode}
        busy={busy}
        title={classic ? 'Elegí tu personaje secreto' : `Elegí quién va a ser ${state.rival}`}
        onPick={(id) => send({ action: 'pick', id })}
      />
    </>
  );
}

function Board({ state, send, busy }) {
  const classic = state.mode === 'clasico';
  const revealed = state.phase === 'revealed'; // terminó la ronda
  const uncovered = Boolean(state.rivalPick); // mi carta tapada ya se ve
  const storageKey = `quien-bajadas-${state.code}-${state.round}`;
  const [down, setDown] = useState(() => new Set(JSON.parse(sessionStorage.getItem(storageKey) || '[]')));
  const [asking, setAsking] = useState(false);

  useEffect(() => sessionStorage.setItem(storageKey, JSON.stringify([...down])), [down, storageKey]);

  useEffect(() => {
    if (!uncovered) return;
    const burst = (x) => confetti({ particleCount: 110, spread: 75, origin: { x, y: 0.7 }, disableForReducedMotion: true });
    burst(0.2);
    const timer = setTimeout(() => burst(0.8), 250);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => clearTimeout(timer);
  }, [uncovered]);

  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);

  const toggle = (id) =>
    setDown((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // Clásico: tu carta es la que elegiste y la del rival está tapada.
  // ¿Quién soy?: ves la carta que le pusiste a tu rival y la tuya está tapada.
  const cards = classic
    ? [
        { label: 'Tu personaje', id: state.myPick },
        { label: `El de ${state.rival}`, id: state.rivalPick, hiddenText: '¡Adivinalo!' },
      ]
    : [
        { label: `${state.rival} es…`, id: state.myPick },
        { label: 'Vos sos…', id: state.rivalPick, hiddenText: '¡Adiviná quién sos!' },
      ];

  return (
    <div className={classic ? 'play classic' : 'play'}>
      <aside>
      <div className="secrets">
        {cards.map((card) => (
          <SecretCard key={card.label} {...card} />
        ))}
      </div>

      {!revealed && state.rivalRevealed && <p className="notice">{state.rival} ya reveló. ¡Seguí hasta adivinar el tuyo!</p>}

      <div className="actions">
        {revealed ? (
          <motion.button type="button" className="btn big" initial={{ scale: 0 }} animate={{ scale: 1 }} disabled={busy} onClick={() => send({ action: 'next' })}>
            Jugar otra ronda 🔁
          </motion.button>
        ) : uncovered ? (
          <p className="notice">Esperando a que {state.rival} adivine y revele…</p>
        ) : (
          <motion.button
            type="button"
            className={asking ? 'btn big pink' : 'btn big'}
            animate={asking ? { rotate: [0, -3, 3, -3, 3, 0] } : { rotate: 0 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.93 }}
            disabled={busy}
            onClick={() => (asking ? send({ action: 'reveal' }) : setAsking(true))}
          >
            {asking ? '¿Seguro? Tocá de nuevo' : '👀 Revelar'}
          </motion.button>
        )}
      </div>
      </aside>

      <div className="board">
        {state.board?.map((id, i) => (
          <Tile key={id} id={id} index={i} down={down.has(id)} onToggle={() => toggle(id)} />
        ))}
      </div>
    </div>
  );
}
