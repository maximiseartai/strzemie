import { stropHali, type Teczka } from '@strzemie/strop';
import { afterEach, expect, it, vi } from 'vitest';

import { otworzTeczke, useTeczka, zamknijTeczke, zmienTeczke } from '../src/stan/teczka.ts';
import { dobierz, stanNaLiscie, useSprawdzajStrop, useSprawdzanie, type OdpowiedzPracownika, type ZlecenieStropu } from '../src/teczka/sprawdzanie.ts';
import { numerPytania, opisStanu, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

function samaPlyta(grubosc: number): Teczka {
  const t = stropHali();
  const plyta = t.elementy.find((e) => e.rodzaj === 'plyta') ?? expect.fail('strop hali ma płytę');

  return { ...t, polaczenia: [], elementy: [{ ...plyta, plyta: { ...plyta.plyta, grubosc } }] };
}

async function pracownikStropu(): Promise<(zlecenie: ZlecenieStropu) => OdpowiedzPracownika> {
  const wyslane: OdpowiedzPracownika[] = [];
  vi.stubGlobal('window', {});
  vi.stubGlobal('onmessage', null);
  vi.stubGlobal('postMessage', (odpowiedz: OdpowiedzPracownika) => void wyslane.push(odpowiedz));
  await import('../src/teczka/pracownik.ts');

  return (zlecenie) => {
    onmessage?.call(window, new MessageEvent('message', { data: zlecenie }));

    return wyslane.pop() ?? expect.fail('pracownik nie odpowiedział');
  };
}

it('strop: sprawdzanie i dobór chodzą tymi samymi drogami co model', async () => {
  const policz = await pracownikStropu();
  const watki = reczneWatki<ZlecenieStropu, OdpowiedzPracownika>();

  const stropy = new Map([[1, samaPlyta(160)], [2, samaPlyta(180)]]);
  const oceny = new Map([...stropy].map(([numer, teczka]) => [numer, policz({ rodzaj: 'element', nr: 0, id: teczka.elementy[0]?.id ?? '', teczka })]));

  const numeryZlecen = (): ReadonlyMap<number, number> => {
    const numery = new Map<number, number>();
    let wyslany = 0;

    for (const z of watki.wszystkie.flatMap((w) => w.dostarczone)) {
      const swoj = [...stropy].find(([, strop]) => strop === z.teczka)?.[0] ?? wyslany;

      if (z.rodzaj === 'element') wyslany = swoj;
      numery.set(z.nr, swoj);
    }

    return numery;
  };

  const zadania = (): string[] => {
    const numery = numeryZlecen();

    return watki.czekaja().map((z) => `${z.rodzaj === 'dobor' ? 'dobor' : 'liczba'} ${numery.get(z.nr)}`);
  };

  const ocen = (z: ZlecenieStropu): OdpowiedzPracownika => ({ ...pytanieNr(oceny, numeryZlecen().get(z.nr) ?? 0), nr: z.nr });

  await przejdzDrogi('strop', (): Swiat => {
    useSprawdzanie.setState({ oceny: new Map(), dobiera: false });
    const strona = zamontuj(useSprawdzajStrop);
    strona.zmien(undefined);
    let pytanie: number | null = null;
    let zdanie = 'liczy';

    return {
      Zmieniasz: (q) => naEkranie(() => {
        if (pytanie === null) otworzTeczke(pytanieNr(stropy, q));
        else zmienTeczke(() => pytanieNr(stropy, q));
        pytanie = q;
      }),
      KlikaszDobierz: () => naEkranie(() => dobierz('prety', () => undefined)),
      PrzychodziWynik: () => naEkranie(() => watki.liczacy().oddaj(ocen)),
      PrzychodziDobor: () => naEkranie(() => watki.liczacy().oddaj((z) => (z.rodzaj === 'dobor' ? { rodzaj: 'dobor', nr: z.nr, teczka: z.teczka } : expect.fail('to nie jest dobór')))),
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => {
        const { teczka } = useTeczka.getState();
        const [plyta] = teczka?.elementy ?? [];

        if (teczka && plyta && stanNaLiscie(teczka, useSprawdzanie.getState().oceny, plyta.id).stan !== 'nieaktualny') zdanie = `liczba ${numerPytania(stropy, teczka)}`;

        return opisStanu(pytanie, zdanie, zadania());
      },
      posprzataj: async () => {
        strona.odmontuj();
        zamknijTeczke();

        while (watki.czekaja().length > 0) watki.liczacy().oddaj((z) => (z.rodzaj === 'dobor' ? { rodzaj: 'dobor', nr: z.nr, teczka: z.teczka } : { rodzaj: 'element', nr: z.nr, id: z.id, ocena: null }));
      },
    };
  });
});
