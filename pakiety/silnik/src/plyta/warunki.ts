/**
 * Warunki konstrukcyjne płyt według 9.3 i to z 4.4.1, co dla płyt jest inne niż dla belek. Każdy warunek to jedna funkcja, która wybiera
 * najgorsze miejsce i na żądanie zapisuje kroki. Załącznik krajowy zostawia w 9.3 wartości zalecane.
 */
import { DOMYSLNE } from '../domyslne.ts';
import type { Model, Sekcja } from '../model.ts';
import { zaokraglijX } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import { otulinaPlyty } from '../otulina.ts';
import { czyNaZimno } from '../pozar/materialy.ts';
import { ogienPlyty, type PowodSwobodnej } from '../pozar/plyty-i-slupy.ts';
import { minimumPodluzne } from '../sgn/konstrukcja.ts';
import { miejscaWymiarowania } from '../sgn/wymiarowanie.ts';
import { fyd, nieDotyczy, pl, polePretow, polozeniePreta, sprawdzenie, tex, wGore, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { jestPretemPrzesla } from '../sgn/pret-przesla.ts';
import { warunkiGrup, zakotwieniaGrup } from '../sgn/zakotwienie.ts';
import { dlugoscZaLicem, koniecPreta } from '../sgn/zakotwienie-podpory.ts';
import { nosnoscZginania } from '../sgn/zginanie.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import { krotszeNizPlyta } from './krotkie-przeslo.ts';
import { krotkieRysy, krotkiKrzyzulec, krotkiSciag, silaSciagu } from './krotkie-warunki.ts';
import { poleNaMetr } from './model.ts';
import type { Plyta } from './schemat.ts';
import { DUZE_WYROWNANIE, sprawdzMetode } from './wyrownanie.ts';

export interface KontekstPlyty {
  plyta: Plyta;
  model: Model;
  obwiednia: Obwiednia;
  wyrownanie?: number;
}

type Warunek = (k: KontekstPlyty, slad?: Krok[]) => Sprawdzenie;

const STRONY = ['dol', 'gora'] as const;
const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };
const NAZWA_PRETOW: Record<Strona, string> = { dol: 'dolnych', gora: 'górnych' };
const wDol10 = (mm: number): number => Math.floor(mm / 10) * 10;

/** Rozstaw prętów o tej średnicy, który daje podane pole, mm. */
export const rozstawNaPole = (srednica: number, As: number): number => (Math.PI * srednica ** 2 * 1000) / (4 * As);

const najgorszy = <T>(lista: readonly T[], wykorzystanie: (e: T) => number): T | undefined =>
  lista.reduce<T | undefined>((naj, e) => (naj === undefined || wykorzystanie(e) > wykorzystanie(naj) ? e : naj), undefined);

const momentStrony = ({ Mmin, Mmax }: Obwiednia, strona: Strona, i: number): number => (strona === 'dol' ? Mmax[i]! : -Mmin[i]!);

/** Sekcje, w których ta strona jest rozciągana, i miejsce największego momentu w każdej. */
function rozciagane({ model, obwiednia }: KontekstPlyty, strona: Strona): { sekcja: Sekcja; x: number }[] {
  const skala = obwiednia.Mmax.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(obwiednia.Mmin[i]!)), 0);
  return model.sekcje.flatMap((sekcja) => {
    let naj = -1;
    model.sekcjaStacji.forEach((s, i) => {
      if (s === sekcja.indeks && (naj < 0 || momentStrony(obwiednia, strona, i) > momentStrony(obwiednia, strona, naj))) naj = i;
    });
    return naj >= 0 && momentStrony(obwiednia, strona, naj) > 1e-6 * skala ? [{ sekcja, x: model.x[naj]! }] : [];
  });
}

/** Największa przerwa między sąsiednimi prętami tej strony, w osiach, mm. Bez prętów nieskończona. */
function przerwa(model: Model, sekcja: Sekcja, strona: Strona): number {
  const grupy = [...new Set(sekcja.prety.filter((p) => polozeniePreta(model, p) === strona).map((p) => p.indeksGrupy))];
  if (grupy.length === 0) return Infinity;
  const z = sekcja.prety.filter((p) => grupy.includes(p.indeksGrupy)).map((p) => p.z).sort((a, b) => a - b);
  return z.length === 1 ? 1000 : Math.max(...z.slice(1).map((v, i) => v - z[i]!));
}

const zbrojenieMinimalne: Warunek = (k, slad) => {
  const { model } = k;
  const { beton28: { fctm }, stal: { fyk } } = model;
  const opis = { id: 'plyta-zbrojenieMinimalne', nazwa: 'Najmniejsze zbrojenie główne', grupa: 'konstrukcja', punkt: '9.3.1.1(1), 9.2.1.1(1) (9.1N)', warunek: 'min', jednostka: 'cm²/m' } as const;
  const n = najgorszy(STRONY.flatMap((strona) => rozciagane(k, strona).map(({ sekcja, x }) => ({ strona, sekcja, x, ...minimumPodluzne(model, sekcja, strona) }))), (c) => c.min / c.As);
  if (!n) return nieDotyczy({ ...opis, opis: 'Płyta nie jest zginana.' });
  slad?.push({
    symbol: 'A_{s,min}', punkt: opis.punkt, jednostka: 'mm²/m', wynik: n.min,
    opis: 'Tyle prętów musi być w metrze płyty, żeby nie pękła nagle zaraz po zarysowaniu.',
    wzor: String.raw`A_{s,min} = \max(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013) \cdot b \cdot d`,
    podstawienie: String.raw`\max(0{,}26 \cdot \frac{${tex(fctm, 3)}}{${tex(fyk)}}; 0{,}0013) \cdot ${tex(n.bt, 0)} \cdot ${tex(n.d)}`,
  });
  const srednica = model.projekt.zbrojenie.prety.find((g) => g.polozenie === n.strona)?.srednica ?? 8;
  return sprawdzenie({
    ...opis, wartosc: n.As / 100, granica: n.min / 100, x: n.x,
    opis: {
      dobrze: `Prętów ${NAZWA_PRETOW[n.strona]} jest dość, żeby płyta nie pękła nagle po zarysowaniu.`,
      zle: `W x = ${pl(n.x, 2)} m jest za mało prętów ${NAZWA_PRETOW[n.strona]}. Daj tam co najmniej ⌀${pl(srednica)} co ${pl(wDol10(rozstawNaPole(srednica, n.min)))} mm.`,
    },
  });
};

/** 9.3.1.1(3). Gęściej tam, gdzie moment jest największy albo stoi siła skupiona. */
const najwiekszyRozstaw = (h: number, najwiekszyMoment: boolean): number => (najwiekszyMoment ? Math.min(2 * h, 250) : Math.min(3 * h, 400));

const rozstawPretow: Warunek = (k, slad) => {
  const { model, obwiednia } = k;
  const { h } = model.geometria;
  const opis = { id: 'plyta-rozstawPretow', nazwa: 'Największy rozstaw prętów głównych', grupa: 'konstrukcja', punkt: '9.3.1.1(3)', warunek: 'max', jednostka: 'mm' } as const;
  const wMiejscu = (i: number, strona: Strona, wazne: boolean) => {
    const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
    return { strona, wazne, x: model.x[i]!, rozstaw: przerwa(model, sekcja, strona), max: najwiekszyRozstaw(h, wazne) };
  };
  const najwieksze = miejscaWymiarowania(model).flatMap(({ strona, od, do: dokad }) => {
    let naj = -1;
    model.x.forEach((x, i) => {
      if (x >= od - 1e-9 && x <= dokad + 1e-9 && (naj < 0 || momentStrony(obwiednia, strona, i) > momentStrony(obwiednia, strona, naj))) naj = i;
    });
    return naj >= 0 && momentStrony(obwiednia, strona, naj) > 1e-6 ? [wMiejscu(naj, strona, true)] : [];
  });
  const podSila = model.projekt.obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [wMiejscu(Math.max(0, model.x.findIndex((x) => x >= o.x - 1e-6)), 'dol', true)] : []));
  const wszedzie = STRONY.flatMap((strona) => rozciagane(k, strona).map(({ sekcja, x }) => ({ strona, wazne: false, x, rozstaw: przerwa(model, sekcja, strona), max: najwiekszyRozstaw(h, false) })));
  const n = najgorszy([...najwieksze, ...podSila, ...wszedzie], (c) => c.rozstaw / c.max);
  if (!n) return nieDotyczy({ ...opis, opis: 'Płyta nie jest zginana.' });
  slad?.push({
    symbol: 's_{max}', punkt: opis.punkt, jednostka: 'mm', wynik: n.max,
    opis: n.wazne ? 'W miejscu największego momentu i pod siłą skupioną pręty stoją gęściej.' : 'Poza miejscami największego momentu pręty mogą stać rzadziej.',
    wzor: n.wazne ? String.raw`s_{max} = \min(2 \cdot h; 250)` : String.raw`s_{max} = \min(3 \cdot h; 400)`,
    podstawienie: String.raw`\min(${n.wazne ? 2 : 3} \cdot ${tex(h, 0)}; ${n.wazne ? 250 : 400})`,
  });
  return sprawdzenie({
    ...opis, wartosc: Number.isFinite(n.rozstaw) ? n.rozstaw : 1000, granica: n.max, x: n.x,
    opis: {
      dobrze: 'Pręty stoją dość gęsto, żeby obciążenie rozłożyło się na kilka z nich.',
      zle: Number.isFinite(n.rozstaw)
        ? `Pręty ${NAZWA[n.strona]} w x = ${pl(n.x, 2)} m stoją co ${pl(n.rozstaw)} mm. Zagęść je do najwyżej ${pl(wDol10(n.max))} mm.`
        : `W x = ${pl(n.x, 2)} m płyta nie ma prętów ${NAZWA_PRETOW[n.strona]}, a jest tam rozciągana. Dodaj je co najwyżej co ${pl(wDol10(n.max))} mm.`,
    },
  });
};

/** Najwięcej prętów po jednej stronie w całej płycie, mm²/m. */
const najwiecejGlownych = (model: Model): number => Math.max(...model.sekcje.flatMap((s) => STRONY.map((strona) => polePretow(model, s, strona))));

const zbrojenieRozdzielcze: Warunek = ({ plyta, model }, slad) => {
  const { rozdzielcze } = plyta.zbrojenie;
  const [jest, glowne] = [poleNaMetr(rozdzielcze), najwiecejGlownych(model)];
  const min = 0.2 * glowne;
  slad?.push({
    symbol: 'A_{s,r}', punkt: '9.3.1.1(2)', jednostka: 'mm²/m', wynik: min,
    opis: 'Pręty rozdzielcze to co najmniej jedna piąta głównych. Rozkładają obciążenie na boki i trzymają pręty główne na miejscu.',
    wzor: String.raw`A_{s,r} = 0{,}2 \cdot A_{s}`, podstawienie: String.raw`0{,}2 \cdot ${tex(glowne)}`,
  });
  return sprawdzenie({
    id: 'plyta-zbrojenieRozdzielcze', nazwa: 'Pręty rozdzielcze', grupa: 'konstrukcja', punkt: '9.3.1.1(2)', warunek: 'min', jednostka: 'cm²/m',
    wartosc: jest / 100, granica: min / 100, x: null,
    opis: {
      dobrze: 'Prętów rozdzielczych jest co najmniej jedna piąta głównych.',
      zle: `Prętów rozdzielczych jest za mało. Daj co najmniej ⌀${pl(rozdzielcze.srednica)} co ${pl(wDol10(rozstawNaPole(rozdzielcze.srednica, min)))} mm.`,
    },
  });
};

const rozstawRozdzielczych: Warunek = ({ plyta, model }, slad) => {
  const { h } = model.geometria;
  // Idą wzdłuż całej płyty, więc przechodzą też przez miejsca największego momentu.
  const max = Math.min(3 * h, 400);
  slad?.push({
    symbol: 's_{r,max}', punkt: '9.3.1.1(3)', jednostka: 'mm', wynik: max,
    opis: 'Największy rozstaw prętów rozdzielczych w miejscu największego momentu.',
    wzor: String.raw`s_{r,max} = \min(3 \cdot h; 400)`, podstawienie: String.raw`\min(3 \cdot ${tex(h, 0)}; 400)`,
  });
  return sprawdzenie({
    id: 'plyta-rozstawRozdzielczych', nazwa: 'Największy rozstaw prętów rozdzielczych', grupa: 'konstrukcja', punkt: '9.3.1.1(3)', warunek: 'max', jednostka: 'mm',
    wartosc: plyta.zbrojenie.rozdzielcze.rozstaw, granica: max, x: null,
    opis: { dobrze: 'Pręty rozdzielcze stoją dość gęsto.', zle: `Zagęść pręty rozdzielcze do najwyżej ${pl(wDol10(max))} mm.` },
  });
};

/** Otulina prętów głównych. W płycie klasa konstrukcji maleje o 1, tablica 4.3N, bo położenie prętów nie zależy od kolejności robót. */
const otulina: Warunek = ({ plyta, model }, slad) => {
  const { srodowisko: { ekspozycja, okresUzytkowania = DOMYSLNE.okresUzytkowania }, zbrojenie: z } = plyta;
  const { przyczepnosc: fi, trwalosc, klasaKonstrukcji: klasa, odchylka, wymagana: min } = otulinaPlyty(plyta, model.beton28.fck);
  slad?.push({
    symbol: 'c_{min,dur}', punkt: '4.4.1.2(5), tabl. 4.3N i 4.4N', jednostka: 'mm', wynik: trwalosc,
    opis: `Otulina chroniąca stal przed korozją w klasie ${ekspozycja}, dla budynku na ${okresUzytkowania} lat i klasy konstrukcji S${klasa}. Płyta ma klasę o jeden niższą niż belka.`,
    wzor: String.raw`c_{min,dur} = f(${ekspozycja}, S${klasa})`, podstawienie: tex(trwalosc),
  }, {
    symbol: 'c_{nom}', punkt: '4.4.1.1(2) (4.1), (4.2)', jednostka: 'mm', wynik: min,
    opis: 'Potrzebna otulina prętów głównych.',
    wzor: String.raw`c_{nom} = \max(\phi; c_{min,dur}; 10) + \Delta c_{dev}`, podstawienie: String.raw`\max(${tex(fi)}; ${tex(trwalosc)}; 10) + ${tex(odchylka)}`,
  });
  return sprawdzenie({
    id: 'plyta-otulina', nazwa: 'Otulina', grupa: 'konstrukcja', punkt: '4.4.1 (4.1), tabl. 4.3N', warunek: 'min', jednostka: 'mm', wartosc: z.otulina, granica: min, x: null,
    opis: {
      dobrze: `Otulina wystarcza w klasie ekspozycji ${ekspozycja}.`,
      zle: `Zwiększ otulinę do co najmniej ${pl(Math.ceil(min))} mm. ${fi > trwalosc ? `Wymaga tego przyczepność prętów ⌀${pl(fi)}.` : `Wymaga tego klasa ekspozycji ${ekspozycja}.`}`,
    },
  });
};

/** Przęsło widziane od jednej ze swoich podpór. */
interface Oparcie {
  podpora: Podpora;
  /** 1 = przęsło jest na prawo od podpory, -1 = na lewo. */
  znak: 1 | -1;
  /** Oś drugiej podpory, m. */
  sasiad: number;
  lico: number;
  /** Płyta kończy się na tej podporze. */
  skrajna: boolean;
}

function oparcia(model: Model): Oparcie[] {
  const od = [...model.projekt.belka.podpory].sort((a, b) => a.x - b.x);
  return od.flatMap((podpora, i) => ([1, -1] as const).flatMap((znak) => {
    const sasiad = od[i + znak];
    const { lico_m, belkaBiegnieTylkoW } = oparcieWModelu(model, podpora);
    return sasiad ? [{ podpora, znak, sasiad: sasiad.x, lico: lico_m[znak], skrajna: belkaBiegnieTylkoW === znak }] : [];
  }));
}

/** Najwięcej dolnych prętów w przęśle, mm²/m. Sekcja o jednakowych prętach może przechodzić nad podporą, więc liczy się każda, która wchodzi w przęsło. */
const dolneWPrzesle = (model: Model, { podpora, sasiad }: Oparcie): number => {
  const [a, b] = [Math.min(podpora.x, sasiad), Math.max(podpora.x, sasiad)];
  return Math.max(0, ...model.sekcje.filter((s) => s.odX < b - 1e-6 && s.doX > a + 1e-6).map((s) => polePretow(model, s, 'dol')));
};

/** O ile pręt wchodzi za lico podpory, mm. */
function zaLicem({ belka, zbrojenie }: Plyta, { podpora, znak, lico, skrajna }: Oparcie, g: { odX: number; doX: number }): number {
  if (skrajna && (znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc)) return dlugoscZaLicem(podpora, zbrojenie.otulina);
  return (znak > 0 ? lico - g.odX : g.doX - lico) * 1000;
}

/**
 * Czy pręt wchodzi za lico co najmniej na `zapas`, mm. Podpora skrajna o szerokości 0 nie ma podanej szerokości, więc tak jak w belce wystarczy,
 * że pręt dochodzi do osi.
 */
const dochodzi = (plyta: Plyta, o: Oparcie, g: { odX: number; doX: number }, zapas: number): boolean =>
  zaLicem(plyta, o, g) >= (o.skrajna && o.podpora.szerokosc === 0 ? -plyta.zbrojenie.otulina : zapas);

const doprowadzeniePretow: Warunek = ({ plyta, model }, slad) => {
  const lbd = zakotwieniaGrup(model);
  const opis = { id: 'plyta-doprowadzeniePretow', nazwa: 'Pręty dolne doprowadzone do podpór', grupa: 'konstrukcja', punkt: '9.3.1.2(1), 9.2.1.5', warunek: 'min', jednostka: 'cm²/m' } as const;
  const n = najgorszy(oparcia(model).flatMap((o) => {
    const wPolowie = dolneWPrzesle(model, o);
    if (wPolowie === 0) return [];
    const czesc = o.skrajna ? 0.5 : 0.25;
    const jest = plyta.zbrojenie.prety.reduce((As, g, nr) => (g.polozenie === 'dol' && jestPretemPrzesla({ od: g.odX, do: g.doX }, { lico: o.lico, drugiKoniec: o.sasiad }, lbd[nr] ?? Infinity)
      && dochodzi(plyta, o, g, (o.skrajna ? 0 : 10 * g.srednica) - 1e-6) ? As + poleNaMetr(g) : As), 0);
    return [{ o, wPolowie, czesc, jest }];
  }), (c) => (c.czesc * c.wPolowie) / c.jest);
  if (!n) return nieDotyczy({ ...opis, opis: 'Płyta nie ma prętów dolnych między podporami.' });
  const potrzeba = n.czesc * n.wPolowie;
  slad?.push({
    symbol: 'A_{s,podp}', punkt: opis.punkt, jednostka: 'mm²/m', wynik: potrzeba,
    opis: n.o.skrajna ? 'Do podpory skrajnej dochodzi co najmniej połowa dolnych prętów z przęsła.' : 'Poza lico podpory pośredniej wchodzi co najmniej jedna czwarta dolnych prętów z przęsła, na 10 średnic.',
    wzor: String.raw`A_{s,podp} = ${tex(n.czesc, 2)} \cdot A_{s,przeslo}`, podstawienie: String.raw`${tex(n.czesc, 2)} \cdot ${tex(n.wPolowie)}`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.jest / 100, granica: potrzeba / 100, x: n.o.podpora.x,
    opis: {
      dobrze: 'Do każdej podpory dochodzi dość prętów dolnych.',
      zle: `Do podpory ${n.o.podpora.id} dochodzi za mało prętów dolnych. Przedłuż poza jej lico co ${n.czesc === 0.5 ? 'drugi' : 'czwarty'} pręt z przęsła.`,
    },
  });
};

const zakotwienieNaPodporze: Warunek = ({ plyta, model, obwiednia }, slad) => {
  const opis = { id: 'plyta-zakotwienieNaPodporze', nazwa: 'Zakotwienie prętów na podporze skrajnej', grupa: 'konstrukcja', punkt: '9.3.1.2(1), 9.2.1.4(2) (9.3)', warunek: 'max', jednostka: 'mm' } as const;
  const skrajne = oparcia(model).filter((o) => o.skrajna && oparta(o.podpora));
  if (skrajne.length === 0) return nieDotyczy({ ...opis, opis: 'Płyta nie kończy się na podporze przegubowej.' });
  if (skrajne.every((o) => o.podpora.szerokosc === 0)) return nieDotyczy({ ...opis, opis: 'Podpory skrajne mają szerokość 0. Wpisz szerokość podparcia, żeby sprawdzić zakotwienie.' });
  const warunki = warunkiGrup(model);
  const n = najgorszy(skrajne.filter((o) => o.podpora.szerokosc > 0).flatMap((o) => {
    const os = zaokraglijX(o.podpora.x);
    const i = o.znak > 0 ? model.x.lastIndexOf(os) : model.x.indexOf(os);
    const V = Math.max(Math.abs(obwiednia.Vmin[i]!), Math.abs(obwiednia.Vmax[i]!));
    const grupy = plyta.zbrojenie.prety.flatMap((g, nr) => (g.polozenie === 'dol' && zaLicem(plyta, o, g) > 0 ? [{ g, nr }] : []));
    const As = grupy.reduce((s, { g }) => s + poleNaMetr(g), 0);
    // Płyta nie ma strzemion, więc a_l = d (9.3.1.1(4)), a ramię to 0,9·d.
    const zKrzyzulca = V / 0.9;
    const sciag = silaSciagu({ plyta, model, obwiednia }, o.podpora, o.znak);
    const calySciag = sciag !== null && sciag.F > zKrzyzulca;
    const F = calySciag ? sciag.F : zKrzyzulca;
    const sigmaSd = As > 0 ? (F * 1e3) / As : Infinity;
    if (As === 0) return [{ o, V, F, calySciag, As, sigmaSd, nr: -1, dostepne: 0, koniec: { lbd: 1, dostepne: 0, zagiety: false } }];
    return grupy.map(({ g, nr }) => {
      const dostepne = zaLicem(plyta, o, g);
      return { o, V, F, calySciag, As, sigmaSd, nr, dostepne, koniec: koniecPreta(model, nr, warunki[nr]!, sigmaSd, dostepne, o.podpora.zakotwienie !== undefined) };
    });
  }), (c) => c.koniec.lbd / c.koniec.dostepne)!;
  const { podpora } = n.o;
  if (n.nr < 0) {
    return sprawdzenie({ ...opis, wartosc: 100, granica: 0, x: podpora.x, opis: { dobrze: '', zle: `Żaden pręt dolny nie wchodzi za lico podpory ${podpora.id}. Przedłuż pręty do końca płyty.` } });
  }
  if (slad) {
    slad.push(n.calySciag ? {
      symbol: 'F_{Ed}', punkt: '9.7(3)', jednostka: 'kN/m', wynik: n.F, opis: `Krótkie przęsło działa jak tarcza, więc pręty dolne ciągną do samej podpory ${podpora.id} pełną siłą i całą trzeba tam zakotwić.`,
      wzor: 'F_{Ed} = F_t', ...podstaw`${wpisz(Liczba.zRachunku('Siła w ściągu', n.F, 'kN/m', [Liczba.dane(plyta).grubosc]))}`,
    } : {
      symbol: 'F_{Ed}', punkt: '9.2.1.4(2) (9.3), 9.3.1.1(4)', jednostka: 'kN/m', wynik: n.F,
      opis: `Siła, którą pręty dolne mają zakotwioną nad podporą ${podpora.id}, choć moment jest tam zerowy. W płycie bez strzemion a_l = d, a z = 0,9·d.`,
      wzor: String.raw`F_{Ed} = |V_{Ed}| \cdot \frac{a_l}{z}`, podstawienie: String.raw`${tex(n.V, 2)} \cdot \frac{1}{0{,}9}`,
    }, {
      symbol: String.raw`\sigma_{sd}`, punkt: '8.4.3(2)', jednostka: 'MPa', wynik: n.sigmaSd,
      opis: 'Naprężenie w prętach w licu podpory.', wzor: String.raw`\sigma_{sd} = \frac{F_{Ed}}{A_s}`, podstawienie: String.raw`\frac{${tex(n.F, 2)} \cdot 10^{3}}{${tex(n.As)}}`,
    });
    koniecPreta(model, n.nr, warunki[n.nr]!, n.sigmaSd, n.dostepne, podpora.zakotwienie !== undefined, slad);
  }
  const { lbd, dostepne, zagiety } = n.koniec;
  const wynik = sprawdzenie({
    ...opis, wartosc: lbd, granica: dostepne, x: podpora.x,
    opis: {
      dobrze: zagiety ? `Prosty pręt się nie mieści: potrzeba ${pl(lbd)} mm, a nad podporą ${podpora.id} jest ${pl(n.dostepne)} mm. Zagnij pręty dolne w górę.` : 'Pręty dolne mieszczą potrzebną długość nad podporą.',
      zle: `Nad podporą ${podpora.id} pręty dolne nie mają gdzie się zakotwić: potrzeba ${pl(lbd)} mm za licem. Poszerz oparcie albo wpisz przy podporze, jak daleko pręty za nią wchodzą.`,
    },
  });
  return zagiety && wynik.status === 'spelnione' ? { ...wynik, status: 'blisko' } : wynik;
};

const pretyPrzyKrawedzi: Warunek = ({ plyta, model, obwiednia }, slad) => {
  const opis = { id: 'plyta-pretyPrzyKrawedzi', nazwa: 'Pręty górne przy krawędzi', grupa: 'konstrukcja', punkt: '9.3.1.2(2)', warunek: 'min', jednostka: 'kNm/m' } as const;
  const n = najgorszy(oparcia(model).filter((o) => o.skrajna && oparta(o.podpora)).flatMap((o) => {
    let M = 0;
    model.x.forEach((x, i) => { if ((x - o.podpora.x) * (x - o.sasiad) <= 1e-9) M = Math.max(M, obwiednia.Mmax[i]!); });
    if (M <= 0) return [];
    const zasieg = o.lico + o.znak * 0.2 * Math.abs(o.sasiad - o.podpora.x);
    const dosc = new Set(plyta.zbrojenie.prety.flatMap((g, nr) => (g.polozenie === 'gora' && dochodzi(plyta, o, g, 1e-6)
      && (o.znak > 0 ? g.doX >= zasieg - 1e-6 : g.odX <= zasieg + 1e-6) ? [nr] : [])));
    const os = zaokraglijX(o.podpora.x);
    const sekcja = model.sekcje[model.sekcjaStacji[o.znak > 0 ? model.x.lastIndexOf(os) : model.x.indexOf(os)]!]!;
    const MRd = nosnoscZginania(model, { ...sekcja, prety: sekcja.prety.filter((p) => dosc.has(p.indeksGrupy)) }, 'gora').MRd;
    return [{ o, M, MRd, wysieg: 0.2 * Math.abs(o.sasiad - o.podpora.x) }];
  }), (c) => (0.25 * c.M) / c.MRd);
  if (!n) return nieDotyczy({ ...opis, opis: 'Płyta nie kończy się na podporze przegubowej.' });
  const potrzeba = 0.25 * n.M;
  slad?.push({
    symbol: 'M_{kr}', punkt: opis.punkt, jednostka: 'kNm/m', wynik: potrzeba,
    opis: 'Moment, na który zbroi się górę płyty przy krawędzi: jedna czwarta największego momentu w przęśle. Pręty sięgają od lica na 0,2 rozpiętości.',
    wzor: String.raw`M_{kr} = 0{,}25 \cdot M_{przeslo}`, podstawienie: String.raw`0{,}25 \cdot ${tex(n.M, 2)}`,
  });
  const d = model.geometria.h - plyta.zbrojenie.otulina - 4;
  const srednica = plyta.zbrojenie.prety.find((g) => g.polozenie === 'gora')?.srednica ?? 8;
  const rozstaw = Math.min(wDol10(rozstawNaPole(srednica, (potrzeba * 1e6) / (0.9 * d * fyd(model)))), wDol10(najwiekszyRozstaw(model.geometria.h, false)));
  return sprawdzenie({
    ...opis, wartosc: n.MRd, granica: potrzeba, x: n.o.podpora.x,
    opis: {
      dobrze: 'Pręty górne zatrzymają rysę, która powstaje przy krawędzi, gdy ściana albo belka trzyma koniec płyty.',
      zle: `Przy podporze ${n.o.podpora.id} jest za mało prętów górnych. Daj co najmniej ⌀${pl(srednica)} co ${pl(rozstaw)} mm, od podpory na ${wGore(n.wysieg, 2)} m w głąb płyty.`,
    },
  });
};

export function jakSwobodnaWOgniu({ plyta, model, wyrownanie = 0 }: Pick<KontekstPlyty, 'plyta' | 'model' | 'wyrownanie'>): PowodSwobodnej | null {
  const przesel = plyta.belka.podpory.length - 1;
  if (przesel < 2) return 'jednoPrzeslo';
  if (przesel === 2) return 'dwaPrzesla';
  if (czyNaZimno(model.stal, { stalNaZimno: null })) return 'stalNaZimno';
  if (wyrownanie > DUZE_WYROWNANIE) return 'wyrownaneMomenty';
  return plyta.odpornosc !== undefined && plyta.odpornosc > 60 ? 'klasaPonad60' : null;
}

const wyrownanieMomentow: Warunek = ({ model }, slad) => sprawdzMetode(model, slad);

const odpornoscOgniowa: Warunek = (k, slad) => {
  const { plyta } = k;
  const dolne = plyta.zbrojenie.prety.filter((g) => g.polozenie === 'dol').map((g) => g.srednica);
  return ogienPlyty({ grubosc: plyta.grubosc, otulina: plyta.zbrojenie.otulina, srednica: dolne.length > 0 ? Math.min(...dolne) : 0, wymagana: plyta.odpornosc ?? 30, jakSwobodna: jakSwobodnaWOgniu(k) }, slad);
};

/** Wysokość użyteczna w miejscu, do rad o zginaniu. */
export const dWMiejscu = (model: Model, i: number, strona: Strona): number =>
  wysokoscUzyteczna(model, model.sekcje[model.sekcjaStacji[i]!]!, strona) || model.geometria.h - model.projekt.zbrojenie.otulina - 4;

const WARUNKI = {
  'plyta-zbrojenieMinimalne': zbrojenieMinimalne, 'plyta-rozstawPretow': rozstawPretow, 'plyta-zbrojenieRozdzielcze': zbrojenieRozdzielcze,
  'plyta-rozstawRozdzielczych': rozstawRozdzielczych, 'plyta-otulina': otulina, 'plyta-doprowadzeniePretow': doprowadzeniePretow,
  'plyta-zakotwienieNaPodporze': zakotwienieNaPodporze, 'plyta-pretyPrzyKrawedzi': pretyPrzyKrawedzi,
  'pozar-plyta': odpornoscOgniowa, 'plyta-wyrownanie': wyrownanieMomentow,
} satisfies Record<string, Warunek>;

const POZA_9_3: ReadonlySet<string> = new Set(['plyta-otulina', 'pozar-plyta', 'plyta-wyrownanie']);
const wybrany = (id: string, { plyta }: KontekstPlyty): boolean => (id === 'pozar-plyta' ? plyta.odpornosc !== undefined : id !== 'plyta-wyrownanie' || plyta.metoda === 'plastyczna');

const KROTKIE = { 'plyta-krotkiSciag': krotkiSciag, 'plyta-krotkiKrzyzulec': krotkiKrzyzulec, 'plyta-krotkieRysy': krotkieRysy } satisfies Record<string, (k: KontekstPlyty, slad?: Krok[]) => Sprawdzenie | null>;

export const warunkiPlyty = (k: KontekstPlyty): Sprawdzenie[] =>
  [...Object.values(KROTKIE).flatMap((w) => w(k) ?? []), ...Object.entries<Warunek>(WARUNKI).flatMap(([id, w]) => (wybrany(id, k) ? [w(k)] : []))];

/** Najgrubsza płyta budynku, której nie trzeba sprawdzać na rysy, 7.3.3(1), mm. */
const BEZ_SPRAWDZANIA_RYS = 200;

/**
 * Czy rys nie trzeba sprawdzać, 7.3.3(1): płyta do 200 mm, bez rozciągania siłą podłużną, spełnia wszystkie wymagania 9.3. Otulina jest z 4.4.1,
 * więc o tym nie decyduje, a największe zbrojenie, 9.3.1.1(1), sprawdza warunek wspólny z belką.
 */
export function bezSprawdzaniaRys({ plyta, model, obwiednia }: KontekstPlyty, sprawdzenia: readonly Sprawdzenie[]): boolean {
  const z93 = sprawdzenia.filter((s) => (s.id in WARUNKI && !POZA_9_3.has(s.id)) || s.id === 'zbrojenieMaksymalne');
  return krotszeNizPlyta(plyta).length === 0 && model.geometria.h <= BEZ_SPRAWDZANIA_RYS && z93.every((s) => s.status !== 'przekroczone') && !obwiednia.N?.max.some((N) => N > 1e-6);
}

/** Warunek na rysy w płycie, której nie trzeba na nie sprawdzać. Policzone liczby zostają. */
export function rysyNieWymagane(s: Sprawdzenie): Sprawdzenie {
  if (s.id !== 'sgu-rysa' && !s.id.startsWith('sgu-as-min')) return s;
  const wstep = `Płyta do ${BEZ_SPRAWDZANIA_RYS} mm, która spełnia wymagania 9.3, nie wymaga sprawdzania rys (7.3.3(1))`;
  const opis = s.id !== 'sgu-rysa' ? `${wstep}, a więc i zbrojenia na rysy z 7.3.2. Tylko informacja: z wzoru (7.1) wychodzi ${wGore(s.granica / 100, 2)} cm²/m.`
    : `${wstep}. Tylko informacja: ${s.wartosc > 0 ? `policzona rysa ma ${pl(s.wartosc, 2)} mm przy dopuszczalnych ${pl(s.granica, 1)} mm.` : 'pod stałym obciążeniem nie ma otwartych rys.'}`;
  return { ...s, status: 'nieDotyczy', opis };
}

/** null = to nie jest warunek płyty, tylko sprawdzenie wspólne z belką. */
export function sladWarunkuPlyty(k: KontekstPlyty, id: string): Krok[] | null {
  const warunek = Object.entries<(k: KontekstPlyty, slad?: Krok[]) => Sprawdzenie | null>({ ...WARUNKI, ...KROTKIE }).find(([klucz]) => klucz === id)?.[1];
  if (!warunek) return null;
  const slad: Krok[] = [];
  warunek(k, slad);
  return slad;
}
