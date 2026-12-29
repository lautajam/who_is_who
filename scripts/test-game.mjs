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
console.log(`OK: ${characters.length} personajes y reglas de los dos modos`);
