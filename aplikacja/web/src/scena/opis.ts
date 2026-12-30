/** Słowa o tym, co jest pod kursorem, i podsumowanie sceny dla czytnika ekranu. */
import type { GrupaPretow, Model, Obciazenie, PolaStanu, Reakcja, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { wykorzystanie, zJednostka, type Wielkosc } from '../format.ts';
import type { IdMapy } from '../stan/widok.ts';
import { skalaPrzekroju, type Skala, type Wytrzymalosci } from './mapy.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { probka, wPunkcie } from './pola.ts';
import type { Wskazanie } from './wskazanie.ts';

export interface Opis {
  tytul: string;
  wiersze: { nazwa: string; wartosc: string }[];
  zdanie: string;
  /** Wartość do zaznaczenia na legendzie. */
  znacznik: { skala: 'przekroj' | 'beton' | 'stal'; wartosc: number } | null;
}

export interface Kontekst {
  model: Model;
  pola: PolaStanu;
  dane: Float32Array;
  mapa: IdMapy;
  wytezenie: Tablica | null;
  przekroj: StanPrzekroju | null;
  reakcje: readonly Reakcja[];
  wytrzymalosci: Wytrzymalosci;
}

const POLOZENIE: Record<GrupaPretow['polozenie'], string> = { dol: 'Pręt dolny', gora: 'Pręt górny', bok: 'Pręt boczny' };

/** Co dzieje się z prętem przy naprężeniu `sigma` i granicy plastyczności `fy`. */
export function stanPreta(sigma: number, fy: number): string {
  if (!Number.isFinite(sigma)) return 'W tym miejscu nie ma wyniku.';
  const u = Math.abs(sigma) / fy;
  if (u < 0.03) return 'Prawie nie pracuje.';
  if (u >= 0.999) return sigma > 0 ? 'Płynie: wydłuża się, ale nie przejmuje już więcej siły.' : 'Płynie przy ściskaniu, nie przejmie więcej siły.';
  if (sigma < 0) return 'Ściskany, pomaga betonowi.';
  if (u > 0.9) return 'Rozciągany, tuż przed granicą plastyczności.';
  return u > 0.5 ? 'Rozciągany, mocno wykorzystany.' : 'Rozciągany, z dużym zapasem.';
}

export function stanStrzemienia(sigma: number, fyw: number): string {
  if (!Number.isFinite(sigma)) return 'W tym miejscu nie ma wyniku.';
  const u = sigma / fyw;
  if (u < 0.03) return 'Prawie nie pracuje, ścinanie przenosi sam beton.';
  if (u >= 0.999) return 'Płynie: rysy ukośne będą się otwierać.';
  return u > 0.9 ? 'Spina rysy ukośne, tuż przed granicą plastyczności.' : 'Rozciągane, spina beton przy ścinaniu.';
}

const wiersz = (nazwa: string, wartosc: number, w: Wielkosc) => ({ nazwa, wartosc: zJednostka(wartosc, w) });

/** Wartość mapy wspólnej dla całego przekroju, w jednostce jej skali. */
export function wartoscMapy({ mapa, model, pola, wytezenie }: Kontekst, x: number): number {
  const w = (t: Tablica) => wPunkcie(model.x, t, x);
  if (mapa === 'wytezenie') return wytezenie ? w(wytezenie) * 100 : Number.NaN;
  if (mapa === 'ugiecie') return Math.abs(w(pola.ugiecie));
  return mapa === 'rysy' ? w(pola.rysa) : Number.NaN;
}

export function opisz(w: Wskazanie, k: Kontekst): Opis {
  const { model, pola, dane, wytrzymalosci: f } = k;
  const L = model.projekt.belka.dlugosc;
  const wMiejscu = (t: ArrayLike<number>, x: number) => wPunkcie(model.x, t, x);
  const skala = skalaPrzekroju(k.mapa, model);
  const calyPrzekroj = (x: number, s: Skala) => {
    const v = wartoscMapy(k, x);
    return { nazwa: s.tytul, wartosc: s.wielkosc === 'procent' ? wykorzystanie(v / 100) : zJednostka(v, s.wielkosc) };
  };
  const znacznikPrzekroju = (x: number): Opis['znacznik'] => (skala ? { skala: 'przekroj', wartosc: wartoscMapy(k, x) } : null);

  switch (w.rodzaj) {
    case 'pret': {
      const g = model.projekt.zbrojenie.prety[w.grupa]!;
      const sigma = wMiejscu(pola.sigmaPretow[w.grupa]!, w.x);
      return {
        tytul: `${POLOZENIE[g.polozenie]} ⌀${g.srednica}, ${w.nr + 1} z ${g.liczba}`,
        wiersze: [
          wiersz('Naprężenie', sigma, 'sigmaStali'),
          { nazwa: 'Wykorzystanie stali', wartosc: wykorzystanie(Math.abs(sigma) / f.fy) },
          wiersz('Miejsce', w.x, 'polozenie'),
        ],
        zdanie: stanPreta(sigma, f.fy),
        znacznik: k.mapa === 'stalNaprezenia' || k.przekroj ? { skala: 'stal', wartosc: sigma } : znacznikPrzekroju(w.x),
      };
    }
    case 'strzemie': {
      const s = model.projekt.zbrojenie.strzemiona[w.strefa]!;
      const sigma = wMiejscu(pola.sigmaStrzemion, w.x);
      return {
        tytul: `Strzemię ⌀${s.srednica} co ${s.rozstaw} mm, ${s.ramiona} ${s.ramiona < 5 ? 'ramiona' : 'ramion'}`,
        wiersze: [
          wiersz('Naprężenie', sigma, 'sigmaStali'),
          { nazwa: 'Wykorzystanie stali', wartosc: wykorzystanie(sigma / f.fyw) },
          wiersz('Miejsce', w.x, 'polozenie'),
        ],
        zdanie: stanStrzemienia(sigma, f.fyw),
        znacznik: k.mapa === 'stalNaprezenia' ? { skala: 'stal', wartosc: sigma } : znacznikPrzekroju(w.x),
      };
    }
    case 'beton': {
      const h = model.geometria.h;
      const sigma = w.naCieciu && k.przekroj ? zRozkladu(k.przekroj, w.y) : naprezenieBetonu(dane, L, h, w.x, w.y);
      const zarysowany = wMiejscu(pola.zarysowany, w.x) >= 0.5;
      const rysa = wMiejscu(pola.rysa, w.x);
      const wiersze = [
        ...(skala ? [calyPrzekroj(w.x, skala)] : []),
        wiersz('Naprężenie', sigma, 'sigmaBetonu'),
        ...(zarysowany && rysa > 0 && k.mapa !== 'rysy' ? [wiersz('Szerokość rys', rysa, 'rysa')] : []),
        ...(k.mapa === 'ugiecie' ? [] : [wiersz('Ugięcie', wMiejscu(pola.ugiecie, w.x), 'ugiecie')]),
        wiersz('Miejsce', w.x, 'polozenie'),
      ];
      const zdanie = sigma < -0.02 * f.fc
        ? `Ściskany, wykorzystane ${wykorzystanie(-sigma / f.fc)} wytrzymałości.`
        : sigma > 0 && !zarysowany
          ? 'Rozciągany, ale jeszcze bez rys.'
          : zarysowany ? 'Zarysowany, rozciąganie przejmują pręty. Położenie rys jest schematyczne.' : 'Prawie bez naprężeń.';
      const naBetonie = w.naCieciu || k.mapa === 'betonNaprezenia';
      return { tytul: 'Beton', wiersze, zdanie, znacznik: naBetonie ? { skala: 'beton', wartosc: sigma } : znacznikPrzekroju(w.x) };
    }
    case 'element': {
      const { rodzaj, id } = w.zaznaczenie;
      if (rodzaj === 'podpora') return opisPodpory(k, id);
      const o = model.projekt.obciazenia.find((q) => q.id === id);
      return o ? opisObciazenia(o) : { tytul: '', wiersze: [], zdanie: '', znacznik: null };
    }
    default:
      return w satisfies never;
  }
}

function zRozkladu({ beton }: StanPrzekroju, y: number): number {
  const i = Math.min(Math.max(beton.findIndex((p) => p.y >= y), 1), beton.length - 1);
  const [a, b] = [beton[i - 1], beton[i]];
  if (!a || !b) return Number.NaN;
  return a.sigma + ((b.sigma - a.sigma) * (y - a.y)) / Math.max(b.y - a.y, 1e-9);
}

/** To samo co `naprezenieBetonu` w shaderze: dymek ma podawać wartość koloru, na który wskazuje. */
function naprezenieBetonu(dane: Float32Array, L: number, h: number, x: number, y: number): number {
  const [gora, dol, zero] = [0, 1, 2].map((kanal) => probka(dane, L, 1, kanal, x)) as [number, number, number];
  if (zero < 0) return dol + ((gora - dol) * y) / h;
  const y0 = zero * 1000;
  return gora < dol ? gora * Math.max((y - y0) / Math.max(h - y0, 0.1), 0) : dol * Math.max((y0 - y) / Math.max(y0, 0.1), 0);
}

function opisPodpory({ model, reakcje }: Kontekst, id: string): Opis {
  const p = model.projekt.belka.podpory.find((q) => q.id === id);
  const r = reakcje.find((q) => q.idPodpory === id);
  if (!p) return { tytul: '', wiersze: [], zdanie: '', znacznik: null };
  const utwierdzenie = p.rodzaj === 'utwierdzenie';
  return {
    tytul: `${utwierdzenie ? 'Utwierdzenie' : 'Podpora przegubowa'} ${p.id}`,
    wiersze: [
      ...(r ? [wiersz('Reakcja', r.R, 'sila')] : []),
      ...(r && utwierdzenie ? [wiersz('Moment', r.M, 'moment')] : []),
      ...(r && Math.abs(r.T) > 0.05 ? [wiersz('Moment skręcający', r.T, 'moment')] : []),
      wiersz('Miejsce', p.x, 'polozenie'),
      ...(p.osiadanie === 0 ? [] : [wiersz('Osiadanie', p.osiadanie, 'ugiecie')]),
    ],
    zdanie: r && r.R < 0
      ? 'Belka odrywa się od tej podpory, trzeba ją zakotwić.'
      : utwierdzenie ? 'Trzyma belkę i nie pozwala jej się obrócić.'
        : p.blokujeSkrecanie ? 'Podtrzymuje belkę, pozwala jej się ugiąć i blokuje skręcanie.' : 'Podtrzymuje belkę i pozwala jej się ugiąć.',
    znacznik: null,
  };
}

const zakres = (o: { x1: number; x2: number }) => `${zJednostka(o.x1, 'polozenie')} do ${zJednostka(o.x2, 'polozenie')}`;
const odDo = (a: number, b: number, w: Wielkosc, koncowka = '') =>
  a === b ? zJednostka(a, w) + koncowka : `${zJednostka(a, w)}${koncowka} do ${zJednostka(b, w)}${koncowka}`;

export function opisObciazenia(o: Obciazenie): Opis {
  const opis = (rodzaj: string, wiersze: Opis['wiersze'], zdanie: string): Opis =>
    ({ tytul: o.nazwa || rodzaj, wiersze, zdanie, znacznik: null });
  const skreca = (e: number) => (e === 0 ? '' : ` Stoi ${zJednostka(Math.abs(e), 'wymiar')} od osi, więc też skręca belkę.`);
  switch (o.rodzaj) {
    case 'sila':
      return opis('Siła', [wiersz('Siła', o.P, 'sila'), wiersz('Miejsce', o.x, 'polozenie')],
        (o.P >= 0 ? 'Ugina belkę w dół.' : 'Podnosi belkę.') + skreca(o.mimosrod));
    case 'liniowe':
      return opis('Obciążenie rozłożone', [
        { nazwa: 'Obciążenie', wartosc: odDo(o.q1, o.q2, 'liniowe') },
        wiersz('Razem', ((o.q1 + o.q2) / 2) * (o.x2 - o.x1), 'sila'),
        { nazwa: 'Odcinek', wartosc: zakres(o) },
      ], (o.q1 + o.q2 >= 0 ? 'Naciska na belkę na całym odcinku.' : 'Podnosi belkę na całym odcinku.') + skreca(o.mimosrod));
    case 'moment':
      return opis('Moment', [wiersz('Moment', o.M, 'moment'), wiersz('Miejsce', o.x, 'polozenie')], 'Zgina belkę w tym miejscu.');
    case 'skrecajacy':
      return opis('Moment skręcający', [wiersz('Moment', o.T, 'moment'), wiersz('Miejsce', o.x, 'polozenie')], 'Skręca belkę wokół jej osi.');
    case 'skrecajace_liniowe':
      return opis('Skręcanie rozłożone', [
        { nazwa: 'Moment', wartosc: odDo(o.t1, o.t2, 'moment', '/m') }, { nazwa: 'Odcinek', wartosc: zakres(o) },
      ], 'Skręca belkę na całym odcinku.');
    case 'pojazd':
      return opis('Pojazd', [
        { nazwa: 'Osie', wartosc: String(o.osie.length) },
        wiersz('Razem', o.osie.reduce((s, q) => s + q.P, 0), 'sila'),
        wiersz('Pierwsza oś', o.x, 'polozenie'),
      ], o.przejazd ? 'Liczymy przejazd przez całą belkę.' : 'Stoi w tym miejscu.');
    case 'temperatura':
      return opis('Temperatura', [{ nazwa: 'Różnica góra minus dół', wartosc: `${o.roznica} °C` }], 'Wygina belkę.');
    default:
      return o satisfies never;
  }
}

const skrajna = (t: Tablica, x: Tablica) => {
  let i = 0;
  t.forEach((v, k) => { if (Math.abs(v) > Math.abs(t[i]!) || Number.isNaN(t[i]!)) i = k; });
  return { wartosc: t[i]!, x: x[i]! };
};

/** Cała scena w kilku zdaniach. */
export function podsumowanie({ model, pola, wytezenie, reakcje }: Kontekst): string {
  const { projekt, x } = model;
  const { przekroj, zbrojenie, belka } = projekt;
  const w = skrajna(pola.ugiecie, x);
  const zdania = [
    `Belka ${zJednostka(belka.dlugosc, 'polozenie')}, przekrój ${przekroj.ksztalt === 'prostokat'
      ? `prostokątny ${przekroj.b} na ${przekroj.h} mm`
      : przekroj.ksztalt === 'teowy'
        ? `teowy o wysokości ${przekroj.h} mm, półka ${przekroj.bf} na ${przekroj.hf} mm ${przekroj.polka === 'gora' ? 'u góry' : 'u dołu'}, środnik ${przekroj.bw} mm`
        : `${nazwaKsztaltu(przekroj)} ${wymiaryZewnetrzne(przekroj)}`}.`,
    `Pręty: ${zbrojenie.prety.map((g) => `${g.liczba} średnicy ${g.srednica} ${{ dol: 'dołem', gora: 'górą', bok: 'po bokach' }[g.polozenie]}`).join(', ') || 'brak'}.`,
    `Strzemiona: ${zbrojenie.strzemiona.map((s) => `średnicy ${s.srednica} co ${s.rozstaw} mm od ${zakres({ x1: s.odX, x2: s.doX })}`).join(', ') || 'brak'}.`,
    `Podpory: ${belka.podpory.map((p) => {
      const r = reakcje.find((q) => q.idPodpory === p.id);
      return `${p.id} w ${zJednostka(p.x, 'polozenie')}${r ? `, reakcja ${zJednostka(r.R, 'sila')}` : ''}`;
    }).join('; ')}.`,
    `Obciążenia: ${projekt.obciazenia.map((o) => {
      const { tytul, wiersze } = opisObciazenia(o);
      return `${tytul}, ${wiersze.map((q) => `${q.nazwa.toLowerCase()} ${q.wartosc}`).join(', ')}`;
    }).join('; ') || 'brak'}.`,
    `Największe ugięcie ${zJednostka(w.wartosc, 'ugiecie')} w ${zJednostka(w.x, 'polozenie')}.`,
  ];
  if (wytezenie) {
    const u = skrajna(wytezenie, x);
    zdania.push(`Największe wytężenie ${wykorzystanie(u.wartosc)} w ${zJednostka(u.x, 'polozenie')}.`);
  }
  if (pola.zarysowany.includes(1)) zdania.push(`Beton jest zarysowany, najszersza rysa ma ${zJednostka(skrajna(pola.rysa, x).wartosc, 'rysa')}.`);
  return zdania.join(' ');
}
