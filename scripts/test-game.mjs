// Pruebas de las reglas: npm test
import assert from 'node:assert/strict';
import characters from '../data/characters.json' with { type: 'json' };
import { GRACE_MS, act, createRoom, goneName, joinRoom, view } from '../lib/game.js';
import { scoreFor } from '../lib/dial.js';

assert.ok(characters.length >= 1000, `hay solo ${characters.length} personajes`);
assert.equal(new Set(characters.map((c) => c.id)).size, characters.length, 'hay ids repetidos');

const [x, y] = [characters[0].id, characters[1].id];

for (const mode of ['clasico', 'quiensoy']) {
  for (let n = 0; n < 200; n++) {
    const room = createRoom('ABCD', 'Ana', mode);
    const b = joinRoom(room, 'Beto');
    const a = room.players[0];
    assert.throws(() => joinRoom(room, 'Caro'), /llena/);

    act(room, a.token, { action: 'pick', id: x });
    assert.equal(view(room, b.token).rivalPick, null, 'no se puede filtrar el secreto');
    assert.equal(view(room, b.token).rivalReady, true);
    act(room, b.token, { action: 'pick', id: y });

    for (const [player, target, own] of [[a, y, x], [b, x, y]]) {
      const v = view(room, player.token);
      assert.equal(v.phase, 'playing');
      assert.equal(v.rivalPick, null);
      if (mode === 'quiensoy') {
        assert.equal(v.board, null, 'este modo no tiene tablero');
        continue;
      }
      assert.equal(v.board.length, 24);
      assert.equal(new Set(v.board).size, 24);
      assert.ok(v.board.includes(target), 'falta el personaje a adivinar');
      assert.ok(!v.board.includes(own), 'no tiene que aparecer el propio');
      assert.equal(v.rivalPick, null);
    }

    act(room, a.token, { action: 'reveal', round: 1 });
    assert.equal(view(room, a.token).rivalPick, y);
    if (mode === 'quiensoy') {
      // Revela uno solo: el otro sigue jugando sin ver el suyo.
      assert.equal(room.phase, 'playing');
      assert.equal(view(room, b.token).rivalPick, null);
      assert.equal(view(room, b.token).rivalRevealed, true);
      act(room, b.token, { action: 'next', round: 1 });
      assert.equal(room.phase, 'playing');
      act(room, b.token, { action: 'reveal', round: 1 });
    }
    assert.equal(room.phase, 'revealed');
    assert.equal(view(room, b.token).rivalPick, x);

    act(room, b.token, { action: 'next', round: 1 });
    assert.equal(room.phase, 'picking');
    assert.equal(room.round, 2);
    act(room, a.token, { action: 'reveal', round: 1 }); // botón atrasado: se ignora
    assert.equal(room.phase, 'picking');
    act(room, a.token, { action: 'pick', id: 'random' });
    assert.ok(room.players[0].pick);
  }
}

{
  const room = createRoom('ABCD', 'Ana');
  const b = joinRoom(room, 'Beto');
  act(room, b.token, { action: 'bye' });
  assert.equal(goneName(room), null, 'recargar no es salir');
  assert.equal(goneName(room, Date.now() + GRACE_MS + 1), 'Beto');
  act(room, b.token, { action: 'back' });
  assert.equal(goneName(room, Date.now() + GRACE_MS + 1), null);
  act(room, b.token, { action: 'leave' });
  assert.equal(goneName(room), 'Beto');
}

assert.throws(() => view(createRoom('ABCD', 'Ana'), 'token-falso'), /No sos parte/);
assert.throws(() => createRoom('ABCD', '   '), /nombre/);
// Categorías
{
  const room = createRoom('ABCD', 'Ana', 'categorias');
  const b = joinRoom(room, 'Beto');
  const a = room.players[0];
  assert.throws(() => act(room, a.token, { action: 'pick', id: '   ' }), /categoría/);
  act(room, a.token, { action: 'pick', id: '  Pelo   rosa ' });
  assert.equal(view(room, b.token).rivalPick, null);
  act(room, b.token, { action: 'pick', id: 'Rubios' });
  assert.equal(view(room, a.token).myPick, 'Pelo rosa');
  assert.equal(view(room, b.token).rivalPick, null, 'no se puede filtrar la categoría');

  act(room, a.token, { action: 'add', id: x });
  act(room, a.token, { action: 'add', id: x });
  act(room, a.token, { action: 'add', id: y });
  act(room, a.token, { action: 'remove', id: y });
  assert.deepEqual(view(room, a.token).myList, [x]);
  assert.deepEqual(view(room, b.token).rivalList, [x]);
  assert.throws(() => act(room, a.token, { action: 'add', id: 'nadie' }), /no existe/);
  act(room, a.token, { action: 'add', id: '~  Anya   Forger ' });
  act(room, a.token, { action: 'add', id: '~anya forger' });
  assert.deepEqual(view(room, b.token).rivalList, [x, '~anya forger'], 'el comodín no se repite');
  act(room, a.token, { action: 'remove', id: '~anya forger' });
  assert.deepEqual(view(room, a.token).myList, [x]);
  assert.throws(() => act(room, a.token, { action: 'add', id: '~   ' }), /nombre/);
  act(room, a.token, { action: 'add', id: y, fits: false });
  assert.deepEqual(view(room, b.token).rivalOut, [y]);
  act(room, a.token, { action: 'add', id: y });
  assert.deepEqual(view(room, a.token).myOut, [], 'no puede estar en las dos listas');
  act(room, a.token, { action: 'remove', id: y });

  act(room, a.token, { action: 'reveal' });
  assert.equal(view(room, a.token).rivalPick, null, 'en este modo no se revela a mano');

  // Beto marca los intentos de Ana.
  act(room, b.token, { action: 'judge', hit: false, fails: 0 });
  act(room, b.token, { action: 'judge', hit: false, fails: 0 }); // doble toque: se ignora
  assert.deepEqual(view(room, a.token).myTries, { fails: 1, won: false });
  act(room, b.token, { action: 'judge', hit: false, fails: 1 });
  assert.equal(view(room, a.token).rivalPick, null);
  act(room, b.token, { action: 'judge', hit: false, fails: 2 });
  assert.equal(view(room, a.token).rivalPick, 'Rubios', 'sin intentos ya la ve');
  assert.equal(room.phase, 'playing', 'el otro sigue');
  act(room, b.token, { action: 'judge', hit: true, fails: 3 });
  assert.equal(view(room, a.token).myTries.won, false, 'ya no puede adivinar');
  act(room, a.token, { action: 'judge', hit: true, fails: 0 });
  assert.equal(room.phase, 'revealed');
  assert.equal(view(room, b.token).myTries.won, true);
  act(room, a.token, { action: 'next' });
  assert.deepEqual(room.players[0].found, []);
  assert.equal(room.players[0].fails, 0);
}

// Puntos
{
  const room = createRoom('ABCD', 'Ana', 'puntos');
  const b = joinRoom(room, 'Beto');
  const a = room.players[0];
  const list = characters.slice(0, 10).map((c) => c.id);
  assert.throws(() => act(room, a.token, { action: 'pick', id: list.slice(1) }), /10/);
  assert.throws(() => act(room, a.token, { action: 'pick', id: [...list.slice(1), list[1]] }), /10/);
  act(room, a.token, { action: 'pick', id: list });
  assert.equal(view(room, b.token).rivalList, undefined);
  act(room, b.token, { action: 'pick', id: list });
  assert.ok(view(room, b.token).rivalList.every((e) => e.id === null), 'no se puede filtrar la lista');

  act(room, a.token, { action: 'score', index: 0, points: 7 });
  assert.deepEqual(view(room, b.token).rivalList[0], { id: list[0], points: 7 });
  assert.equal(view(room, b.token).rivalList[1].id, null);
  assert.throws(() => act(room, a.token, { action: 'score', index: 10, points: 5 }), /lista/);
  assert.throws(() => act(room, a.token, { action: 'score', index: 1, points: 0 }), /puntos/);
  act(room, a.token, { action: 'reveal' });
  assert.equal(view(room, a.token).rivalPick, null, 'en este modo no se revela todo de una');

  for (const p of [a, b]) list.forEach((_, index) => act(room, p.token, { action: 'score', index, points: 1 }));
  assert.equal(room.phase, 'revealed');
  act(room, a.token, { action: 'next' });
  assert.equal(room.phase, 'picking');
}

// Cambiar de juego: hace falta que acepten los dos
{
  const room = createRoom('ABCD', 'Ana', 'clasico');
  const a = room.players[0];
  assert.throws(() => act(room, a.token, { action: 'propose', mode: 'puntos' }), /rival/);
  const b = joinRoom(room, 'Beto');
  act(room, a.token, { action: 'pick', id: x });
  act(room, a.token, { action: 'propose', mode: 'puntos' });
  assert.deepEqual(view(room, b.token).proposal, { mode: 'puntos', mine: false });
  act(room, a.token, { action: 'accept', mode: 'puntos' });
  assert.equal(room.mode, 'clasico', 'no se puede aceptar la propia');
  act(room, b.token, { action: 'reject' });
  assert.equal(view(room, a.token).proposal, null);
  act(room, b.token, { action: 'accept', mode: 'puntos' });
  assert.equal(room.mode, 'clasico', 'no hay nada que aceptar');
  act(room, a.token, { action: 'propose', mode: 'categorias' });
  act(room, b.token, { action: 'accept', mode: 'categorias' });
  assert.equal(room.mode, 'categorias');
  assert.equal(room.phase, 'picking');
  assert.equal(room.round, 2);
  assert.equal(view(room, a.token).myPick, null);
  assert.throws(() => act(room, a.token, { action: 'propose', mode: 'nada' }), /no existe/);
}

// La Aguja
{
  assert.deepEqual([50, 54, 55, 62, 63].map((g) => scoreFor(50, g)), [10, 10, 5, 5, 0]);

  const room = createRoom('ABCD', 'Ana', 'aguja');
  const b = joinRoom(room, 'Beto');
  const a = room.players[0];
  assert.equal(room.phase, 'playing', 'no hay nada que elegir antes');
  const dial = (p) => view(room, p.token).dial;
  assert.equal(dial(a).giver, true);
  assert.equal(dial(b).target, null, 'no se puede filtrar la zona');

  assert.deepEqual([dial(b).left, dial(b).right], [null, null], 'las puntas no se ven antes de la pista');
  const before = dial(a).left;
  act(room, b.token, { action: 'reroll' });
  assert.equal(dial(a).left, before, 'las puntas las cambia solo quien da la pista');
  assert.throws(() => act(room, a.token, { action: 'clue', clue: 'Homero', left: ' ', right: 'Genio' }), /puntas/);
  act(room, b.token, { action: 'clue', clue: 'Homero' });
  assert.equal(dial(a).step, 'clue', 'la pista la da solo a quien le toca');

  for (let n = 0; n < 100; n++) {
    const previous = room.dial.target;
    act(room, b.token, { action: 'retarget' });
    assert.equal(room.dial.target, previous, 'la zona la mueve solo quien da la pista');
    act(room, a.token, { action: 'retarget' });
    assert.ok(Math.abs(room.dial.target - previous) > 12 && room.dial.target >= 5 && room.dial.target <= 95);
  }

  // Un turno entero: da la pista "p", adivina "q".
  const play = (p, q) => {
    act(room, p.token, { action: 'clue', clue: 'Lisa Simpson' });
    assert.equal(dial(q).target, null, 'la zona sigue tapada hasta poner la aguja');
    act(room, q.token, { action: 'guess', guess: room.dial.target });
    assert.equal(dial(q).step, 'result', 'se destapa sola');
  };

  assert.throws(() => act(room, a.token, { action: 'clue', clue: 'x', target: 101 }), /zona/);
  {
    const copy = structuredClone(room);
    act(copy, a.token, { action: 'clue', clue: 'x', target: 0 });
    assert.equal(copy.dial.target, 0, 'la zona queda donde se la puso a mano');
  }
  // Las puntas escritas a mano viajan con la pista.
  act(room, a.token, { action: 'clue', clue: 'Lisa Simpson', left: ' Burro ', right: 'Genio' });
  assert.equal(dial(b).left, 'Burro');
  act(room, a.token, { action: 'move', guess: 10 });
  assert.equal(dial(a).needle, 50, 'quien dio la pista no mueve la aguja');
  act(room, b.token, { action: 'move', guess: 30 });
  assert.equal(dial(a).needle, 30, 'se ve en vivo');
  assert.equal(dial(b).step, 'guess', 'mover no destapa');
  assert.equal(dial(b).target, null);
  act(room, b.token, { action: 'guess', guess: room.dial.target });
  assert.equal(dial(b).myScore, 10);
  assert.equal(dial(a).rivalScore, 10);
  assert.equal(dial(b).history[0].clue, 'Lisa Simpson');
  assert.equal(typeof dial(b).target, 'number');

  // Con un solo turno jugado, aceptar el final no alcanza: falta que adivine Ana.
  act(room, a.token, { action: 'end' });
  act(room, a.token, { action: 'end' });
  assert.equal(dial(b).end, 'theirs', 'no se puede aceptar la propia');
  act(room, b.token, { action: 'end' });
  assert.equal(room.phase, 'playing');
  act(room, a.token, { action: 'turn', turn: 0 });
  act(room, a.token, { action: 'turn', turn: 0 }); // segundo toque: se ignora
  assert.equal(dial(a).step, 'clue');
  assert.equal(dial(b).step, 'result', 'el otro no avanza solo');
  assert.equal(dial(b).clue, 'Lisa Simpson');
  assert.equal(typeof dial(b).target, 'number');
  act(room, b.token, { action: 'turn', turn: 0 });
  assert.equal(dial(b).step, 'clue');
  assert.deepEqual([dial(b).left, dial(b).right], ['Burro', 'Genio'], 'las puntas siguen en el turno siguiente');
  assert.equal(dial(b).giver, true);
  play(b, a);
  assert.equal(room.phase, 'revealed');
  assert.equal(dial(a).over, true);
  assert.equal(dial(a).history.length, 2);

  act(room, a.token, { action: 'next' });
  assert.deepEqual(dial(a).history, [], 'la partida nueva empieza de cero');

  // Con turnos parejos y ninguno a medias, se termina apenas aceptan.
  play(a, b);
  act(room, a.token, { action: 'turn' });
  act(room, b.token, { action: 'turn' });
  play(b, a);
  act(room, a.token, { action: 'end' });
  act(room, b.token, { action: 'end' });
  assert.equal(room.phase, 'revealed');
}

// Equipos
{
  const room = createRoom('ABCD', 'Ana', 'equipos');
  const b = joinRoom(room, 'Beto');
  const a = room.players[0];
  const game = (p) => view(room, p.token).teams;
  assert.equal(game(a).step, 'setup');
  assert.throws(() => act(room, a.token, { action: 'config', size: 4 }), /tamaño/);
  assert.throws(() => act(room, a.token, { action: 'config', category: 'Nada' }), /categoría/);
  assert.throws(() => act(room, a.token, { action: 'config', category: 'Ficción argentina', size: 7 }), /alcanzan/);
  act(room, b.token, { action: 'config', category: 'Pokémon', size: 3 });
  assert.equal(game(a).category, 'Pokémon');
  act(room, a.token, { action: 'start' });

  const [first, second] = game(a).myTurn ? [a, b] : [b, a];
  act(room, second.token, { action: 'draw' });
  assert.equal(game(second).mine.length, 0, 'no se puede sacar fuera de turno');
  act(room, first.token, { action: 'draw' });
  act(room, first.token, { action: 'draw' }); // doble toque: se ignora
  assert.equal(game(first).mine.length, 1);
  for (let i = 1; i < 6; i++) act(room, (i % 2 ? second : first).token, { action: 'draw' });
  assert.equal(game(a).step, 'vote');
  const all = [...game(a).mine, ...game(a).rival];
  assert.equal(new Set(all).size, 6, 'no se repiten personajes');
  assert.ok(all.every((id) => characters.find((c) => c.id === id).category === 'Pokémon'));

  act(room, a.token, { action: 'vote', choice: 'me' });
  assert.equal(game(b).rivalVote, null, 'el voto no se ve antes de votar');
  assert.equal(game(b).rivalVoted, true);
  act(room, b.token, { action: 'vote', choice: 'me' });
  assert.equal(room.phase, 'playing', 'no coinciden');
  assert.equal(game(b).rivalVote, 'rival');
  act(room, b.token, { action: 'vote', choice: 'rival' });
  assert.equal(room.phase, 'revealed');
  assert.deepEqual([game(a).winner, game(b).winner], ['me', 'rival']);
  act(room, b.token, { action: 'next' });
  assert.equal(game(a).step, 'setup');
  assert.deepEqual(game(a).mine, []);
}

console.log(`OK: ${characters.length} personajes y reglas de los seis modos`);
