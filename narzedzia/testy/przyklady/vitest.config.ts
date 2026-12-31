import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['narzedzia/testy/przyklady/dlugie-testy.ts'], environment: 'node' } });
