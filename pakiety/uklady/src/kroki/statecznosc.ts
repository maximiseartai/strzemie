/** Rozdziały o stateczności i drugim rzędzie całego układu. */
import { Z_MECHANIKI, type Krok } from '@strzemie/silnik';
import type { DrugiRzad } from '../drugi-rzad.ts';
import type { Policzony } from '../wyniki.ts';
import type { Wyboczenie } from '../statyka/wyboczenie.ts';
import type { Rozdzial } from './rownowaga.ts';
import { indeks, tex } from './zapis.ts';

export function rozdzialSilyKrytycznej({ model }: Policzony, w: Wyboczenie): Rozdzial {
  const sciskane = model.prety.filter((p) => w.N[p.nr]! < 0);
  const wspolne = { wezly: [], sily: [] };
  const powod = w.uwagi.map((u) => u.tresc).join(' ') || 'Żaden pręt nie jest ściskany, więc układ się nie wyboczy.';

  if (w.mnoznik === null) return { id: 'silaKrytyczna', tytul: 'Siła krytyczna', uwaga: powod, czesci: [] };
  const { mnoznik } = w;
  return {
    id: 'silaKrytyczna', tytul: 'Siła krytyczna', uwaga: null,
    czesci: [{
      ...wspolne, nazwa: 'Siły podłużne', prety: sciskane.map((p) => p.dane.id),
      kroki: sciskane.map((p): Krok => ({
        symbol: `N_{${indeks(p.dane.id)}}`, nazwa: `Pręt ${p.dane.id}`, opis: 'Średnia siła w pręcie z pierwszego rzędu. Rozciągane pręty układ usztywniają, więc ich tu nie ma, choć w rachunku są.', ...Z_MECHANIKI, jednostka: 'kN',
        wynik: w.N[p.nr]!, wzor: 'N', podstawienie: tex(w.N[p.nr]!),
      })),
    }, ...(w.naZajeciach.length > 0 ? [{
      ...wspolne, nazwa: 'Z macierzy geometrycznej', prety: [],
      kroki: w.naZajeciach.map(({ elementy, mnoznik: m }): Krok => ({
        symbol: String.raw`\alpha_{cr}`, nazwa: elementy === 1 ? 'Jeden element na pręt' : `Elementów na pręt: ${elementy}`, ...Z_MECHANIKI, jednostka: '', wynik: m ?? Infinity,
        opis: m === null ? 'Przy takim podziale żaden węzeł nie może się ruszyć, więc rachunek nie widzi wyboczenia między węzłami.'
          : `Pręt między węzłami wygina się jak wielomian trzeciego stopnia, a naprawdę jak sinus. Dlatego wynik jest o ${tex((m / mnoznik - 1) * 100, 1).replace('{,}', ',')}% za duży.`,
        wzor: String.raw`\det(\mathbf{K} - \alpha_{cr} \cdot \mathbf{K}_g) = 0`, podstawienie: m === null ? String.raw`\infty` : tex(m, 3),
      })),
    }] : []), {
      ...wspolne, nazwa: 'Dokładnie', prety: [],
      kroki: [{
        symbol: String.raw`\alpha_{cr}`, nazwa: 'Mnożnik krytyczny', ...Z_MECHANIKI, jednostka: '', wynik: mnoznik,
        opis: `Wszystkie obciążenia razem mogą urosnąć ${tex(mnoznik).replace('{,}', ',')} raza, zanim układ się wyboczy. ${mnoznik >= 10 ? 'To co najmniej 10, więc drugi rząd zmienia siły o mniej niż około 10%.' : 'To mniej niż 10, więc drugi rząd trzeba policzyć.'}`,
        wzor: String.raw`\det \mathbf{K}(\alpha_{cr} \cdot N) = 0`, podstawienie: tex(mnoznik, 3),
      }],
    }],
  };
}

export function rozdzialDrugiegoRzedu({ model }: Policzony, d: DrugiRzad): Rozdzial {
  return {
    id: 'drugiRzad', tytul: 'Drugi rząd', uwaga: d.ok ? null : d.uwagi.map((u) => u.tresc).join(' '),
    czesci: d.kroki.map((k) => {
      const przed = d.kroki[k.nr - 1];
      const wezel = model.wezly[k.wezel]!.id;
      const naj = k.M.reduce((i, v, j) => (v > k.M[i]! ? j : i), 0);
      return {
        nazwa: k.nr === 0 ? 'Pierwszy rząd' : `Krok ${k.nr}`, wezly: [wezel], prety: [model.prety[naj]!.dane.id], sily: [],
        kroki: [{
          symbol: String.raw`\delta_{max}`, nazwa: `Przesunięcie węzła ${wezel}`, ...Z_MECHANIKI, jednostka: 'mm', wynik: k.przesuniecie, opis: 'Największe w układzie.',
          wzor: k.nr === 0 ? String.raw`\mathbf{K} \cdot \mathbf{u} = \mathbf{P}` : String.raw`\mathbf{K}(N_{${k.nr - 1}}) \cdot \mathbf{u} = \mathbf{P}`, podstawienie: tex(k.przesuniecie, 3),
        }, {
          symbol: 'M_{max}', nazwa: `Moment w pręcie ${model.prety[naj]!.dane.id}`, ...Z_MECHANIKI, jednostka: 'kNm', wynik: k.M[naj]!, opis: przed ? `W poprzednim kroku było ${tex(przed.M[naj]!, 2).replace('{,}', ',')} kNm.` : 'Bez wpływu przesunięć.', wzor: String.raw`M_{max}`, podstawienie: tex(k.M[naj]!, 2),
        }, ...(k.nr === 0 ? [] : [{
          symbol: String.raw`\frac{\Delta N}{N}`, nazwa: 'Zmiana sił podłużnych', ...Z_MECHANIKI, jednostka: '%', wynik: 100 * k.zmiana, opis: 'Gdy siły podłużne przestają się zmieniać, rachunek jest skończony.',
          wzor: String.raw`\frac{|N_{${k.nr}} - N_{${k.nr - 1}}|}{N_{max}}`, podstawienie: tex(100 * k.zmiana, 4),
        }])],
      };
    }),
  };
}
