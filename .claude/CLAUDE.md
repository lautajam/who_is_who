@../AGENTS.md

# Adiviná (quien-es-quien)

Juego web de a dos sobre cultura pop, para jugar en llamada. Next.js + React, sin TypeScript. La interfaz y los comentarios van en español rioplatense (voseo). El `README.md` explica el despliegue y cómo agregar personajes.

## Comandos

- `npm run dev`: http://localhost:3000 (probar con dos pestañas; no hace falta base de datos).
- `npm test`: reglas del juego y catálogo (`scripts/test-game.mjs`).
- `npm run fotos`: regenera personajes y fotos desde `data/lists/`.
- `npm run deploy`: publica en Cloudflare. Solo si se pide.

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `lib/game.js` | Reglas puras: modos, jugadas (`act`) y lo que ve cada jugador (`view`) |
| `lib/dial.js`, `lib/scales.js` | Reglas y escalas del modo `aguja` |
| `lib/teams.js` | Reglas del modo `equipos` |
| `lib/api.js` | GET/POST de las salas, común a Vercel y Cloudflare |
| `lib/store.js` | Salas en Upstash Redis o en memoria (Vercel y local) |
| `worker/index.js` | API en Cloudflare (Durable Object) |
| `app/api/room/route.api.js` | API en Vercel |
| `components/Game.js` | Inicio, sala, selector de modos, polling y tablero de `clasico` y `quiensoy` |
| `components/Categorias.js`, `components/Puntos.js`, `components/Aguja.js`, `components/Equipos.js` | Pantallas de esos modos |
| `components/Card.js`, `components/Picker.js` | Cartas, fotos y selector de personajes |
| `lib/categories.js` | Ideas para el modo Categorías |
| `data/characters.json`, `public/p/` | Catálogo y fotos (generados; no leerlos enteros) |
| `app/globals.css` | Estilos |

## Agregar un modo de juego

1. `lib/game.js`: sumarlo a `MODES` y manejar su elección, jugadas y vista.
2. `components/Game.js`: sumarlo a `MODES` (icono, nombre, ayuda) y a `BOARDS`; revisar `Picking`.
3. Su pantalla en un componente nuevo dentro de `components/`.
4. `scripts/test-game.mjs`: probar sus reglas, en especial que `view` no filtre secretos antes de tiempo.
5. `README.md`: describirlo.
