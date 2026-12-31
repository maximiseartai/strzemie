import {
  gdzieZnikajaLiniowe,
  odczytajWielomian,
  OSIE,
  OSIE_SKLADOWEJ,
  pochodnaWielomianu,
  SKLADOWE,
  type MiejsceBezOdksztalcen,
  type PoleTensora,
  type PoleWektora,
  type RownanieRownowagi,
  type Skladowa,
  type Tensor,
  type Wielomian,
} from '@strzemie/silnik';
import { tex4 } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from '../przemieszczenia/Krok.tsx';
import { Szeroki } from '../przemieszczenia/KrokiMacierzy.tsx';
import { W4 } from '../przemieszczenia/liczby.ts';
import type { StanTensora, TrzyZapisy } from './stan.ts';
import { macierzWpisow, tensorTex, wielomianTex } from './zapis.ts';
import { wymagane } from '@strzemie/silnik/krotki';

function odczytany(zapis: string): Wielomian | null {
  const wynik = odczytajWielomian(zapis);

  return wynik.ok ? wynik.wielomian : null;
}

export function odczytanyWektor(zapisy: TrzyZapisy): PoleWektora | null {
  const [a, b, c] = zapisy.map(odczytany);

  return a && b && c ? [a, b, c] : null;
}

export function odczytanyTensor(zapisy: StanTensora['poleNaprezen']): PoleTensora | null {
  const pole: Partial<Record<Skladowa, Wielomian>> = {};

  for (const s of SKLADOWE) {
    const w = odczytany(zapisy[s]);

    if (!w) return null;

    pole[s] = w;
  }

  return { 11: wymagane(pole['11'], 'pole'), 22: wymagane(pole['22'], 'pole'), 33: wymagane(pole['33'], 'pole'), 12: wymagane(pole['12'], 'pole'), 13: wymagane(pole['13'], 'pole'), 23: wymagane(pole['23'], 'pole') };
}

function miejsceSlowami(m: MiejsceBezOdksztalcen): string {
  if (m.gdzie === 'punkt') return `Wszystkie trzy odkształcenia liniowe znikają w punkcie (${m.punkt.map((v) => W4(v)).join('; ')}).`;

  if (m.gdzie === 'wszędzie') return 'Odkształcenia liniowe są zerem wszędzie.';

  if (m.gdzie === 'nigdzie') return 'Nie ma punktu, w którym wszystkie trzy odkształcenia liniowe są zerem.';

  if (m.gdzie === 'wiele punktów') return `Takich punktów jest wiele: ${m.ustalone.length > 0 ? `${m.ustalone.map(({ os, wartosc }) => `x${os + 1} = ${W4(wartosc)}`).join(' i ')}, a reszta dowolna` : 'leżą na wspólnej prostej albo płaszczyźnie'}.`;

  return 'Równania są wyższego stopnia, więc punkt trzeba znaleźć osobno.';
}

export function KrokiPrzemieszczen({ u, eps, wPunkcie, punkt }: { u: PoleWektora; eps: PoleTensora; wPunkcie: Tensor; punkt: StanTensora['punkt'] }) {
  const kroki: KrokMetody[] = [
    {
      id: 'pochodne',
      tytul: 'Pochodne przemieszczeń',
      tresc: (
        <>
          <Wzor tex="\varepsilon_{ij} = \tfrac12\left(\frac{\partial u_i}{\partial x_j} + \frac{\partial u_j}{\partial x_i}\right)" />
          {SKLADOWE.map((s) => {
            const [i, j] = OSIE_SKLADOWEJ[s];

            return i === j
              ? <Szeroki key={s} opis={`Odkształcenie ${s}`} tex={`\\varepsilon_{${s}} = \\frac{\\partial u_${i + 1}}{\\partial x_${i + 1}} = ${wielomianTex(eps[s])}`} />
              : <Szeroki key={s} opis={`Odkształcenie ${s}`} tex={`\\varepsilon_{${s}} = \\tfrac12\\bigl[(${wielomianTex(pochodnaWielomianu(u[i], j))}) + (${wielomianTex(pochodnaWielomianu(u[j], i))})\\bigr] = ${wielomianTex(eps[s])}`} />;
          })}
        </>
      ),
    },
    {
      id: 'tensorOdksztalcenia',
      tytul: 'Tensor odkształcenia',
      tresc: (
        <>
          <Szeroki opis="Tensor odkształcenia" tex={`[\\varepsilon] = ${macierzWpisow((s) => wielomianTex(eps[s]))}`} />
          <p>{miejsceSlowami(gdzieZnikajaLiniowe(eps))}</p>
        </>
      ),
    },
    {
      id: 'wPunkcie',
      tytul: 'Odkształcenia w punkcie',
      wynik: `x = (${punkt.map((v) => tex4(v)).join(';\\,')})`,
      pytanie: { co: '\\varepsilon_{11}', wartosc: wPunkcie['11'], jednostka: '' },
      tresc: <Szeroki opis="Odkształcenia w punkcie" tex={`[\\varepsilon] = ${tensorTex(wPunkcie)}`} />,
    },
  ];

  return <Kroki kroki={kroki} />;
}

export function KrokiRownowagi({ rownania }: { rownania: readonly RownanieRownowagi[] }) {
  return (
    <Kroki
      kroki={[
        {
          id: 'rownaniaWewnetrzne',
          tytul: 'Równania równowagi',
          tresc: (
            <>
              <Wzor tex="\sigma_{ji,j} + G_i = 0" />
              <p>Przecinek oznacza pochodną. Każde równanie to suma sił na małej kostce w jednym kierunku.</p>
              {OSIE.map((i) => (
                <div key={i}>
                  <h4>Kierunek {i + 1}</h4>
                  <Szeroki opis={`Równanie ${i + 1}`} tex={`${OSIE.map((j) => `\\frac{\\partial\\sigma_{${j + 1}${i + 1}}}{\\partial x_${j + 1}}`).join(' + ')} + G_${i + 1} = 0`} />
                  <Szeroki opis={`Równanie ${i + 1} z liczbami`} tex={`${wymagane(rownania[i], 'równanie').pochodne.map((w) => `(${wielomianTex(w)})`).join(' + ')} + (${wielomianTex(wymagane(rownania[i], 'równanie').silaObjetosciowa)}) = ${wielomianTex(wymagane(rownania[i], 'równanie').suma)}`} />
                  <p data-dobrze={wymagane(rownania[i], 'równanie').suma.length === 0 || undefined}>{wymagane(rownania[i], 'równanie').suma.length === 0 ? 'Równanie jest spełnione w każdym punkcie.' : 'Równanie nie jest spełnione. W tym kierunku brakuje siły albo naprężenia są źle zapisane.'}</p>
                </div>
              ))}
            </>
          ),
        },
      ]}
    />
  );
}
