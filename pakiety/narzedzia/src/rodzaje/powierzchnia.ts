import { jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import {
  dodajObrys, dodajPodpore, dodajPretKratownicy, dodajRozlozone, dodajSile, przesunNaroze, usun, ustawLezenie, ustawOtwor, ustawPochodzenie, zCiezarem, zmienPromien, type RodzajPodparcia,
} from '@strzemie/edycja/powierzchnia';
import { razNaDokument } from '@strzemie/edycja/policzony-raz';
import { idPrzebicia, sprawdzeniePrzebicia } from '@strzemie/edycja/przebicie-plyty';
import { sprawdzenieRysy } from '@strzemie/edycja/rysy-plyty';
import { sprawdzenieScinania } from '@strzemie/edycja/scinanie-plyty';
import { jestPoliczone, licz, podpowiedz, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { UZYTKOWALNOSC_POWIERZCHNI, ZASTRZEZENIE_POWIERZCHNI } from '@strzemie/edycja/zastrzezenia';
import { ODDZIALYWANIA } from '@strzemie/silnik';
import { krokiPrzebicia, krokiRysy, krokiScinania, policzKratowniceWKombinacjach, srodowiskoPlyty, WARSTWY, type Kratownica, type Powierzchnia, type Punkt, type Warstwa } from '@strzemie/powierzchnie';
import { ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { informacja, liczba, nieLiczy, zaokraglijWszystko, zdania, type Liczba, type Rachunek } from '../wspolne.ts';
import { czemuNieZmieniono } from '../pusty.ts';
import { dodana, jakoLiczba, jakoTekst, nieDodaje, type Edytor } from './typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

const PODPARCIA = { tarcza: ['nieprzesuwna', 'przesuwna', 'krawedz'], plyta: ['podparta', 'utwierdzona', 'slup'] } as const satisfies Record<Powierzchnia['praca'], readonly RodzajPodparcia[]>;

const NAZWA_WARSTWY: Record<Warstwa, string> = { dolX: 'dołem wzdłuż x', dolY: 'dołem wzdłuż y', goraX: 'górą wzdłuż x', goraY: 'górą wzdłuż y' };

const policzona = razNaDokument((p: Powierzchnia) => licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: false, kombinacje: null }));

const podpowiedziana = razNaDokument(podpowiedz);

interface Sciagi {
  readonly k: Kratownica;
  readonly policzona: ReturnType<typeof policzKratowniceWKombinacjach>;
}

const sciagi = razNaDokument((w: WynikTarczy): Sciagi | null => {
  const k = w.dokument.kratownica ?? podpowiedziana(w.dokument)?.kratownica;

  return k ? { k, policzona: policzKratowniceWKombinacjach(w.dokument, w.kombinacje, k) } : null;
});

function rachunek(p: Powierzchnia): Rachunek {
  const w = policzona(p);

  if (!jestPoliczone(w)) return nieLiczy(zdania(w.uwagi));

  if (w.praca === 'plyta') {
    const zaGesto = WARSTWY.filter((v) => w.zbrojenie?.prety[v] === 'zaGesto').map((v) => `Pręty ${NAZWA_WARSTWY[v]} musiałyby stać za gęsto. Płyta jest za cienka.`);

    const { przebicie = [], scinanie = [], rysy = [] } = w.zbrojenie ?? {};

    return { sprawdzenia: [...przebicie.map((m) => sprawdzeniePrzebicia(w.dokument, m)), ...scinanie.map((m) => sprawdzenieScinania(w.dokument, m)), ...rysy.map(sprawdzenieRysy)], bledy: zaGesto, niesprawdzone: [], nieObejmuje: [ZASTRZEZENIE_POWIERZCHNI.plyta, UZYTKOWALNOSC_POWIERZCHNI.plyta], uwagi: [...w.uwagi, ...(w.zbrojenie?.uwagi ?? [])], kroki: (id) => {
      const v = WARSTWY.find((q) => q === id);

      if (v) return w.zbrojenie?.kroki[v] ?? [];
      const m = przebicie.find((q) => `przebicie-${idPrzebicia(q)}` === id);

      if (m) return krokiPrzebicia(w.dokument, m);
      const s = scinanie.find((q) => `scinanie-${q.podpora.id}` === id);

      if (s) return krokiScinania(w.dokument, s);
      const rysa = rysy.find((q) => `rysa-${q.warstwa}` === id);

      return rysa ? krokiRysy(w.dokument, rysa) : [];
    } };
  }

  const s = sciagi(w);

  return {
    sprawdzenia: [], bledy: s && !s.policzona.wRownowadze ? ['Kratownica w ścianie nie jest w równowadze.'] : [],
    niesprawdzone: [], nieObejmuje: [ZASTRZEZENIE_POWIERZCHNI.tarcza, UZYTKOWALNOSC_POWIERZCHNI.tarcza],
    uwagi: [...(w.zbrojenie?.uwagi ?? []), ...(s?.policzona.uwagi ?? []), ...(s && !w.dokument.kratownica ? [informacja('Kratownicę podpowiedział program, nikt jej nie zmieniał.')] : [])], kroki: () => s?.policzona.kroki ?? [],
  };
}

function liczby(p: Powierzchnia): Liczba[] {
  const w = policzona(p);

  if (!jestPoliczone(w)) return [];
  const zrodlo = 'obciążenia bez współczynników';

  if (w.praca === 'plyta') {
    const ugiecie = Math.max(0, ...w.ruch.filter((_, i) => i % 3 === 0));

    return [
      liczba('największe ugięcie w dół, beton bez rys', 1000 * ugiecie, 'mm', zrodlo), ...w.reakcje.map((r) => liczba(`reakcja ${r.idPodpory}`, r.R, 'kN', zrodlo)),
      ...WARSTWY.flatMap((v) => {
        const prety = w.zbrojenie?.prety[v];

        return prety && prety !== 'zaGesto' ? [liczba(`potrzebne zbrojenie ${NAZWA_WARSTWY[v]} (kroki: ${v})`, w.zbrojenie!.najwieksze[v].As, 'cm²/m', 'najgorsza kombinacja obliczeniowa'), liczba(`rozstaw prętów ⌀${prety.srednica} ${NAZWA_WARSTWY[v]}`, prety.rozstaw, 'mm', 'najgorsza kombinacja obliczeniowa')] : [];
      }),
    ];
  }

  const s = sciagi(w);

  return [
    ...w.reakcje.flatMap((r) => [liczba(`reakcja ${r.idPodpory}, w pionie`, r.y, 'kN', zrodlo), liczba(`reakcja ${r.idPodpory}, w poziomie`, r.x, 'kN', zrodlo)]),
    ...(s?.policzona.prety ?? []).flatMap((q) => (q.sciag ? [liczba(`ściąg ${q.id} od ${q.od} do ${q.do}, siła`, q.sciag.sila, 'kN', 'kratownica, najgorsza kombinacja'), liczba(`ściąg ${q.id}, pręty ⌀${p.zbrojenie.srednica}`, q.sciag.prety, 'szt.', 'kratownica, najgorsza kombinacja')] : [])),
    ...(s ? [liczba('stal ściągów', s.policzona.masaSciagow, 'kg', 'kratownica')] : []),
  ];
}

const punktZ = (v: PolaJson): Punkt => ({ x: jakoLiczba(v.x, 'x'), y: jakoLiczba(v.y, 'y') });

function udalo<T>(w: T | null, co: string): T {
  if (w === null) throw new BladNarzedzia(zdanie`${cudze(co)} nie mieści się na krawędzi albo w betonie. Współrzędne x i y podaje się w metrach, w osiach obrysu.`);

  return w;
}

export const edytorPowierzchni: Edytor<Powierzchnia> = {
  co: 'ściana albo płyta',
  dane: (p) => {
    const { podpory: _, obciazenia: __, przypadki: ___, parametry: ____, kombinacje: _____, ...dane } = p;

    return { ...dane, ciezarWlasny: p.przypadki.some((v) => v.ciezarWlasny) };
  },
  pola: (p) => ({ ...p, ciezarWlasny: p.przypadki.some((v) => v.ciezarWlasny) }),
  czesci: (p) => [
    ...p.podpory.map(({ id, ...v }) => ({ id, co: `podpora ${JSON.stringify(zaokraglijWszystko(v))}` })),
    ...p.obciazenia.map(({ id, przypadek, ...v }) => ({ id, co: `obciążenie ${JSON.stringify(zaokraglijWszystko({ dzialanie: p.przypadki.find((q) => q.id === przypadek)?.dzialanie, ...v }))}` })),
  ],
  rachunek,
  liczby,
  ustaw: (p, kroki, wartosc, gdzie) => {
    const [a, b, c] = kroki;

    if (a === 'ciezarWlasny') return zCiezarem(p, wartosc === true);

    if (a === 'srodowisko' && b !== undefined && p.praca === 'plyta') return ustawPole({ ...p, srodowisko: srodowiskoPlyty(p) }, kroki, wartosc);

    if (a === 'narozaMogaSieUniesc' && p.praca === 'plyta') return ustawLezenie(p, wartosc === true);

    if (a === 'otwory' && b !== undefined && kroki.length === 3) {
      if (!p.otwory.some((o) => o.id === b)) throw new BladNarzedzia(zdanie`Nie ma otworu ${cudze(b)}. Są: ${idy(p.otwory.map((o) => o.id))}.`);
      const v = jakoLiczba(wartosc, gdzie);
      const po = c === 'r' ? zmienPromien(p, b, v) : c === 'x' || c === 'y' || c === 'b' || c === 'h' ? ustawOtwor(p, b, { [c]: v }) : null;

      if (!po) throw new BladNarzedzia(zdanie`Otwór ma pola x, y (od lewego dolnego rogu ściany do rogu otworu), b, h, a okrągły x, y, r.`);

      if (po === p) throw new BladNarzedzia(zdanie`Otwór ${cudze(b)} nie zmieściłby się w betonie.`);

      return po;
    }

    if (a === 'obrys' && b !== undefined && (c === 'x' || c === 'y')) {
      const n = p.obrys.find((v) => v.id === b);

      if (!n) throw new BladNarzedzia(zdanie`Nie ma naroża ${cudze(b)}. Są: ${idy(p.obrys.map((v) => v.id))}.`);

      return przesunNaroze(p, b, { ...n, [c]: jakoLiczba(wartosc, gdzie) });
    }

    if (a === 'obciazenia' && b !== undefined && c === 'dzialanie') return ustawPochodzenie(p, b, jakoTekst(wartosc, gdzie, ODDZIALYWANIA));

    return ustawPole(p, kroki, wartosc);
  },
  dodaj: (p, rodzaj, dane) => {
    const pusto = czemuNieZmieniono(p);

    if (pusto) throw new BladNarzedzia(pusto);

    if (rodzaj === 'otwor') {
      const { x, y, b, h } = { x: jakoLiczba(dane.x, 'x'), y: jakoLiczba(dane.y, 'y'), b: jakoLiczba(dane.b, 'b'), h: jakoLiczba(dane.h, 'h') };
      const s = udalo(dodajObrys(p, [{ x, y }, { x: x + b, y }, { x: x + b, y: y + h }, { x, y: y + h }]), 'Otwór');

      
      if (s.otwor === null) throw new BladNarzedzia(zdanie`Otwór nie powstał.`);

      return dodana(s.p, s.otwor);
    }

    if (rodzaj === 'podpora') {
      const s = udalo(dodajPodpore(p, punktZ(dane), jakoTekst(dane.rodzaj, 'rodzaj', PODPARCIA[p.praca])), 'Podpora');

      return dodana(s.p, s.id);
    }

    if (rodzaj === 'obciazenie') {
      const zPochodzeniem = (s: { p: Powierzchnia; id: string }) => dodana(dane.dzialanie === undefined ? s.p : ustawPochodzenie(s.p, s.id, jakoTekst(dane.dzialanie, 'dzialanie', ODDZIALYWANIA)), s.id);

      if (dane.P !== undefined) return zPochodzeniem(udalo(dodajSile(p, punktZ(dane), jakoLiczba(dane.P, 'P')), 'Siła'));
      const obszar = Array.isArray(dane.obszar) ? dane.obszar.filter(jestPolami).map(punktZ) : null;

      return zPochodzeniem(udalo(dodajRozlozone(p, obszar?.[0] ?? punktZ(dane), jakoLiczba(dane.q, 'q'), obszar), 'Obciążenie'));
    }

    if (rodzaj === 'pret' && p.praca === 'tarcza') {
      const k = p.kratownica ?? podpowiedziana(p)?.kratownica;

      if (!k) throw new BladNarzedzia(zdanie`W tej ścianie nie da się ułożyć kratownicy.`);
      const koniec = (v: Json): string | Punkt => (jestTekstem(v) ? v : jestPolami(v) ? punktZ(v) : udalo<Punkt>(null, 'Koniec pręta'));
      const nowa = dodajPretKratownicy(k, koniec(dane.od), koniec(dane.do));

      return dodana({ ...p, kratownica: nowa }, nowa.prety.at(-1)!.id);
    }

    return nieDodaje(p.praca === 'tarcza' ? 'Ściana' : 'Płyta', p.praca === 'tarcza' ? ['otwor', 'podpora', 'obciazenie', 'pret'] : ['otwor', 'podpora', 'obciazenie'])(rodzaj);
  },
  usun: (p, id) => {
    const po = usun(p, id);

    if (JSON.stringify(po) === JSON.stringify(p)) throw new BladNarzedzia(zdanie`Nie ma ${cudze(id)}. Są: ${idy([...p.otwory, ...p.podpory, ...p.obciazenia].map((v) => v.id))}.`);

    return po;
  },
};
