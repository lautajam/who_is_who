# Adiviná · Juegos de cultura pop

Juego de a dos para jugar en llamada. Seis modos:

- **¿Quién es Quién?:** el clásico, con tablero de 24.
- **¿Quién soy?:** solo las dos cartas.
- **Categorías:** cada uno le pone una categoría al otro (“pelo rosa”), pregunta por personajes y anota los que entran hasta adivinarla. Hay 3 intentos, que marca el otro: gana el primero que acierta, y quien los gasta pierde mientras su rival sigue.
- **Puntos:** cada uno elige 10 personajes y da pistas para que el otro los adivine. La primera pista vale 10 puntos y cada una más resta 1, hasta un mínimo de 1.
- **Equipos:** eligen categoría (o todo el catálogo) y cuántos por equipo (3, 5, 7 u 11). Por turnos cada uno saca un personaje al azar y, con los dos equipos armados, votan quién ganó.
- **La Aguja:** sale una escala (“burro ↔ genio”) y una zona secreta. Uno escribe una pista (un personaje, una comida, lo que sea) y el otro mueve la aguja: 10 puntos en azul, 5 en rojo y 0 afuera. Quien dio la pista ve en vivo cómo se mueve la aguja, y al confirmarla se destapa sola. El rival ve “?????” en las puntas hasta que está la pista. Quien da la pista puede arrastrar la zona con el mouse o el dedo (o moverla al azar) y cambiar las puntas, que se mantienen de un turno a otro (las de la lista están en `lib/scales.js`), cada uno pasa de turno cuando quiere, queda un historial y la partida termina cuando los dos aceptan, con la misma cantidad de turnos para cada uno.

## Probarlo en tu compu

```bash
npm install
npm run dev
```

Abrí http://localhost:3000 en dos pestañas. Acá no hace falta base de datos.

## Subirlo a Vercel

1. Subí la carpeta a un repo de GitHub e importalo en https://vercel.com/new (o corré `npx vercel`).
2. En el proyecto, entrá a **Storage → Create Database → Upstash (Redis)**, elegí el plan gratis y conectalo al proyecto.
3. Hacé **Redeploy** para que tome las variables de entorno.

Sin el paso 2 la app carga, pero al crear una sala avisa que falta la base.

## Subirlo a Cloudflare

```bash
npx wrangler login   # una sola vez
npm run deploy
```

No hace falta crear ninguna base: las salas viven en un Durable Object (`worker/index.js`).

## Agregar o cambiar personajes

Editá los archivos de `data/lists/` y corré `npm run fotos`.

- `#Nombre` define la categoría.
- `@en` / `@es` (Wikipedia), `@anilist`, `@dz` (Deezer), `@tw` (Twitch), `@poke`, `@flip` (Imgflip), `@url` (dirección directa de la imagen) definen de dónde sale la foto.
- Cada línea es `Nombre visible|título o usuario en esa fuente`.

Para reemplazar una foto, pisá `public/p/<id>.webp`. Los que no consiguieron foto quedan en `data/missing.txt`.

`npm test` revisa las reglas y que haya al menos 1000 personajes.

## Sobre las fotos

Son de terceros (Wikipedia, AniList, Deezer, Twitch, Imgflip, TVmaze, superhero-api) y muchas tienen derechos de autor. Está pensado para jugar entre amigos, no para publicarlo o venderlo.
