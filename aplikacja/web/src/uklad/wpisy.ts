/** Liczby wpisywane wprost na rysunku: długość pręta przy kursorze, wymiar i wartość obciążenia przy ich podpisach. */
import { useUklad, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { poleRysunku, useKamera } from '../kamera/ekran.ts';
import { rzut } from '../kamera/rzut.ts';
import { dodajPret, konce, miedzy, odleglosc, rozsun, ustawDlugosc, wartoscObciazenia, wezel, zmienObciazenie, zWartoscia, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { bezZer, jednostkaObciazenia, rozmiesc, type Podpis } from './rozmieszczenie.ts';
import { plaszczyznaRobocza } from './przyciaganie.ts';
import { rysowanie, ustaw, type Cel } from './stan.ts';
import { zLiczb } from './wspolrzedne.ts';
import { postawPret } from './gesty.ts';

let pole: HTMLInputElement | null = null;
let poWpisie: () => void = () => undefined;
export function podlaczPole(p: HTMLInputElement | null): void {
  pole = p;
}
export function poKazdymWpisie(f: () => void): void {
  poWpisie = f;
}

/** Liczby oddzielone odstępem: „4,5 1” to 4,5 w prawo i 1 w górę. Pusta lista = tego nie da się odczytać. */
export function czytajLiczby(tekst: string): number[] {
  const czesci = tekst.trim().replaceAll(',', '.').replaceAll('−', '-').split(/[\s;]+/).filter(Boolean).map(Number);
  return czesci.every(Number.isFinite) ? czesci : [];
}

export function zamknijWpis(): void {
  ustaw({ wpis: null });
}
export function zatwierdzWpis(): void {
  const { wpis } = rysowanie();
  if (!wpis) return;
  const tekst = pole?.value ?? '';
  ustaw({ wpis: null });
  const liczby = czytajLiczby(tekst);
  // Pole otwarte i zamknięte bez zmiany nie jest zmianą konstrukcji.
  if (liczby.length === 0 || (wpis.bezZmian && tekst === wpis.tekst)) return;
  wpis.zatwierdz(liczby);
  zakonczGestUkladu();
  poWpisie();
}

export function otworzWymiar({ klucz, pole: p, cel }: Podpis): void {
  if (cel.co !== 'wymiar') return;
  ustaw({
    od: null, cel: null,
    wpis: {
      rodzaj: 'wymiar', klucz, x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, tekst: bezZer(cel.wartosc, 3), bezZmian: true, jednostka: 'm', nazwa: 'Wymiar',
      zatwierdz: ([v]) => { if (v! > 0.01) zmienUklad((u) => rozsun(u, cel.os, cel.odcinek, v!)); },
    },
  });
}

/** @param tekst pierwsza cyfra, gdy to ona otworzyła pole */
export function otworzWartosc(id: string, tekst?: string): void {
  const u = useUklad.getState().uklad!;
  const o = u.obciazenia.find((q) => q.id === id);
  if (!o || jednostkaObciazenia(o) === '') return;
  const p = rozmiesc(u, useKamera.getState(), false).podpisy.find((q) => q.klucz === id);
  const { cx, cy } = useKamera.getState();
  ustaw({
    wpis: {
      rodzaj: 'wartosc', klucz: id, x: p ? (p.pole.x0 + p.pole.x1) / 2 : cx, y: p ? (p.pole.y0 + p.pole.y1) / 2 : cy, tekst: tekst ?? bezZer(wartoscObciazenia(o), 3), bezZmian: tekst === undefined, jednostka: jednostkaObciazenia(o), nazwa: 'Wartość',
      zatwierdz: ([v]) => {
        zmienUklad((s) => zmienObciazenie(s, id, (q) => zWartoscia(q, v!)));
        const { sila, rozlozone } = rysowanie();
        // Następne obciążenie będzie takie samo, bo w zadaniach wartości się powtarzają.
        if (o.rodzaj === 'sila' || o.rodzaj === 'silaWezla') ustaw({ sila: { ...sila, P: v! } });
        else if (o.rodzaj === 'liniowe') ustaw({ rozlozone: { ...rozlozone, q: v! } });
        else ustaw({ moment: v! });
      },
    },
  });
}

export function plaszczyznaWpisu(): Os {
  const { od, plaszczyzna } = rysowanie();

  return plaszczyznaRobocza(useUklad.getState().uklad!, useKamera.getState(), { od, plaszczyzna });
}

function prowadzDalej(od: Cel, dokad: Punkt): void {
  const koniec = postawPret(od, dokad);
  const w = useUklad.getState().uklad!.wezly.find((q) => q.id === koniec);

  ustaw({ od: w ? { x: w.x, y: w.y, z: w.z, wezel: w.id } : null, cel: null, blokada: null });
}

export function otworzMiejsce(): void {
  const { od, cel } = rysowanie();
  const [k, pole_] = [useKamera.getState(), poleRysunku()];
  const [x, y] = cel ? rzut(k)(cel) : [(pole_.x0 + pole_.x1) / 2, (pole_.y0 + pole_.y1) / 2];

  ustaw({
    wpis: {
      rodzaj: 'miejsce', klucz: '', x, y: Math.max(y - 40, 24), tekst: '', bezZmian: false, jednostka: 'm', nazwa: od ? 'Koniec pręta' : 'Początek pręta',
      zatwierdz: (v) => {
        if (v.length < 2) return;

        const gdzie = zLiczb(od ?? rysowanie().poziom, v, plaszczyznaWpisu(), 'miejsce');

        if (od) prowadzDalej(od, gdzie);
        else ustaw({ od: gdzie, cel: null, ostatni: null });
      },
    },
  });
}

/** Długość pręta, który idzie za kursorem, albo tego, który właśnie powstał. Fałsz, gdy nie ma czego poprawiać. */
export function otworzDlugosc(tekst: string): boolean {
  const { od, cel, ostatni } = rysowanie();
  const u = useUklad.getState().uklad!;
  const E = rzut(useKamera.getState());
  if (od && cel) {
    const [x, y] = E(cel);
    const L = odleglosc(od, cel);
    ustaw({
      wpis: {
        rodzaj: 'dlugosc', klucz: '', x, y: y - 40, tekst, bezZmian: false, jednostka: 'm', nazwa: 'Długość pręta',
        zatwierdz: (v) => {
          if (v.length === 1 && (L < 1e-6 || v[0]! <= 0)) return;
          prowadzDalej(od, v.length === 1 ? miedzy(od, cel, v[0]! / L) : zLiczb(od, v, plaszczyznaWpisu(), 'przesuniecie'));
        },
      },
    });
    return true;
  }
  const p = ostatni?.swiezy ? u.prety.find((q) => q.id === ostatni.pret) : undefined;
  if (!p) return false;
  const [x, y] = E(miedzy(...konce(u, p), 0.5));
  ustaw({
    wpis: {
      rodzaj: 'dlugosc', klucz: '', x, y, tekst, bezZmian: false, jednostka: 'm', nazwa: 'Długość pręta',
      zatwierdz: (v) => {
        const wolny = ostatni!.koniec;
        if (v.length === 1) {
          if (v[0]! > 0.01) zmienUklad((s) => ustawDlugosc(s, p.id, v[0]!, wolny));
          return;
        }
        const drugi = p.od === wolny ? p.do : p.od;
        // Nowy koniec stoi gdzie indziej, więc to nowy pręt w miejscu poprzedniego.
        const plaszczyzna = plaszczyznaWpisu();
        zmienUklad((s) => dodajPret({ ...s, prety: s.prety.filter((q) => q.id !== p.id) }, wezel(s, drugi), zLiczb(wezel(s, drugi), v, plaszczyzna, 'przesuniecie')).u);
      },
    },
  });
  return true;
}

/** Następna liczba tego samego rodzaju, po kolei jak na rysunku. */
export function dalej(wstecz: boolean): void {
  const { wpis } = rysowanie();
  if (!wpis || wpis.rodzaj === 'dlugosc' || wpis.rodzaj === 'miejsce') return zatwierdzWpis();
  const { klucz, rodzaj } = wpis;
  zatwierdzWpis();
  const { podpisy } = rozmiesc(useUklad.getState().uklad!, useKamera.getState(), false);
  const takie = podpisy.filter((p) => (rodzaj === 'wymiar' ? p.cel.co === 'wymiar' : p.cel.co === 'wartosc' && p.klucz === p.cel.id));
  const nastepny = takie[takie.findIndex((p) => p.klucz === klucz) + (wstecz ? -1 : 1)];
  if (!nastepny) return;
  if (nastepny.cel.co === 'wymiar') otworzWymiar(nastepny);
  else {
    ustaw({ zaznaczone: { co: 'obciazenie', ids: [nastepny.cel.id] } });
    otworzWartosc(nastepny.cel.id);
  }
}
