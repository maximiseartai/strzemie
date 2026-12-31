/**
 * Granice, za którymi wzory belkowe przestają opisywać belkę, i warunki, o których sama nośność przekroju nic nie mówi:
 * belka zbyt krótka, zbyt smukła w planie, zgniatana nad podporą, obciążona od dołu albo bez prętów, które norma i tak każe dać.
 * Każdy warunek to jedna funkcja, która wybiera najgorsze miejsce i na żądanie zapisuje kroki.
 */
import { zaokraglijX, type Model, type Sekcja } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { szerokoscKrzyzulca, wytrzymaloscWezla } from '../kratownica/index.ts';
import { oparta, zamocowana } from '../podpory.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { Obciazenie, Podpora } from '../schemat.ts';
import { najgorszyUkladStanu, obwiedniaReakcji } from '../statyka/kombinacje.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { sprawdzOdrywanie } from '../statyka/unoszenie.ts';
import { podzialZginania } from '../statyka/uklad.ts';
import type { Analiza, Krok, Sprawdzenie, Tablica, Uwaga } from '../wyniki.ts';
import { ilePretow, srednicaStrony } from './konstrukcja.ts';
import { DLUGOSC_HANDLOWA, zakladyPreta } from './zaklady.ts';
import { brylaNosnosci, poziomySily, wytezeniePunktu } from './bryla.ts';
import { drugiRzadBoczny, opiszDrugiRzad, sztywnoscBoczna } from './statecznosc.ts';
import { PUNKT_PODWIESZENIA, zasiegPodwieszenia_m } from './podwieszenie.ts';
import { klasaBetonuWSrodowisku, klasaStali, uwagiMlodegoBetonu } from './trwalosc.ts';
import { fcd, fywd, nieDotyczy, pl, polozeniePreta, sprawdzenie, stezonaZBoku, stosunek, tex, wGore, zeroJedynkowe } from './wspolne.ts';
import { materialyGraniczne, przekrojUkosny } from './ukosnie.ts';
import { dlugoscZaLicem, koniecBelki, zakotwienieWUtwierdzeniu } from './zakotwienie-podpory.ts';
import { nosnoscZginania } from './zginanie.ts';

export interface Kontekst {
  model: Model;
  przypadki: readonly Przypadek[];
  /** Gotowe wyniki nośności. */
  analiza: Pick<Analiza, 'sgn' | 'sgnPrzesunieta' | 'nosnosci'>;
}

/** null = warunek nie dotyczy tej belki, więc nie ma go nawet na liście. */
type Warunek = (k: Kontekst, slad?: Krok[]) => Sprawdzenie | null;

const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;

const przeslaBelki = (model: Model) => {
  const p = podzialZginania(model);

  return p.ok ? p.wartosc.przesla : [];
};

/** Belka krótsza niż trzy wysokości to tarcza: siły idą w niej ukosem wprost do podpór, a przekroje nie zostają płaskie. */
const granicaBelki: Warunek = ({ model }, slad) => {
  const { x, geometria: { h }, projekt } = model;

  const zSila = (od: number, do_: number) => projekt.obciazenia.some((o) =>
    (o.rodzaj === 'sila' && o.x >= od && o.x <= do_) || (o.rodzaj === 'pojazd' && (o.przejazd || o.osie.some((os) => o.x + os.dx >= od && o.x + os.dx <= do_))));

  const utwierdzone = projekt.belka.podpory.some((p) => zamocowana(p));

  const kandydaci = przeslaBelki(model).flatMap(({ od, do: do_, dlugosc, rodzaj, prowadzony }) => {
    // Kawałek belki wystający za podporę bez siły skupionej nie jest krótkim wspornikiem, tylko oparciem z zapasem.
    if (rodzaj !== 'przeslo' && !prowadzony && !utwierdzone && !zSila(x[od]!, x[do_]!)) return [];

    return [{ L: (rodzaj === 'przeslo' ? 1 : 2) * dlugosc, dlugosc, rodzaj, prowadzony, x: (x[od]! + x[do_]!) / 2 }];
  });

  const n = kandydaci.reduce((a, b) => (b.L < a.L ? b : a));
  const smuklosc = (n.L * 1000) / h;
  slad?.push({
    symbol: 'L/h', punkt: '5.3.1(3)', jednostka: '', wynik: smuklosc,
    opis: n.rodzaj === 'przeslo' ? 'Rozpiętość względem wysokości.' : n.prowadzony ? 'Podwójna długość względem wysokości, bo belka do łyżwy to połowa przęsła.' : 'Podwójny wysięg względem wysokości, bo wspornik zachowuje się jak połowa przęsła.',
    wzor: String.raw`\frac{L}{h} \ge 3`, podstawienie: String.raw`\frac{${tex(n.L * 1000, 0)}}{${tex(h)}}`,
  });

  return sprawdzenie({
    id: 'granicaBelki', nazwa: 'Belka czy tarcza', grupa: 'nosnosc', punkt: '5.3.1(3)', warunek: 'min', jednostka: '', rosnieZObciazeniem: false,
    wartosc: smuklosc, granica: 3, x: n.x,
    opis: {
      dobrze: 'Element jest dość długi, żeby liczyć go jak belkę.',
      zle: `${n.rodzaj === 'przeslo' ? 'Przęsło' : n.prowadzony ? 'Belka do łyżwy' : 'Wspornik'} ${pl(n.dlugosc, 2)} m przy wysokości ${pl(h)} mm jest za krótkie na belkę. To tarcza albo krótki wspornik, więc nośności pokazane obok jej nie dotyczą. Policz ją metodą kratownicową (6.5, 9.7) albo zmniejsz wysokość do ${pl(Math.floor((n.L * 1000) / 30) * 10)} mm.`,
    },
  });
};

/** Część belki między miejscami, w których nie może się obrócić wokół swojej osi, i szerokość pasa, który jest w niej ściskany. */
interface PoleStezenia {
  od: number;
  do: number;
  mnoznik: 1 | 2;
  b: number;
  sciskany: 'dol' | 'gora';
}

function polaStezenia({ x, geometria: { pasy }, projekt: { belka } }: Model): PoleStezenia[] {
  // Pas ściskany to krawędź przekroju razem z półką.
  const [dol, gora] = [{ b: pasy[0]!.b0, sciskany: 'dol' as const }, { b: pasy.at(-1)!.b1, sciskany: 'gora' as const }];
  const L = x[x.length - 1]!;
  const stezenia = belka.podpory.filter((p) => p.blokujeSkrecanie).map((p) => zaokraglijX(p.x)).sort((a, b) => a - b);

  // Swobodny koniec bez stężenia: podwójny wysięg. Na wsporniku ściskany jest dół, w przęśle góra.
  return [
    { od: 0, do: stezenia[0] ?? L, mnoznik: 2 as const, ...dol },
    ...stezenia.slice(1).map((b, i) => ({ od: stezenia[i]!, do: b, mnoznik: 1 as const, ...gora })),
    ...(stezenia.length > 0 ? [{ od: stezenia.at(-1)!, do: L, mnoznik: 2 as const, ...dol }] : []),
  ].filter((p) => p.do > p.od);
}

/** Czy przechylanie wolno pominąć, 5.9(3) (5.40a): smukłość i proporcje pola. */
const pomijalne = (h: number, { od, do: dokad, mnoznik, b }: PoleStezenia): boolean =>
  (mnoznik * (dokad - od) * 1000) / b <= 50 / Math.cbrt(h / b) && h / b <= 2.5;

/** Wąska i wysoka belka bez stropu może się przewrócić na bok, zanim wyczerpie się przekrój. Norma pozwala to pominąć w podanych granicach. */
const smukloscBoczna: Warunek = ({ model }, slad) => {
  const { geometria: { h } } = model;
  const opis = { id: 'smukloscBoczna', nazwa: 'Smukłość w poziomie', grupa: 'nosnosc', punkt: '5.9(3) (5.40a)', jednostka: '', warunek: 'max', rosnieZObciazeniem: false } as const;

  if (stezonaZBoku(model.projekt)) return nieDotyczy({ ...opis, opis: 'Belkę trzyma z boku strop albo inny element.' });

  const kandydaci = polaStezenia(model).flatMap((p) => {
    const l0t = p.mnoznik * (p.do - p.od) * 1000;
    const granica = 50 / Math.cbrt(h / p.b);

    return [
      { ...p, l0t, co: 'smuklosc' as const, wartosc: l0t / p.b, granica },
      { ...p, l0t, co: 'proporcje' as const, wartosc: h / p.b, granica: 2.5 },
    ];
  });

  const n = kandydaci.reduce((a, b) => (b.wartosc / b.granica > a.wartosc / a.granica ? b : a));
  slad?.push(n.co === 'smuklosc' ? {
    symbol: String.raw`\frac{l_{0t}}{b}`, punkt: opis.punkt, jednostka: '', wynik: n.wartosc,
    opis: `Odległość między miejscami, w których belka nie może się obrócić wokół swojej osi, względem szerokości pasa ściskanego.${n.mnoznik === 2 ? ' Wolny koniec liczymy podwójnie.' : ''}`,
    wzor: String.raw`\frac{l_{0t}}{b}`, podstawienie: String.raw`\frac{${tex(n.l0t, 0)}}{${tex(n.b)}}`,
  } : {
    symbol: String.raw`\frac{h}{b}`, punkt: opis.punkt, jednostka: '', wynik: n.wartosc,
    opis: 'Wysokość względem szerokości pasa ściskanego.', wzor: String.raw`\frac{h}{b} \le 2{,}5`, podstawienie: String.raw`\frac{${tex(h)}}{${tex(n.b)}}`,
  }, {
    symbol: String.raw`(l_{0t}/b)_{lim}`, punkt: opis.punkt, jednostka: '', wynik: 50 / Math.cbrt(h / n.b),
    opis: 'Do tej smukłości wolno pominąć przechylanie się belki na bok.',
    wzor: String.raw`\frac{50}{(h/b)^{1/3}}`, podstawienie: String.raw`\frac{50}{${tex(Math.cbrt(h / n.b), 4)}}`,
  });

  const wynik = sprawdzenie({
    ...opis, wartosc: n.wartosc, granica: n.granica, x: (n.od + n.do) / 2,
    opis: {
      dobrze: 'Belka jest dość szeroka, żeby nie przechyliła się na bok.',
      zle: 'Tylko informacja: belka jest smuklejsza, niż pozwala warunek uproszczony, więc program policzył przechylanie na bok dokładnie. Wynik podaje warunek „Stateczność boczna”.',
    },
  });

  // To warunek, przy którym wolno nie liczyć, a nie granica wytrzymałości.
  return wynik.status === 'przekroczone' ? { ...wynik, status: 'nieDotyczy' } : wynik;
};

/** Moment krytyczny i drugi rząd w tych częściach belki, w których norma nie pozwala ich pominąć. null = nigdzie nie trzeba. */
const statecznoscBoczna: Warunek = ({ model, analiza: { sgn, nosnosci } }, slad) => {
  const { x, geometria: g, projekt } = model;

  if (stezonaZBoku(projekt)) return null;
  const pola = polaStezenia(model).filter((p) => !pomijalne(g.h, p));

  if (pola.length === 0) return null;
  const odDolu = projekt.obciazenia.length > 0 && projekt.obciazenia.every((o) => 'poziom' in o && o.poziom === 'dolna_polka');
  const zg = odDolu ? -g.yScinania : g.h - g.yScinania;
  const calosc = x[x.length - 1]! * 1000;
  const materialy = materialyGraniczne(model);
  const opis = { id: 'statecznoscBoczna', nazwa: 'Stateczność boczna', grupa: 'nosnosc', punkt: '5.9(1), (4)', warunek: 'max' } as const;

  const kandydaci = pola.flatMap((pole) => {
    const strona = pole.sciskany === 'gora' ? 'dol' : 'gora';
    let i = -1;
    let M = 0;
    x.forEach((v, k) => {
      const m = strona === 'dol' ? sgn.Mmax[k]! : -sgn.Mmin[k]!;

      if (v >= pole.od && v <= pole.do && m > M) [i, M] = [k, m];
    });

    if (i < 0) return [];
    const sekcja = sekcjaW(model, i);
    const przekroj = przekrojUkosny(model, sekcja);
    const N = sgn.N ? { min: sgn.N.min[i]!, max: sgn.N.max[i]! } : null;
    const zSila = N && (N.min < -1e-6 || N.max > 1e-6) ? { min: Math.min(0, N.min), max: Math.max(0, N.max) } : null;
    const { x: strefa } = nosnoscZginania(model, sekcja, strona);

    if (strefa === 0) return [];
    const sztywnosc = sztywnoscBoczna(model, strefa, strona);
    const L = pole.mnoznik * (pole.do - pole.od) * 1000;
    const r = drugiRzadBoczny(sztywnosc, M * 1e6, L, calosc, zg);
    const wBok = (sgn.bok ? Math.max(sgn.bok.Mmax[i]!, -sgn.bok.Mmin[i]!) : 0) + r.Mbok / 1e6;
    // Podpora, na której belka się opiera, dostaje skręcanie z całego pola.
    const naPodporze = x.findIndex((v) => v >= (pole.od > 0 || pole.mnoznik === 1 ? pole.od : pole.do));
    const TRdc = nosnosci.TRdc[naPodporze]!;
    const bryla = brylaNosnosci(przekroj, materialy, poziomySily(zSila, g.A, materialy.fcd), false);

    const przekroju = Number.isFinite(wBok)
      ? Math.max(...(zSila ? [N!.min, N!.max] : [0]).map((n) => wytezeniePunktu(bryla, n, strona === 'dol' ? M : -M, wBok))) : Infinity;

    const T = r.T / 1e6;
    const krytyczny = { co: 'krytyczny' as const, wartosc: M, granica: r.Mcr / 1e6, jednostka: 'kNm', wytezenie: (M * 1e6) / r.Mcr };

    // Za momentem krytycznym drugi rząd nie ma już skończonego wyniku, więc zostaje samo porównanie momentów.
    const czesci = krytyczny.wytezenie >= 1 ? [krytyczny] : [
      krytyczny,
      { co: 'przekroj' as const, wartosc: Math.hypot(M, wBok), granica: Math.hypot(M, wBok) / przekroju, jednostka: 'kNm', wytezenie: przekroju },
      { co: 'skrecanie' as const, wartosc: T, granica: TRdc, jednostka: 'kNm', wytezenie: stosunek(T, TRdc) },
    ];

    const naj = czesci.reduce<{ co: 'krytyczny' | 'przekroj' | 'skrecanie'; wartosc: number; granica: number; jednostka: string; wytezenie: number }>((a, b) => (b.wytezenie > a.wytezenie ? b : a), krytyczny);

    return [{ pole, i, M, sztywnosc, L, r, wBok, TRdc, naj, przekroju }];
  });

  if (kandydaci.length === 0) return null;
  const n = kandydaci.reduce((a, b) => (b.naj.wytezenie > a.naj.wytezenie ? b : a));
  const { naj, r } = n;

  if (slad) {
    opiszDrugiRzad(n.sztywnosc, r, n.M * 1e6, n.L, calosc, zg, slad);

    const [symbol, wzor, tresc] = {
      krytyczny: [String.raw`\frac{M_{Ed}}{M_{cr}}`, String.raw`\frac{M_{Ed}}{M_{cr}} < 1`, 'Moment obliczeniowy względem krytycznego. Powyżej 1 belka przechyli się bez względu na zbrojenie.'],
      przekroj: [String.raw`\frac{M_{Ed}}{M_{Rd}}`, String.raw`\frac{\sqrt{M_{Ed}^2 + (M_{Ed,z} + M_{z,II})^2}}{M_{Rd}} \le 1`, 'Wykorzystanie przekroju w środku, gdy zgina się w pionie i w bok naraz.'],
      skrecanie: [String.raw`\frac{T_{Ed}}{T_{Rd,c}}`, String.raw`\frac{T_{Ed}}{T_{Rd,c}} \le 1`, 'Skręcanie przy podporze względem momentu rysującego. Rysa spiralna zabrałaby belce prawie całą sztywność na skręcanie.'],
    }[naj.co] as [string, string, string];

    slad.push({ symbol, punkt: opis.punkt, jednostka: '', wynik: naj.wytezenie, opis: tresc, wzor, podstawienie: String.raw`\frac{${tex(naj.wartosc, 2)}}{${tex(naj.granica, 2)}}` });
  }

  const { h } = g;
  const bMin = Math.ceil(Math.max(h / 2.5, (n.L * Math.cbrt(h)) ** 0.75 / 50 ** 0.75) / 10) * 10;

  return sprawdzenie({
    ...opis, jednostka: naj.jednostka, wartosc: naj.wartosc, granica: naj.granica, wytezenie: naj.wytezenie, x: x[n.i]!,
    opis: {
      dobrze: `Belka jest smukła, ale nie przechyli się na bok. Moment krytyczny ${pl(r.Mcr / 1e6)} kNm jest ${pl(r.Mcr / 1e6 / n.M, 1)} raza większy od działającego. Podpory muszą przejąć moment skręcający ${pl(r.T / 1e6, 1)} kNm.`,
      zle: `Belka jest za wąska na tę długość i może się przechylić na bok. Podeprzyj ją z boku w połowie, połącz ze stropem na całej długości i zaznacz to w danych belki albo poszerz ją do ${pl(bMin)} mm.`,
    },
  });
};

interface NaciskNaPodpore {
  podpora: Podpora;
  R: number;
  /** Długość docisku wzdłuż belki, mm. */
  a: number;
  sigma: number;
  /** Ukośne pasmo betonu nad podporą skrajną. null = podpora pośrednia. */
  krzyzulec: { cot: number; sin: number; u: number; a2: number; sigma: number } | null;
  granica: number;
  sigmaMax: number;
}

/**
 * Szerokość betonu, który naprawdę naciska na podporę, mm. Pełny przekrój opiera się całym spodem. W skrzynce siła schodzi ściankami
 * i w dolnej płycie rozchodzi się do środka pod kątem 45°, więc płyta między nimi może zostać niedociążona.
 */
export function szerokoscOparcia({ pasy, otwor, srodniki, kawalki }: Geometria): number {
  const spod = pasy[0]!.b0;
  const plyta = kawalki[0];

  return otwor ? Math.min(spod, srodniki.reduce((s, q) => s + q.b + (plyta.y1 - plyta.y0), 0)) : spod;
}

/** Reakcja rozłożona na powierzchnię podparcia i ukośne pasmo betonu, które do niej dochodzi. */
const docisk: Warunek = ({ model, przypadki, analiza }, slad) => {
  const { geometria, beton: { fck }, projekt: { belka, zbrojenie } } = model;
  const beton = { fck, fcd: fcd(model) };
  const opis = { id: 'docisk', nazwa: 'Docisk nad podporą', grupa: 'nosnosc', punkt: '6.7, 6.5.4(4)', warunek: 'max', jednostka: 'MPa' } as const;
  const reakcje = obwiedniaReakcji(model, przypadki, 'sgn');
  const b = szerokoscOparcia(geometria);

  const kandydaci = belka.podpory.flatMap((podpora, nr): NaciskNaPodpore[] => {
    const R = reakcje[nr]!.Rmax;

    if (zamocowana(podpora) || podpora.szerokosc === 0 || R <= 1e-6) return [];
    const a = podpora.szerokosc;
    const sigma = (R * 1e3) / (a * b);
    const znak = koniecBelki(model, podpora);

    if (znak === null) return [{ podpora, R, a, sigma, krzyzulec: null, granica: wytrzymaloscWezla('CCC', beton), sigmaMax: sigma }];
    // Nad podporą skrajną z siłą spotykają się pręty rozciągane, więc beton jest słabszy, a płaski krzyżulec wchodzi w węzeł wąskim pasem.
    const os = zaokraglijX(podpora.x);
    const i = znak > 0 ? model.x.lastIndexOf(os) : model.x.indexOf(os);
    const s = sekcjaW(model, i).strzemiona;
    const { cotTheta, VRds } = analiza.nosnosci;
    // Przy samej podporze krzyżulec może stać bardziej stromo niż w przęśle, dopóki strzemiona to udźwigną.
    const V = znak > 0 ? Math.max(0, analiza.sgn.Vmax[i]!) : Math.max(0, -analiza.sgn.Vmin[i]!);
    const cot = s && VRds[i]! > 0 ? Math.min(cotTheta[i]!, Math.max(1, (V / VRds[i]!) * cotTheta[i]!)) : 1;
    const sin = 1 / Math.hypot(1, cot);
    const dolne = zbrojenie.prety.flatMap((g, k) => (g.polozenie === 'dol' && (znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc) ? model.prety[k]!.map((p) => p.y) : []));
    const u = dolne.length > 0 ? Math.max(...dolne) - Math.min(...dolne) : 0;
    const a2 = szerokoscKrzyzulca({ docisk: a, wysokosc: u }, { sin, cos: cot * sin });
    const krzyzulec = { cot, sin, u, a2, sigma: (R * 1e3) / sin / (a2 * b) };

    return [{ podpora, R, a, sigma, krzyzulec, granica: wytrzymaloscWezla('CCT', beton), sigmaMax: Math.max(sigma, krzyzulec.sigma) }];
  });

  if (kandydaci.length === 0) return nieDotyczy({ ...opis, opis: 'Podpory przegubowe mają szerokość 0. Wpisz szerokość podparcia, żeby sprawdzić docisk.' });
  const n = kandydaci.reduce((x, y) => (y.sigmaMax / y.granica > x.sigmaMax / x.granica ? y : x));

  if (slad) {
    fcd(model, slad);
    slad.push({
      symbol: String.raw`\sigma_1`, punkt: '6.7(2)', jednostka: 'MPa', wynik: n.sigma,
      opis: `Nacisk na podporę ${n.podpora.id} od największej reakcji. Podpora ma szerokość belki, więc nacisk nie ma się gdzie rozejść.`,
      wzor: String.raw`\sigma_1 = \frac{R}{a \cdot b}`, podstawienie: String.raw`\frac{${tex(n.R, 2)} \cdot 10^{3}}{${tex(n.a)} \cdot ${tex(b)}}`,
    });

    if (n.krzyzulec) {
      const k = n.krzyzulec;
      slad.push({
        symbol: 'a_2', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: k.a2,
        opis: `Szerokość ukośnego pasma betonu, które schodzi do podpory przy cot θ = ${pl(k.cot, 2)}. Im bardziej płasko, tym węziej.`,
        wzor: String.raw`a_2 = a \cdot \sin\theta + u \cdot \cos\theta`,
        podstawienie: String.raw`${tex(n.a)} \cdot ${tex(k.sin, 4)} + ${tex(k.u)} \cdot ${tex(k.sin * k.cot, 4)}`,
      }, {
        symbol: String.raw`\sigma_2`, punkt: '6.5.4(4)', jednostka: 'MPa', wynik: k.sigma,
        opis: 'Ściskanie betonu w tym paśmie.',
        wzor: String.raw`\sigma_2 = \frac{R}{\sin\theta \cdot a_2 \cdot b}`,
        podstawienie: String.raw`\frac{${tex(n.R, 2)} \cdot 10^{3}}{${tex(k.sin, 4)} \cdot ${tex(k.a2, 2)} \cdot ${tex(b)}}`,
      });
    }

    slad.push({
      symbol: String.raw`\sigma_{Rd,max}`, punkt: n.krzyzulec ? '6.5.4(4) (6.61)' : '6.5.4(4) (6.60)', jednostka: 'MPa', wynik: n.granica,
      opis: n.krzyzulec ? 'Wytrzymałość betonu w węźle, w którym kotwią się rozciągane pręty.' : 'Wytrzymałość betonu w węźle, do którego schodzą same pasma ściskane.',
      wzor: String.raw`${n.krzyzulec ? String.raw`0{,}85 \cdot ` : ''}(1 - \frac{f_{ck}}{250}) \cdot f_{cd}`,
      podstawienie: String.raw`${n.krzyzulec ? String.raw`0{,}85 \cdot ` : ''}(1 - \frac{${tex(fck)}}{250}) \cdot ${tex(fcd(model), 2)}`,
    });
  }

  const potrzebna = Math.ceil((n.a * n.sigmaMax) / n.granica / 10) * 10;

  return sprawdzenie({
    ...opis, wartosc: n.sigmaMax, granica: n.granica, x: n.podpora.x,
    opis: {
      dobrze: `Beton nad podporą ${n.podpora.id} wytrzyma nacisk. Wytrzymałości samej podpory, na przykład muru, ten warunek nie obejmuje.`,
      zle: `Beton nad podporą ${n.podpora.id} się zmiażdży. Poszerz podporę z ${pl(n.a)} do co najmniej ${pl(potrzebna)} mm${n.krzyzulec && n.krzyzulec.cot > 1 ? ', zagęść przy niej strzemiona' : ''} albo zwiększ klasę betonu.`,
    },
  });
};

/** Nawet na podporze liczonej jako przegub belka połączona ze ścianą albo słupem trochę się utwierdza i pęka od góry. */
const pretyNadPodpora: Warunek = ({ model, analiza }, slad) => {
  const { sgn: { Mmax }, nosnosci } = analiza;
  const { podpory } = model.projekt.belka;
  const opis = { id: 'pretyNadPodpora', nazwa: 'Pręty górne na podporze skrajnej', grupa: 'konstrukcja', punkt: '9.2.1.2(1)', warunek: 'min', jednostka: 'kNm' } as const;
  const osie = podpory.map((p) => zaokraglijX(p.x));
  const [pierwsza, ostatnia] = [Math.min(...osie), Math.max(...osie)];

  const kandydaci = podpory.flatMap((p, k) => {
    const os = osie[k]!;

    if (!oparta(p) || (os !== pierwsza && os !== ostatnia) || pierwsza === ostatnia) return [];
    const znak = os === pierwsza ? 1 : -1;
    const sasiad = znak > 0 ? Math.min(...osie.filter((v) => v > os)) : Math.max(...osie.filter((v) => v < os));
    let M = 0;
    model.x.forEach((x, i) => { if ((x - os) * (x - sasiad) <= 0) M = Math.max(M, Mmax[i]!); });
    const i = znak > 0 ? model.x.lastIndexOf(os) : model.x.indexOf(os);
    // Pręty z drugiej strony przekroju mają minimalne ramię i nie są tym, czego żąda norma.
    const sa = sekcjaW(model, i).prety.some((q) => polozeniePreta(model, q) === 'gora');

    return M > 0 ? [{ p, i, M, MRd: sa ? nosnosci.MRdGora[i]! : 0 }] : [];
  });

  if (kandydaci.length === 0) return nieDotyczy({ ...opis, opis: 'Belka nie ma skrajnej podpory przegubowej.' });
  const n = kandydaci.reduce((a, b) => (0.15 * b.M / b.MRd > 0.15 * a.M / a.MRd ? b : a));
  const potrzeba = 0.15 * n.M;
  slad?.push({
    symbol: 'M_{podp}', punkt: opis.punkt, jednostka: 'kNm', wynik: potrzeba,
    opis: 'Moment, na który trzeba zazbroić górę belki przy podporze: 15% największego momentu w przęśle.',
    wzor: String.raw`M_{podp} = 0{,}15 \cdot M_{przeslo}`, podstawienie: String.raw`0{,}15 \cdot ${tex(n.M, 2)}`,
  });
  const d = model.geometria.h - model.projekt.zbrojenie.otulina - 20;
  const As = ((potrzeba - n.MRd) * 1e6) / (0.9 * d * (model.stal.fyk / model.projekt.parametry.gammaS));

  return sprawdzenie({
    ...opis, wartosc: n.MRd, granica: potrzeba, x: n.p.x,
    opis: {
      dobrze: 'Pręty górne zatrzymają rysę, która powstaje nad podporą, gdy ściana albo słup trzyma koniec belki.',
      zle: `Nad podporą ${n.p.id} jest za mało prętów górnych. Belka połączona ze ścianą albo słupem pęka tam od góry. Dodaj ${n.MRd === 0 ? 'co najmniej ' : ''}${ilePretow(Math.max(As, n.MRd === 0 ? 2 * poleKola(srednicaStrony(model, 'gora')) : 0), srednicaStrony(model, 'gora'))} od tej podpory w głąb przęsła.`,
    },
  });
};

/** Strzemię trzyma dopiero wtedy, gdy zagina się wokół pręta. Bez prętów w narożach nie ma się na czym oprzeć. */
const pretyWNarozach: Warunek = ({ model }, slad) => {
  const opis = { id: 'pretyWNarozach', nazwa: 'Pręty w narożach strzemion', grupa: 'konstrukcja', punkt: '8.5(1), 9.2.2(2)', warunek: 'min', jednostka: '' } as const;

  const kandydaci = model.sekcje.filter((s) => s.strzemiona).flatMap((s) => (['dol', 'gora'] as const).map((strona) =>
    ({ s, strona, ile: s.prety.filter((p) => polozeniePreta(model, p) === strona).length })));

  if (kandydaci.length === 0) return nieDotyczy({ ...opis, opis: 'Belka nie ma strzemion.' });
  const n = kandydaci.reduce((a, b) => (b.ile < a.ile ? b : a));
  // Każda ścianka skrzynki ma własne strzemię, więc naroży jest dwa razy więcej.
  const strzemion = model.geometria.srodniki.length;
  const naroza = 2 * strzemion;
  const brakuje = naroza - n.ile;
  slad?.push({
    symbol: 'n', punkt: opis.punkt, jednostka: '', wynik: n.ile,
    opis: `Najmniejsza liczba prętów ${n.strona === 'dol' ? 'dolnych' : 'górnych'} w przekroju ze strzemionami. ${strzemion === 1 ? 'Naroża są dwa, więc i pręty muszą być dwa.' : `Każda ścianka ma własne strzemię, więc naroży jest ${naroza}.`}`,
    wzor: String.raw`n \ge ${naroza}`, podstawienie: String(n.ile),
  });

  return zeroJedynkowe({
    ...opis, wartosc: n.ile, granica: naroza, x: (n.s.odX + n.s.doX) / 2,
    opis: {
      dobrze: 'W każdym narożu strzemienia jest pręt.',
      zle: `Między ${pl(n.s.odX, 2)} a ${pl(n.s.doX, 2)} m strzemiona nie mają prętów w ${n.strona === 'dol' ? 'dolnych' : 'górnych'} narożach. Dodaj tam ${brakuje === 1 ? '1 pręt' : `${brakuje} pręty`}, choćby montażowe fi 10.`,
    },
  });
};

// --- Obciążenie od dołu ---

type OdDolu = Extract<Obciazenie, { rodzaj: 'sila' | 'liniowe' | 'pojazd' }>;

interface Odcinek { od: number; do: number }

const wspolny = (a: Odcinek, b: Odcinek): Odcinek => ({ od: Math.max(a.od, b.od), do: Math.max(Math.max(a.od, b.od), Math.min(a.do, b.do)) });

const dlugoscOdcinka = ({ od, do: dokad }: Odcinek): number => dokad - od;

function strefaPodwieszenia({ geometria: { h }, projekt: { belka } }: Model, x: number, szerokoscZebra_mm?: number): Odcinek {
  const zasieg = zasiegPodwieszenia_m(h, szerokoscZebra_mm);

  return wspolny({ od: x - zasieg, do: x + zasieg }, { od: 0, do: belka.dlugosc });
}

function wartoscLiniowego({ x1, x2, q1, q2 }: Extract<OdDolu, { rodzaj: 'liniowe' }>, x: number): number {
  const [a, b, qa, qb] = x1 <= x2 ? [x1, x2, q1, q2] : [x2, x1, q2, q1];

  return x < a || x > b || a === b ? 0 : qa + ((qb - qa) * (x - a)) / (b - a);
}

const sily = (o: Exclude<OdDolu, { rodzaj: 'liniowe' }>, polozenie: number | null): { x: number; P: number; szerokosc?: number | undefined }[] =>
  (o.rodzaj === 'sila' ? [{ x: o.x, P: o.P, szerokosc: o.szerokoscZebra_mm }] : o.osie.map(({ dx, P }) => ({ x: (polozenie ?? o.x) + dx, P })));

function zawieszoneNaOdcinku_kN(model: Model, o: OdDolu, polozenie: number | null, odcinek: Odcinek, przeslo: Odcinek): number {
  if (o.rodzaj === 'liniowe') {
    const w = wspolny(wspolny(odcinek, przeslo), { od: Math.min(o.x1, o.x2), do: Math.max(o.x1, o.x2) });

    return ((wartoscLiniowego(o, w.od) + wartoscLiniowego(o, w.do)) / 2) * dlugoscOdcinka(w);
  }

  return sily(o, polozenie).reduce((suma, s) => {
    const strefa = strefaPodwieszenia(model, s.x, s.szerokosc);

    return dlugoscOdcinka(strefa) > 0 ? suma + (s.P * dlugoscOdcinka(wspolny(strefa, odcinek))) / dlugoscOdcinka(strefa) : suma;
  }, 0);
}

function zawieszoneBezSilStojacych_kN_na_m(model: Model, o: OdDolu, polozenie: number | null, x: number): number {
  if (o.rodzaj === 'sila') return 0;

  if (o.rodzaj === 'liniowe') return wartoscLiniowego(o, x);

  return sily(o, polozenie).reduce((suma, s) => {
    const strefa = strefaPodwieszenia(model, s.x);

    return x >= strefa.od - 1e-9 && x <= strefa.do + 1e-9 ? suma + s.P / dlugoscOdcinka(strefa) : suma;
  }, 0);
}

function srednia(x: Tablica, wartosc: (i: number) => number, { od, do: dokad }: Odcinek): number {
  let calka = 0;

  for (let i = 1; i < x.length; i++) {
    const [a, b] = [Math.max(x[i - 1]!, od), Math.min(x[i]!, dokad)];

    if (b <= a) continue;
    const w = (v: number) => wartosc(i - 1) + ((wartosc(i) - wartosc(i - 1)) * (v - x[i - 1]!)) / (x[i]! - x[i - 1]!);
    calka += ((w(a) + w(b)) / 2) * (b - a);
  }

  return calka / (dokad - od);
}

/** Strzemiona najpierw podnoszą zawieszone obciążenie do góry, a dopiero potem przenoszą je na podporę, więc oba zadania się sumują. */
const podwieszenie: Warunek = ({ model, przypadki, analiza }, slad) => {
  const { x, geometria: { h }, projekt: { obciazenia } } = model;
  const opis = { id: 'podwieszenie', nazwa: 'Podwieszenie obciążenia od dołu', grupa: 'nosnosc', punkt: PUNKT_PODWIESZENIA, warunek: 'max', jednostka: 'cm²/m' } as const;
  const wiszace = obciazenia.filter((o): o is OdDolu => 'poziom' in o && o.poziom === 'dolna_polka');

  if (wiszace.length === 0) return nieDotyczy({ ...opis, opis: 'Wszystkie obciążenia działają od góry.' });
  const cala = { od: 0, do: x.length - 1 };
  const przesla = przeslaBelki(model);
  const { sgn, nosnosci } = analiza;

  const najgorsze = (skutek: (o: OdDolu, p: Przypadek, stacjePrzesla: Odcinek) => number) => Math.max(0, najgorszyUkladStanu(model, przypadki, 'sgn', przypadki.map((p) => {
    const o = wiszace.find((q) => q.id === p.idObciazenia);

    return o ? skutek(o, p, p.przeslo === null ? cala : przesla[p.przeslo]!) : 0;
  })).skutek);

  const strzemiona = (i: number) => sekcjaW(model, i).strzemiona;

  const jest = (i: number) => {
    const s = strzemiona(i);

    return s ? s.Asw / s.rozstaw : 0;
  };

  // Redukcje siły przy podporze dotyczą obciążenia od góry, więc tu bierzemy ją w całości.
  const odV = (i: number) => {
    const V = Math.max(Math.abs(sgn.Vmin[i]!), Math.abs(sgn.Vmax[i]!));

    return V <= nosnosci.VRdc[i]! || nosnosci.VRds[i] === 0 ? 0 : (jest(i) * V) / nosnosci.VRds[i]!;
  };

  const odT = (i: number) => {
    const T = Math.max(Math.abs(sgn.Tmin[i]!), Math.abs(sgn.Tmax[i]!));

    return jest(i) > 0 && T > nosnosci.TRdc[i]! ? jest(i) * Math.min(1, stosunek(T, nosnosci.TRd[i]!)) : 0;
  };

  interface Miejsce { i: number; q: number; odV: number; odQ: number; odT: number; jest: number; strefa: { l: number; szerokosc: number } | null }

  let n: Miejsce | undefined;

  const rozwaz = (m: Omit<Miejsce, 'odQ'>) => {
    const odQ = m.q / fywd(model);

    if (m.q > 1e-9 && (!n || (m.odV + m.odT + odQ) / m.jest > (n.odV + n.odT + n.odQ) / n.jest)) n = { ...m, odQ };
  };

  if (wiszace.some((o) => o.rodzaj !== 'sila')) {
    for (let i = 0; i < x.length; i++) {
      rozwaz({ i, q: najgorsze((o, p, stacje) => (i >= stacje.od && i <= stacje.do ? zawieszoneBezSilStojacych_kN_na_m(model, o, p.polozenie, x[i]!) : 0)), odV: odV(i), odT: odT(i), jest: jest(i), strefa: null });
    }
  }

  for (const o of wiszace) {
    if (o.rodzaj !== 'sila') continue;
    const strefa = strefaPodwieszenia(model, o.x, o.szerokoscZebra_mm);
    const i = x.indexOf(zaokraglijX(o.x));

    if (i < 0 || dlugoscOdcinka(strefa) <= 0) continue;
    rozwaz({
      i, q: najgorsze((q, p, stacje) => zawieszoneNaOdcinku_kN(model, q, p.polozenie, strefa, { od: x[stacje.od]!, do: x[stacje.do]! })) / dlugoscOdcinka(strefa),
      odV: srednia(x, odV, strefa), odT: srednia(x, odT, strefa), jest: srednia(x, jest, strefa), strefa: { l: 1000 * dlugoscOdcinka(strefa), szerokosc: o.szerokoscZebra_mm ?? 0 },
    });
  }

  if (!n) return nieDotyczy({ ...opis, opis: 'Obciążenie od dołu leży poza belką.' });
  // mm²/mm to 10 cm²/m.
  const [potrzeba, maja] = [10 * (n.odV + n.odT + n.odQ), 10 * n.jest];

  if (n.strefa) {
    slad?.push({
      symbol: 'l_p', punkt: '9.2.5(2), rys. 9.7', jednostka: 'mm', wynik: n.strefa.l,
      opis: `Na tej długości strzemiona podnoszą siłę: do h/3 od boku żebra i najdalej h/2 od jego osi. Tu h to wysokość belki, która niesie żebro.${n.strefa.szerokosc === 0 ? ' Szerokości nie podano, więc liczymy od osi.' : ''}`,
      wzor: String.raw`l_p = 2 \cdot \min(\frac{b_{\text{ż}}}{2} + \frac{h}{3}; \frac{h}{2})`,
      podstawienie: String.raw`2 \cdot \min(\frac{${tex(n.strefa.szerokosc)}}{2} + \frac{${tex(h)}}{3}; \frac{${tex(h)}}{2})`,
    });
  }

  slad?.push({
    symbol: 'q_d', punkt: opis.punkt, jednostka: 'kN/m', wynik: n.q,
    opis: `Obliczeniowe obciążenie zawieszone pod belką w x = ${pl(x[n.i]!, 2)} m.${n.strefa ? ' Siła skupiona rozkłada się na całą długość, na której strzemiona ją podnoszą.' : ''}`,
    wzor: n.strefa ? String.raw`q_d = \frac{\sum \gamma \cdot P_k}{l_p}` : String.raw`q_d = \sum \gamma \cdot q_k`,
    podstawienie: n.strefa ? String.raw`\frac{${tex((n.q * n.strefa.l) / 1000, 2)}}{${tex(n.strefa.l / 1000, 3)}}` : tex(n.q, 2),
  }, {
    symbol: String.raw`(A_{sw}/s)_{pion}`, punkt: '6.2.1(9)', jednostka: 'cm²/m', wynik: 10 * n.odQ,
    opis: 'Strzemiona, które podnoszą to obciążenie do góry belki.',
    wzor: String.raw`\frac{q_d}{f_{ywd}}`, podstawienie: String.raw`\frac{${tex(n.q, 3)}}{${tex(fywd(model), 2)}} \cdot 10`,
  }, {
    symbol: String.raw`(A_{sw}/s)_{V}`, punkt: '6.2.3(3) (6.8)', jednostka: 'cm²/m', wynik: 10 * (n.odV + n.odT),
    opis: `Strzemiona zajęte przez ścinanie${n.odT > 0 ? ' i skręcanie' : ''}${n.strefa ? ', średnio na tej długości' : ''}. Siły przy podporze nie zmniejszamy, bo to wolno tylko dla obciążenia od góry.`,
    wzor: String.raw`\frac{A_{sw}}{s} \cdot \frac{V_{Ed}}{V_{Rd,s}}`, podstawienie: tex(10 * (n.odV + n.odT), 3),
  }, {
    symbol: String.raw`(A_{sw}/s)_{razem}`, punkt: opis.punkt, jednostka: 'cm²/m', wynik: potrzeba,
    opis: `Oba zadania razem. Tyle strzemion musi być ${n.strefa ? 'średnio na tej długości' : 'w tym miejscu'}.`,
    wzor: String.raw`(A_{sw}/s)_{pion} + (A_{sw}/s)_{V}`, podstawienie: `${tex(10 * n.odQ, 3)} + ${tex(10 * (n.odV + n.odT), 3)}`,
  });
  const s = strzemiona(n.i);
  const rozstaw = s ? Math.max(10, Math.floor(s.Asw / potrzeba) * 10) : 0;
  const naDlugosci = n.strefa ? ` na długości ${pl(n.strefa.l)} mm` : '';

  return sprawdzenie({
    ...opis, wartosc: potrzeba, granica: maja, x: x[n.i]!,
    opis: {
      dobrze: 'Strzemiona podnoszą obciążenie zawieszone od dołu i przenoszą jeszcze ścinanie.',
      zle: s
        ? `Obciążenie wisi na dole belki, a strzemiona w x = ${pl(x[n.i]!, 2)} m nie podniosą go razem ze ścinaniem. Zagęść je${naDlugosci} do co najwyżej ${pl(rozstaw)} mm.`
        : `Obciążenie wisi na dole belki, a w x = ${pl(x[n.i]!, 2)} m nie ma strzemion, które je podniosą. Dodaj strzemiona, co najmniej ${wGore(potrzeba, 1)} cm² na metr.`,
    },
  });
};

// --- Lista ---

const WARUNKI = {
  granicaBelki, smukloscBoczna, statecznoscBoczna, docisk, podwieszenie, pretyNadPodpora, pretyWNarozach, klasaBetonu: klasaBetonuWSrodowisku, klasaStali,
  zakotwienieWUtwierdzeniu: ({ model, analiza }, slad) => zakotwienieWUtwierdzeniu(model, analiza, slad),
  odrywanie: ({ model, przypadki }, slad) => sprawdzOdrywanie(model, przypadki, slad),
} satisfies Record<string, Warunek>;

export const czyGraniczny = (id: string): id is keyof typeof WARUNKI => Object.hasOwn(WARUNKI, id);

export const sprawdzeniaGraniczne = (k: Kontekst): Sprawdzenie[] => Object.values<Warunek>(WARUNKI).flatMap((w) => w(k) ?? []);

export function sladGraniczny(k: Kontekst, id: keyof typeof WARUNKI): Krok[] {
  const slad: Krok[] = [];
  WARUNKI[id](k, slad);

  return slad;
}

export const uwagiGraniczne = (k: Kontekst): Uwaga[] => [...uwagiMlodegoBetonu(k.model), ...uwagiZakladow(k)];

/** Część pręta za końcem belki, w podporze, m. */
function wPodporze(model: Model, koniec: number): number {
  const { belka, zbrojenie } = model.projekt;
  const p = belka.podpory.find((q) => zaokraglijX(q.x) === zaokraglijX(koniec));

  return p ? Math.max(0, dlugoscZaLicem(p, zbrojenie.otulina) / 1000 - oparcieWModelu(model, p).odOsiDoLica_m) : 0;
}

/** Dłuższy pręt trzeba złożyć z kawałków. Zakład kładziemy tam, gdzie pręty są najmniej potrzebne. */
function uwagiZakladow({ model, analiza }: Kontekst): Uwaga[] {
  return model.projekt.zbrojenie.prety.flatMap((_, nr) => model.kawalki[nr]!.flatMap((k): Uwaga[] => {
    const L = model.projekt.belka.dlugosc;
    const pret = { od: k.od - (k.od <= 0 ? wPodporze(model, 0) : 0), do: k.do + (k.do >= L ? wPodporze(model, L) : 0) };
    const dlugosc = pret.do - pret.od;

    if (dlugosc <= DLUGOSC_HANDLOWA || k.do - k.od <= DLUGOSC_HANDLOWA / 2) return [];
    const wstep = { poziom: 'ostrzezenie', pole: `zbrojenie.prety.${nr}` } as const;
    const zaDlugie = `Pręty mają ${pl(dlugosc, 1)} m, a kupisz najwyżej ${DLUGOSC_HANDLOWA} m.`;
    const z = zakladyPreta(model, analiza, nr, pret);

    if ('zaDlugi' in z) return [{ ...wstep, tresc: `${zaDlugie} Zakład musiałby mieć ${pl(z.zaDlugi, 1)} m, więc połącz je łącznikami albo spawaniem.` }];
    // Równe zakłady mają jedną długość w zdaniu, a różne każdy swoją.
    const dlugosci = [...new Set(z.zaklady.map((q) => q.l0))];
    const gdzie = dlugosci.map((l0, i) => `${i === 0 ? '' : 'na '}${pl(l0 * 1000)} mm, ${i === 0 ? 'najlepiej ' : ''}w x = ${z.zaklady.filter((q) => q.l0 === l0).map((q) => pl(q.srodek, 2)).join(' i ')} m`);

    return [{
      ...wstep,
      tresc: `${zaDlugie} Połącz je na zakład ${gdzie.join(' i ')}, gdzie są najmniej potrzebne.`,
    }];
  }));
}
