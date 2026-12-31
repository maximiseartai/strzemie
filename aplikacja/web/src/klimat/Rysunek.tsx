import { useMemo } from 'react';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { rozstawPodpisy } from '../ui/etykiety.ts';
import { rzut, type Px } from '../kamera/rzut.ts';
import { dlugosc, jestPionowy, konce, miedzy, pret } from '@strzemie/edycja/uklad';
import { Obciazenia, Podpory } from '../uklad/Nakladka.tsx';
import { kadruj, rozmiesc } from '../uklad/rozmieszczenie.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import cssRysunku from '../uklad/rysunek.module.css';
import cssWykresow from '../uklad/wykresy.module.css';
import css from './klimat.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const Z_PRZODU = { az: 0, el: 0 } as const;

const OBOK_PRETA_PX = 16;

const NAJKROTSZE_POLE_PX = 14;

interface NazwaPola {
  klucz: string;
  x: number;
  y: number;
  nazwa: string;
}

export function PrzekrojHali({ u, przypadki, obciazenia, opis }: { u: Uklad; przypadki: Uklad['przypadki']; obciazenia: readonly ObciazenieUkladu[]; opis: string }) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const zUkladem = useMemo((): Uklad => ({ ...u, przypadki, obciazenia: [...obciazenia] }), [u, przypadki, obciazenia]);
  const k = useMemo(() => (szer > 0 ? kadruj(zUkladem, { szer, wys }, Z_PRZODU, { waski: false, nalozone: 0, zWymiarami: false, zJednostkami: false }) : null), [zUkladem, szer, wys, false]);
  const r = k && rozmiesc(zUkladem, k, false, false);
  const liczby = r && rozstawPodpisy(r.podpisy.filter((q) => q.cel.co === 'wartosc').map((podpis) => ({ podpis, waga: 1 })));
  const podpisane = new Set<string>();

  const pola = !k ? [] : obciazenia.flatMap((o): NazwaPola[] => {
    if (o.rodzaj !== 'liniowe') return [];
    const p = pret(u, wymagane(o.prety[0], 'pręt'));
    const [a, b] = konce(u, p);
    const L = dlugosc(u, p);

    if ((o.x2 - o.x1) * k.s < NAJKROTSZE_POLE_PX) return [];
    const [x, y] = rzut(k)(miedzy(a, b, (o.x1 + o.x2) / 2 / L));
    const doSrodka: Px = !jestPionowy(a, b) ? [0, 1] : a.x < srodek(u) ? [1, 0] : [-1, 0];
    const nazwa = (o.nazwa ?? '').split(', ').slice(1).join(', ');

    if (jestPionowy(a, b)) {
      const sciana = `${nazwa} ${a.x}`;

      if (podpisane.has(sciana)) return [];
      podpisane.add(sciana);
    }

    return [{ klucz: o.id, x: x + doSrodka[0] * OBOK_PRETA_PX, y: y + doSrodka[1] * OBOK_PRETA_PX + 4, nazwa }];
  });

  return (
    <div ref={podlacz} className={css.rysunek}>
      {k && r ? (
        <svg width={szer} height={wys} role="img" aria-label={opis} className={cssRysunku.nakladka}>
          {u.prety.map((p) => {
            const [a, b] = [wymagane(r.wezly.get(p.od), 'węzeł'), wymagane(r.wezly.get(p.do), 'węzeł')];

            return <line key={p.id} className={cssWykresow.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
          })}
          <Podpory r={r} />
          <Obciazenia r={r} zaznaczone={null} />
          {pola.map((q) => <text key={q.klucz} className={css.pole} x={q.x} y={q.y} textAnchor="middle">{q.nazwa}</text>)}
          {[...(liczby ?? new Map()).values()].map((q) => <text key={q.klucz} className={cssRysunku.wartosc} x={q.x} y={q.y} textAnchor={q.kotwica}>{q.tekst}</text>)}
        </svg>
      ) : null}
    </div>
  );
}

const srodek = ({ wezly }: Uklad): number => {
  const x = wezly.map((w) => w.x);

  return (Math.min(...x) + Math.max(...x)) / 2;
};
