import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { ciag, czlon, Liczba, podstaw, takze, Wybor, wpisz, type Czlon, type ZrodloLiczby } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import { geometriaPrzekroju, type Geometria } from '../przekroj/geometria.ts';
import { poleKola, rozmiescPrety, type PretWPrzekroju } from '../przekroj/prety.ts';
import { wysiegi } from '../przekroj/wspolpraca.ts';
import { PASMO, poleNaMetr, projektPlyty } from '../plyta/model.ts';
import type { Plyta } from '../plyta/schemat.ts';
import type { Projekt } from '../schemat.ts';
import type { Krok } from '../wyniki.ts';
import { krokSilyWPretach, OPIS_RAMIENIA } from './kroki-ramienia.ts';
import { tex, type Strona } from './wspolne.ts';
import { kotwica, przebuduj } from './miejsce.ts';
import { zakotwieniaGrup } from './zakotwienie.ts';
import { udzialZakotwienia, type PostacWyczerpania } from './zginanie.ts';
import { zBetonu, zeSladu } from './zrodla.ts';

interface RachunekZginania {
  readonly model: Model;
  readonly sekcja: Sekcja;
  readonly strona: Strona;
  readonly x: number;
  readonly d: number;
  readonly z: number;
  readonly As: number;
  readonly tMax: number;
  readonly silaBetonu: number;
  readonly silaRozciaganych: number;
  readonly silaSciskanych: number;
  readonly srodekRozciaganych: number;
  readonly epsStali: number;
  readonly MRd: number;
  readonly postac: PostacWyczerpania;
  readonly trzymany: (pret: PretWPrzekroju) => boolean;
}

interface PretZeZrodlami {
  readonly pret: PretWPrzekroju;
  readonly t: number;
  readonly ile: number;
  readonly calaGrupa: boolean;
  readonly pole: Liczba;
  readonly zakotwionyCaly: boolean;
  readonly liczba: Liczba;
  readonly odSciskanej: readonly Liczba[];
}

const bezPowtorzen = (zrodla: readonly ZrodloLiczby[]): ZrodloLiczby[] => {
  const widziane = new Map(zrodla.map((q) => [q instanceof Liczba && q.pochodzenie.rodzaj === 'dane' ? q.pochodzenie.sciezka.join('.') : q, q]));

  return [...widziane.values()];
};

const pola = (prety: readonly PretZeZrodlami[]): ZrodloLiczby[] => prety.flatMap((p) => [p.pole, p.liczba]);

const sila = (nazwa: string, N: number, z: readonly ZrodloLiczby[]): Liczba => Liczba.zRachunku(nazwa, N / 1e3, 'kN', z);

function odlegloscOdSciskanej(projekt: Projekt, { indeksGrupy, nr }: PretWPrzekroju, strona: Strona): number {
  const y = rozmiescPrety(projekt)[indeksGrupy]?.[nr]?.y ?? Number.NaN;

  return strona === 'dol' ? projekt.przekroj.h - y : y;
}

interface Uklad {
  readonly projekt: Projekt;
  readonly wRzedzie: (nrGrupy: number, ile: number | null) => number;
}

function ukladBelki(projekt: Projekt): Uklad {
  return {
    projekt,
    wRzedzie: (nrGrupy, ile) => {
      const { liczba, srednica } = projekt.zbrojenie.prety[nrGrupy]!;

      return (ile ?? liczba) * poleKola(srednica);
    },
  };
}

const ukladPlyty = (plyta: Plyta): Uklad => ({ projekt: projektPlyty(plyta), wRzedzie: (nrGrupy) => poleNaMetr(plyta.zbrojenie.prety[nrGrupy]!) });

type Badana = (uklad: Uklad) => readonly number[];

function coZmieniaUklad({ projekt, plyta }: Model, badana: Badana): readonly (readonly Liczba[])[] {
  if (plyta) {
    const { grubosc, zbrojenie } = Liczba.dane(plyta);

    return coZmienia(plyta, [grubosc, zbrojenie.otulina, ...zbrojenie.prety.flatMap((g) => [g.srednica, g.rozstaw])], (p) => badana(ukladPlyty(p)));
  }

  const { przekroj, zbrojenie, materialy } = Liczba.dane(projekt);
  const kandydaci = [...liczbyW(przekroj), zbrojenie.otulina, materialy.kruszywo, ...zbrojenie.prety.flatMap((g) => [g.srednica, g.warstwa, g.liczba]), ...zbrojenie.strzemiona.map((s) => s.srednica)];

  return coZmienia(projekt, kandydaci, (p) => badana(ukladBelki(p)));
}

function poleZakotwione(model: Model, sekcja: Sekcja, { indeksGrupy, As }: PretWPrzekroju): Liczba {
  const { projekt } = model;
  const dane = Liczba.dane(projekt);
  const gdzie = kotwica(model, sekcja.zakotwieniaW_m ?? Number.NaN);
  const kandydaci = [...liczbyW(dane.belka), ...gdzie.dane, ...liczbyW(dane.przekroj), ...liczbyW(dane.zbrojenie), ...liczbyW(dane.parametry)];

  return Liczba.zRachunku('Pole pręta zakotwionego tu tylko w części', As, 'mm²', () => [
    ...new Map(coZmienia(projekt, kandydaci, (p) => {
      const m = przebuduj(model, p);
      const grupa = p.zbrojenie.prety[indeksGrupy]!;

      return [poleKola(grupa.srednica) * udzialZakotwienia(m.kawalki[indeksGrupy]!, zakotwieniaGrup(m)[indeksGrupy]!, gdzie.wModelu(m))];
    }).flat().map((l) => [l.pochodzenie.rodzaj === 'dane' ? l.pochodzenie.sciezka.join('.') : '', l])).values(),
    Wybor.zPola(dane.materialy, 'beton'), Wybor.zPola(dane.materialy, 'stalPodluzna'),
  ]);
}

function rzedyPretow({ prety }: Sekcja): readonly PretWPrzekroju[] {
  const rzedy = new Map<string, PretWPrzekroju>();

  for (const pret of prety) {
    const klucz = `${pret.indeksGrupy}/${pret.y}`;

    if (!rzedy.has(klucz)) rzedy.set(klucz, pret);
  }

  return [...rzedy.values()];
}

function skadPole(model: Model, sekcja: Sekcja, pret: PretWPrzekroju): Pick<PretZeZrodlami, 'pole' | 'liczba' | 'zakotwionyCaly'> {
  const { indeksGrupy, srednica, As } = pret;

  if (model.plyta) {
    const wPlycie = Liczba.dane(model.plyta).zbrojenie.prety[indeksGrupy]!;

    return { zakotwionyCaly: true, liczba: Liczba.przyjeta('O wyniku decyduje pole na metr, a nie liczba prętów', sekcja.prety.filter((p) => p.indeksGrupy === indeksGrupy).length, ''), pole: Liczba.zRachunku('Pole pręta w metrze płyty', As, 'mm²', [wPlycie.srednica, wPlycie.rozstaw]) };
  }

  const grupa = Liczba.dane(model.projekt).zbrojenie.prety[indeksGrupy]!;
  const ktorego = grupa.polozenie === 'gora' ? 'górnego' : 'dolnego';
  const zakotwionyCaly = As === poleKola(srednica);

  return { zakotwionyCaly, liczba: grupa.liczba, pole: zakotwionyCaly ? Liczba.zRachunku(`Pole pręta ${ktorego}`, As, 'mm²', [grupa.srednica]) : poleZakotwione(model, sekcja, pret) };
}

function pretyZeZrodlami(model: Model, sekcja: Sekcja, strona: Strona): PretZeZrodlami[] {
  const { projekt } = model;
  const rzedy = rzedyPretow(sekcja);
  const polozenia = coZmieniaUklad(model, (u) => rzedy.map((pret) => odlegloscOdSciskanej(u.projekt, pret, strona)));

  return rzedy.map((pret, i) => {
    const ile = sekcja.prety.filter((p) => p.indeksGrupy === pret.indeksGrupy && p.y === pret.y).length;

    return { pret, ile, calaGrupa: ile === projekt.zbrojenie.prety[pret.indeksGrupy]!.liczba, ...skadPole(model, sekcja, pret), t: odlegloscOdSciskanej(projekt, pret, strona), odSciskanej: polozenia[i]! };
  });
}

const wJednymRzedzie = (prety: readonly PretZeZrodlami[]): boolean => new Set(prety.map((p) => p.t)).size === 1;

function srodekCiezkosci(model: Model, prety: readonly PretZeZrodlami[], strona: Strona, odKrawedzi: (p: Projekt, t: number) => number): readonly Liczba[] {
  const calePole = ukladBelki(model.projekt);

  const srodek = coZmieniaUklad(model, (u) => {
    const wagi = prety.map(({ pret: { indeksGrupy, As }, ile, calaGrupa, zakotwionyCaly }) => {
      const wRzedzie = u.wRzedzie(indeksGrupy, calaGrupa ? null : ile);

      return zakotwionyCaly ? wRzedzie : (wRzedzie * As * ile) / calePole.wRzedzie(indeksGrupy, ile);
    });

    const moment = prety.reduce((suma, { pret }, i) => suma + wagi[i]! * odlegloscOdSciskanej(u.projekt, pret, strona), 0);

    return [odKrawedzi(u.projekt, moment / wagi.reduce((suma, waga) => suma + waga, 0))];
  }).flat();

  return wJednymRzedzie(prety) ? srodek : [...srodek, ...prety.flatMap((p) => (p.zakotwionyCaly ? [] : [p.pole]))];
}

function geometriaPracujaca({ przekroj }: Projekt, sekcja: Sekcja, strona: Strona): Geometria {
  const polka = sekcja.zwezone?.[strona]?.polka;

  return geometriaPrzekroju(polka ? wysiegi(przekroj).find((w) => w.strona === polka.strona)!.zmien(przekroj, polka.bEff) : przekroj);
}

function sciskanePole(projekt: Projekt, sekcja: Sekcja, strona: Strona, x: number): readonly number[] {
  const { pasma, h } = geometriaPracujaca(projekt, sekcja, strona);

  return pasma.reduce(([pole, moment], { y0, y1, b }) => {
    const [t0, t1] = strona === 'dol' ? [h - y1, h - y0] : [y0, y1];
    const [od, dokad] = [Math.min(t0, x), Math.min(t1, x)];

    return [pole! + b * (dokad - od), moment! + (b * (dokad ** 2 - od ** 2)) / 2];
  }, [0, 0]);
}

function opisStali(postac: PostacWyczerpania, epsPlyniecia: number): string {
  switch (postac) {
    case 'stalPlynie':
      return `Odkształcenie skrajnego pręta przekracza ${tex(epsPlyniecia, 2).replace('{,}', ',')}‰, więc stal płynie, zanim beton się zmiażdży.`;
    case 'przezbrojony':
      return 'Skrajny pręt nie osiąga granicy plastyczności, więc beton miażdży się pierwszy, bez ostrzeżenia. Przekrój jest przezbrojony.';
    case 'brakZbrojenia':
      return 'Po stronie rozciąganej nie ma głównych prętów, więc zginanie przenoszą tylko pozostałe, na krótkim ramieniu.';
    default:
      return postac satisfies never;
  }
}

function polaPretow({ model }: RachunekZginania, prety: readonly PretZeZrodlami[], strona: Strona): Czlon {
  const swoje = prety.filter(({ pret }) => model.projekt.zbrojenie.prety[pret.indeksGrupy]!.polozenie === strona);

  const czlony = [...Map.groupBy(swoje, ({ pret }) => `${pret.srednica}/${pret.As}`).values()].map((takie) => {
    const ile = takie.reduce((suma, q) => suma + q.ile, 0);

    return czlon`${wpisz(Liczba.zRachunku('Liczba prętów', ile, '', takie.map((q) => q.liczba)), 0)} \cdot ${Liczba.zRachunku('Pole pręta', takie[0]!.pret.As, 'mm²', takie.map((q) => q.pole))}`;
  });

  const [pierwszy, ...reszta] = czlony;

  return pierwszy ? ciag([pierwszy, ...reszta], ' + ') : wpisz(Liczba.przyjeta('Po tej stronie nie ma prętów', 0, 'mm²'), 0);
}

export function opiszZginanie(r: RachunekZginania, slad: Krok[]): void {
  const { model, sekcja, strona, x } = r;
  const { beton: { epsCu2, epsC2 }, stal: { Es }, projekt } = model;
  const dane = Liczba.dane(projekt);
  const [fcd, fyd] = [zeSladu(slad, 'f_{cd}'), zeSladu(slad, 'f_{yd}')];
  const prety = pretyZeZrodlami(model, sekcja, strona);
  const szerokosci = model.plyta ? [Liczba.przyjeta('Pasmo płyty, dla którego liczymy pręty', PASMO, 'mm')] : coZmienia(projekt, liczbyW(dane.przekroj), (p) => sciskanePole(p, sekcja, strona, x)).flat();
  const zPolki = sekcja.zwezone?.[strona] ? [zeSladu(slad, 'b_{eff}')] : [];
  const odksztalcenie = ({ t }: PretZeZrodlami): number => (epsCu2 * (t - x)) / x;
  const plynie = (p: PretZeZrodlami): boolean => Math.abs(odksztalcenie(p)) * Es >= fyd.wartosc;
  const rozciagane = prety.filter((p) => odksztalcenie(p) >= 0);
  const sciskane = prety.filter((p) => odksztalcenie(p) < 0 && r.trzymany(p.pret));
  const stalaSila = (p: PretZeZrodlami): boolean => plynie(p) && (odksztalcenie(p) >= 0 || -odksztalcenie(p) >= epsC2);

  const rownowaga = bezPowtorzen([
    fcd, ...szerokosci, ...zPolki, ...pola([...rozciagane, ...sciskane]), ...([...rozciagane, ...sciskane].some(plynie) ? [fyd] : []),
    ...[...rozciagane, ...sciskane].flatMap((p) => (stalaSila(p) ? [] : p.odSciskanej)),
  ]);

  const zRozciaganych = rozciagane.every(plynie) ? bezPowtorzen([...pola(rozciagane), fyd]) : rownowaga;
  const zSciskanych = sciskane.every(stalaSila) ? bezPowtorzen(sciskane.length === 0 ? [] : [...pola(sciskane), fyd, fcd]) : rownowaga;
  const Fs1 = sila('Siła w rozciąganych prętach', r.silaRozciaganych, zRozciaganych);
  const Fs2 = sciskane.length === 0 ? Liczba.przyjeta('Żaden ściskany pręt nie pracuje', r.silaSciskanych / 1e3, 'kN') : sila('Siła w ściskanych prętach', r.silaSciskanych, zSciskanych);
  const Fc = sila('Siła w ściskanym betonie', r.silaBetonu, bezPowtorzen([...zRozciaganych, ...zSciskanych]));
  const glowne = prety.filter(({ pret }) => projekt.zbrojenie.prety[pret.indeksGrupy]!.polozenie === strona);
  const skrajne = prety.filter((p) => p.t === r.tMax);
  const pominiete = prety.some((p) => p.t < x && !r.trzymany(p.pret));
  const h = model.plyta ? Liczba.dane(model.plyta).grubosc : dane.przekroj.h;
  const odKrawedzi = Liczba.zRachunku('Środek rozciąganych prętów od krawędzi', h.wartosc - r.d, 'mm', srodekCiezkosci(model, glowne, strona, (p, t) => p.przekroj.h - t));

  slad.push(
    {
      symbol: 'A_{s1}', punkt: '6.1', jednostka: 'mm²', wynik: r.As,
      opis: `Pole głównych prętów po stronie rozciąganej (${strona === 'dol' ? 'dół' : 'góra'} belki).`,
      wzor: String.raw`A_{s1} = \sum \frac{\pi \cdot \phi^2}{4}`,
      ...podstaw`${polaPretow(r, prety, strona)}`,
    },
    {
      symbol: 'd', punkt: '6.1', jednostka: 'mm', wynik: r.d,
      opis: 'Wysokość użyteczna, czyli odległość od ściskanej krawędzi do środka ciężkości rozciąganych prętów.',
      wzor: String.raw`d = h - a_1`,
      ...podstaw`${h} - ${odKrawedzi}`,
    },
  );

  const krokX: Krok = {
    symbol: 'x', punkt: '6.1(2), 3.1.7(1)', jednostka: 'mm', wynik: x,
    opis: `Wysokość strefy ściskanej, przy której siła w betonie i w ściskanych prętach (kN) równa się sile w rozciąganych prętach.${
      pominiete ? ' Ściskanych prętów nie liczymy, bo strzemiona są rzadsze niż co 15 ich średnic (9.2.1.2(3)).' : ''}`,
    wzor: String.raw`F_c(x) + F_{s2}(x) = F_{s1}(x)`,
    ...podstaw`${Fc} + ${Fs2} = ${Fs1}${takze(rownowaga)}`,
  };

  const zasieg = Liczba.zKroku(krokX);
  const skrajny = Liczba.zRachunku('Skrajny pręt od ściskanej krawędzi', r.tMax, 'mm', bezPowtorzen(skrajne.flatMap((p) => p.odSciskanej)));
  const srodekStali = Liczba.zRachunku('Środek sił w rozciąganych prętach', r.srodekRozciaganych, 'mm', rozciagane.every(plynie) || wJednymRzedzie(rozciagane) ? srodekCiezkosci(model, rozciagane, strona, (_, t) => t) : bezPowtorzen([...rownowaga, ...rozciagane.flatMap((p) => p.odSciskanej)]));
  const srodekBetonu = Liczba.zRachunku('Środek sił ściskających', r.srodekRozciaganych - r.z, 'mm', bezPowtorzen([...rownowaga, ...sciskane.flatMap((p) => p.odSciskanej)]));

  const pole = Liczba.zRachunku('Pole rozciąganych prętów', rozciagane.reduce((suma, p) => suma + p.ile * p.pret.As, 0), 'mm²', bezPowtorzen(pola(rozciagane)));
  const naprezenie = rozciagane.every(plynie) ? fyd : Liczba.zRachunku('Naprężenie w rozciąganych prętach', r.silaRozciaganych / pole.wartosc, 'MPa', rownowaga);
  const krokSily = krokSilyWPretach(r.silaRozciaganych / 1e3, pole, naprezenie);

  const krokZ: Krok = {
    symbol: 'z', punkt: '6.1', jednostka: 'mm', wynik: r.z,
    opis: OPIS_RAMIENIA,
    wzor: String.raw`z = a_{Fs1} - a_{Fc}`,
    ...podstaw`${srodekStali} - ${srodekBetonu}`,
  };

  slad.push(
    krokX,
    {
      symbol: String.raw`\varepsilon_{s1}`, punkt: '6.1(3)', jednostka: '‰', wynik: r.epsStali * 1e3,
      opis: opisStali(r.postac, (fyd.wartosc / Es) * 1e3),
      wzor: String.raw`\varepsilon_{s1} = \varepsilon_{cu2} \cdot \frac{d_{1} - x}{x}`,
      ...podstaw`${wpisz(zBetonu(model, 'Graniczne odkształcenie betonu', (b) => b.epsCu2 * 1e3, '‰'), 2)} \cdot \frac{${skrajny} - ${zasieg}}{${zasieg}}`,
    },
    krokSily,
    krokZ,
    {
      symbol: 'M_{Rd}', punkt: '6.1', jednostka: 'kNm', wynik: r.MRd,
      opis: 'Nośność na zginanie: siła w rozciąganych prętach razy ramię. Większy moment niszczy przekrój.',
      wzor: String.raw`M_{Rd} = F_{s1} \cdot z`,
      ...podstaw`${Liczba.zKroku(krokSily)} \cdot ${Liczba.zKroku(krokZ)} \cdot 10^{-3}`,
    },
  );
}
