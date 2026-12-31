import { afterAll, describe, it } from 'vitest';

import { posprzataj, probneRepo } from './proba-repo.ts';

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, noEmit: true, types: [], module: 'ESNext' }, include: ['src'] });

const DOBRY = 'export const a: number = 1;\n';

afterAll(posprzataj);

describe.concurrent('kontrola typów obejmuje całe repo', () => {
  it('plik poza każdym tsconfig.json jest błędem z nazwą pliku', async ({ expect }) => {
    const repo = await probneRepo({ 'pakiety/a/tsconfig.json': TSCONFIG, 'pakiety/a/src/a.ts': DOBRY });

    expect(await repo.typy()).toMatchObject({ kod: 0 });
    await repo.zapisz({ 'pakiety/a/testy/a.test.ts': "export const a: number = 'napis';\n" });

    const { kod, wyjscie } = await repo.typy();

    expect(wyjscie).toContain('pakiety/a/testy/a.test.ts: poza kontrolą typów');
    expect(kod).toBe(1);
  });

  it('błąd typu podaje plik i wiersz', async ({ expect }) => {
    const repo = await probneRepo({ 'pakiety/a/tsconfig.json': TSCONFIG, 'pakiety/a/src/a.ts': "export const a: number = 'napis';\n" });

    const { kod, wyjscie } = await repo.typy();

    expect(wyjscie).toContain('pakiety/a/src/a.ts(1,14): error TS2322');
    expect(kod).toBe(1);
  });

  it('pakiet z własnymi zależnościami, których nie ma, to błąd, a w hooku tylko uwaga', async ({ expect }) => {
    const repo = await probneRepo({ 'aplikacja/b/tsconfig.json': TSCONFIG, 'aplikacja/b/package-lock.json': '{}', 'aplikacja/b/src/b.ts': DOBRY });

    const { kod, wyjscie } = await repo.typy();

    expect(wyjscie).toContain('npm ci --prefix aplikacja/b');
    expect(kod).toBe(1);
    expect(await repo.typy('--pomin-bez-zaleznosci')).toMatchObject({ kod: 0 });
  });
});
