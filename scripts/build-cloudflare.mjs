// Exporta la página estática para el Worker (queda en out/)
import { execSync } from 'node:child_process';
execSync('npx next build', { stdio: 'inherit', env: { ...process.env, DESTINO: 'cloudflare' } });
