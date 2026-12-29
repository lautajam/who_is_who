import { handlers } from '../../../lib/api.js';
import * as store from '../../../lib/store.js';

export const dynamic = 'force-dynamic';

export const { GET, POST } = handlers(store);
