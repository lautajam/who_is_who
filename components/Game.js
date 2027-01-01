'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import Picker from './Picker';
import { CategoryBoard, CategoryForm } from './Categorias';
import { ListPicker, PointsBoard } from './Puntos';
import { DialBoard } from './Aguja';
import { TeamsBoard } from './Equipos';
import { CHARACTERS, NextRoundButton, Photo, RevealButton, SecretCard, Tile, useCelebration } from './Card';

const POLL_MS = 1500;
const LIVE_MS = 350; // mientras miro cómo el otro mueve la aguja
const MODES = {
  clasico: { icon: '🕵️', name: '¿Quién es Quién?', help: 'El de siempre: elegís tu personaje secreto y adivinás el de tu rival preguntando por sí o no, con un tablero de 24.' },
  quiensoy: { icon: '🤔', name: '¿Quién soy?', help: 'Sin tablero: vos elegís el personaje de tu rival y tu rival el tuyo. Cada uno tiene que adivinar quién es.' },
  categorias: { icon: '🏷️', name: 'Categorías', help: 'Le ponés una categoría a tu rival (“pelo rosa”) y tu rival a vos. Preguntá por personajes, anotá los que entran y adiviná la tuya.' },
  puntos: { icon: '🔟', name: 'Puntos', help: 'Cada uno elige 10 personajes y da pistas para que el otro los adivine. Cuantas menos pistas, más puntos.' },
  aguja: { icon: '🎯', name: 'La Aguja', help: 'Sale una escala (burro ↔ genio) y una zona secreta. Escribís una pista y tu rival mueve la aguja hasta donde cree que está.' },
  equipos: { icon: '⚔️', name: 'Equipos', help: 'Por turnos sale un personaje al azar para cada uno. Con los dos equipos armados, discuten y votan cuál gana.' },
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
  const [switching, setSwitching] = useState(false);
  const version = useRef(0);
  const live = useRef(false);
  live.current = state?.dial?.step === 'guess' && state.dial.giver;

  const apply = useCallback((next) => {
    // Una respuesta vieja que llega tarde no tiene que pisar a una más nueva.
    if (next.v < version.current) return;
    version.current = next.v;
    setState(next);
  }, []);

  const leave = useCallback(() => {
    sessionStorage.removeItem(SESSION);
    version.current = 0;
    setSwitching(false);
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
      if (alive) timer = setTimeout(poll, live.current ? LIVE_MS : POLL_MS);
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
    // "quiet": avisos que van solos (la aguja en movimiento), sin bloquear botones ni mostrar errores.
    async (body, { quiet } = {}) => {
      if (!quiet) {
        setBusy(true);
        setError('');
      }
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
        if (!quiet) setError(e.message);
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [session, state?.round, apply],
  );

  const key = !state ? 'home' : state.phase === 'picking' && state.myPick ? 'ready' : state.phase === 'revealed' ? 'playing' : state.phase;

  return (
    <MotionConfig reducedMotion="user">
      <main>
        {state ? (
          <header className="topbar">
            <h1>
              <img src="/logo.svg" alt="" />
              Adivi<span>ná</span>
            </h1>
            <div className="info">
              <span className="pill">
                Sala <b>{state.code}</b>
              </span>
              <span className="pill mode-name">
                {MODES[state.mode].icon} {MODES[state.mode].name}
              </span>
              <span className="pill">
                <b>{state.me}</b> <em>vs</em> <b>{state.rival ?? '…'}</b>
              </span>
            </div>
            <nav>
              {state.rival && (
                <button type="button" className="tool" onClick={() => setSwitching(true)}>
                  🔀 Cambiar juego
                </button>
              )}
              <button type="button" className="tool exit" onClick={exit}>
                Salir
              </button>
            </nav>
          </header>
        ) : (
          <header>
            <motion.img className="logo" src="/logo.svg" alt="" initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }} whileHover={{ rotate: 12, scale: 1.15 }} />
            <motion.h1 initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring' }}>
              Adivi<span>ná</span>
            </motion.h1>
          </header>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <AnimatePresence mode="wait">
          {/* Con la ronda en la clave, al cambiar de juego la pantalla arranca de cero */}
          <motion.div key={`${key}-${state?.round}`} {...screen}>
            {!state && <Home onSend={send} busy={busy} />}
            {state?.phase === 'waiting' && <Waiting state={state} />}
            {state?.phase === 'picking' && <Picking state={state} send={send} busy={busy} />}
            {(state?.phase === 'playing' || state?.phase === 'revealed') && <Play key={state.round} state={state} send={send} busy={busy} />}
          </motion.div>
        </AnimatePresence>

        {state?.proposal && <Proposal state={state} send={send} busy={busy} />}
        {switching &&
          state &&
          createPortal(
            <div className="overlay" onClick={() => setSwitching(false)}>
              <div className="sheet" role="dialog" aria-modal="true" aria-label="Cambiar juego" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="btn ghost" onClick={() => setSwitching(false)}>
                  ✕ Cerrar
                </button>
                <div className="panel switcher">
                  <h2>¿A qué quieren jugar?</h2>
                  <p className="hint">{state.rival} tiene que aceptar. {state.mode === 'aguja' ? 'La partida y su historial se pierden.' : 'La ronda actual se pierde.'}</p>
                  <ModeSelector
                    value={state.mode}
                    onChange={(mode) => {
                      send({ action: 'propose', mode });
                      setSwitching(false);
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )}
      </main>
    </MotionConfig>
  );
}

function Proposal({ state, send, busy }) {
  const { mode, mine } = state.proposal;
  const game = `${MODES[mode].icon} ${MODES[mode].name}`;
  return (
    <div className="proposal" role="alert">
      <b>{mine ? `Le propusiste ${game} a ${state.rival}. Esperando…` : `${state.rival} quiere cambiar a ${game}`}</b>
      {mine ? (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => send({ action: 'reject' })}>
          Cancelar
        </button>
      ) : (
        <>
          <button type="button" className="btn" disabled={busy} onClick={() => send({ action: 'accept', mode })}>
            Aceptar
          </button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => send({ action: 'reject' })}>
            No, gracias
          </button>
        </>
      )}
    </div>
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
        <div className="who">
          <label htmlFor="name">Tu nombre</label>
          <div className="row">
            <input id="name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
            <motion.button type="button" className="btn ghost" whileTap={{ rotate: 180 }} onClick={() => setName(randomName())} aria-label="Generar otro nombre">
              🎲
            </motion.button>
          </div>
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

        <label className="or">O creá una sala</label>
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

const BOARDS = { categorias: CategoryBoard, puntos: PointsBoard, aguja: DialBoard, equipos: TeamsBoard };

function Play(props) {
  const Mode = BOARDS[props.state.mode] ?? Board;
  return <Mode {...props} />;
}

function Pending({ state, children }) {
  return (
    <section className="panel center">
      {children}
      <h2>Esperando a {state.rival}…</h2>
      <div className="dots">
        <i />
        <i />
        <i />
      </div>
    </section>
  );
}

function Picking({ state, send, busy }) {
  const classic = state.mode === 'clasico';
  if (state.myPick) {
    return (
      <Pending state={state}>
        {state.mode === 'categorias' ? (
          <p>
            La categoría de {state.rival}: <b>{state.myPick}</b>
          </p>
        ) : state.mode === 'puntos' ? (
          <p>Tu lista de {state.myPick.length} ya está lista ✅</p>
        ) : (
          <SecretCard id={state.myPick} label={classic ? 'Tu personaje' : `${state.rival} es…`} />
        )}
      </Pending>
    );
  }
  const pick = (id) => send({ action: 'pick', id });
  return (
    <>
      {state.rivalReady && <p className="notice">{state.rival} ya eligió. ¡Te toca!</p>}
      {state.mode === 'categorias' ? (
        <CategoryForm rival={state.rival} busy={busy} onPick={pick} storageKey={`quien-ideas-${state.code}-${state.round}`} />
      ) : state.mode === 'puntos' ? (
        <ListPicker state={state} busy={busy} onPick={pick} />
      ) : (
        <Picker key={state.mode} busy={busy} title={classic ? 'Elegí tu personaje secreto' : `Elegí quién va a ser ${state.rival}`} onPick={pick} />
      )}
    </>
  );
}

function Board({ state, send, busy }) {
  const classic = state.mode === 'clasico';
  const revealed = state.phase === 'revealed'; // terminó la ronda
  const uncovered = Boolean(state.rivalPick); // mi carta tapada ya se ve
  const storageKey = `quien-bajadas-${state.code}-${state.round}`;
  const [down, setDown] = useState(() => new Set(JSON.parse(sessionStorage.getItem(storageKey) || '[]')));

  useEffect(() => sessionStorage.setItem(storageKey, JSON.stringify([...down])), [down, storageKey]);

  useCelebration(uncovered);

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
          <NextRoundButton busy={busy} onNext={() => send({ action: 'next' })} />
        ) : uncovered ? (
          <p className="notice">Esperando a que {state.rival} adivine y revele…</p>
        ) : (
          <RevealButton busy={busy} onReveal={() => send({ action: 'reveal' })} />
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
