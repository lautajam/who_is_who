# ¿Quién es Quién? Cultura pop

Juego de a dos para jugar en llamada. Dos modos: **Clásico** (tablero de 24) y **¿Quién soy?** (solo las dos cartas).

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
- `@en` / `@es` (Wikipedia), `@anilist`, `@dz` (Deezer), `@tw` (Twitch), `@poke`, `@flip` (Imgflip) definen de dónde sale la foto.
- Cada línea es `Nombre visible|título o usuario en esa fuente`.

Para reemplazar una foto, pisá `public/p/<id>.webp`. Los que no consiguieron foto quedan en `data/missing.txt`.

`npm test` revisa las reglas y que haya al menos 1000 personajes.

## Sobre las fotos

Son de terceros (Wikipedia, AniList, Deezer, Twitch, Imgflip) y muchas tienen derechos de autor. Está pensado para jugar entre amigos, no para publicarlo o venderlo.
