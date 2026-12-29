// En Vercel la API es la ruta app/api/room/route.api.js. Para Cloudflare la página se exporta
// estática y esa ruta se ignora, porque la API la atiende worker/index.js.
const cloudflare = process.env.DESTINO === 'cloudflare';

export default {
  pageExtensions: cloudflare ? ['js'] : ['js', 'api.js'],
  ...(cloudflare && { output: 'export' }),
};
