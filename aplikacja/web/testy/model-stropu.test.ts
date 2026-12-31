import { stropHali, type Teczka } from '@strzemie/strop';
import { afterEach, expect, it, vi } from 'vitest';

import { otworzTeczke, useTeczka, zamknijTeczke, zmienTeczke } from '../src/stan/teczka.ts';
import { stanNaLiscie, useSprawdzajStrop, useSprawdzanie, type UmowaStropu } from '../src/teczka/sprawdzanie.ts';
import { numerPytania, opisStanu, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

function samaPlyta(grubosc: number): Teczka {
  const t = stropHali();
  const plyta = t.elementy.find((e) => e.rodzaj === 'plyta') ?? expect.fail('strop hali ma płytę');

  return { ...t, polaczenia: [], elementy: [{ ...plyta, plyta: { ...plyta.plyta, grubosc } }] };
}

it('strop: sprawdzanie elementu chodzi tymi samymi drogami co model', async () => {
  const { zlec, wyslane } = pracownikWTescie<UmowaStropu['pytanie'], UmowaStropu['odpowiedz']>();
  await import('../src/teczka/pracownik.ts');
  const stropy = new Map([160, 180, 200].map((grubosc, i) => [i + 1, samaPlyta(grubosc)]));

  const oceny = new Map([...stropy].map(([numer, teczka]) => {
    zlec({ co: 'policz', pytanie: { rodzaj: 'element', id: teczka.elementy[0]?.id ?? '', nrTeczki: numer, teczka } });
    const odpowiedz = wyslane.at(-1);

    return [numer, odpowiedz && 'wynik' in odpowiedz ? odpowiedz.wynik : expect.fail('pracownik nie odpowiedział')] as const;
  }));

  const watki = reczneWatki<UmowaStropu['pytanie'], UmowaStropu['odpowiedz']>();
  const numer = ({ teczka }: UmowaStropu['pytanie']): number => numerPytania(stropy, teczka);

  await przejdzDrogi('strop', (): Swiat => {
    useSprawdzanie.setState({ oceny: new Map(), nieudane: new Map(), dobiera: false, nieDobrano: null });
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
      PrzychodziCalosc: () => naEkranie(() => watki.liczacy().oddaj((p) => pytanieNr(oceny, numer(p)))),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => {
        const { teczka } = useTeczka.getState();
        const [plyta] = teczka?.elementy ?? [];
        const stan = teczka && plyta ? stanNaLiscie(teczka, useSprawdzanie.getState(), plyta.id).stan : 'nieaktualny';

        if (teczka && stan !== 'nieaktualny') zdanie = `${stan === 'nieudany' ? 'nieudane' : 'liczba'} ${numerPytania(stropy, teczka)}`;
        else if (zdanie.startsWith('nieudane')) zdanie = 'liczy';

        return opisStanu(pytanie, zdanie, watki.czekaja().map(numer).join(', '));
      },
      posprzataj: () => {
        strona.odmontuj();
        zamknijTeczke();

        while (watki.czekaja().length > 0) watki.liczacy().oddaj(() => ({ rodzaj: 'element', ocena: null }));
      },
    };
  });
});
