// Pruebas de las reglas: npm test
import assert from 'node:assert/strict';
import characters from '../data/characters.json' with { type: 'json' };
import { GRACE_MS, act, createRoom, goneName, joinRoom, view } from '../lib/game.js';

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
  assert.equal(view(room, a.token).rivalPick, 'Rubios');
  assert.equal(room.phase, 'playing');
  act(room, b.token, { action: 'reveal' });
  assert.equal(room.phase, 'revealed');
  act(room, a.token, { action: 'next' });
  assert.deepEqual(room.players[0].found, []);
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

console.log(`OK: ${characters.length} personajes y reglas de los cuatro modos`);
