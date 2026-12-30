/**
 * Granice, za którymi wzory belkowe przestają opisywać belkę, i warunki, o których sama nośność przekroju nic nie mówi:
 * belka zbyt krótka, zbyt smukła w planie, zgniatana nad podporą, obciążona od dołu albo bez prętów, które norma i tak każe dać.
 * Każdy warunek to jedna funkcja, która wybiera najgorsze miejsce i na żądanie zapisuje kroki.
 */
import { zaokraglijX, type Model, type Sekcja } from '../model.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { Obciazenie, Podpora } from '../schemat.ts';
import { najgorszyUkladStanu, obwiedniaReakcji } from '../statyka/kombinacje.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { sprawdzOdrywanie } from '../statyka/unoszenie.ts';
import { podzialZginania } from '../statyka/uklad.ts';
import type { Analiza, Krok, Sprawdzenie, Uwaga } from '../wyniki.ts';
import { ilePretow, srednicaStrony } from './konstrukcja.ts';
import { klasaBetonuWSrodowisku, klasaStali, uwagiMlodegoBetonu } from './trwalosc.ts';
import { fcd, fywd, nieDotyczy, pl, polozeniePreta, sprawdzenie, stezonaZBoku, stosunek, tex, zeroJedynkowe } from './wspolne.ts';
import { dlugoscZakotwienia, warunkiGrup } from './zakotwienie.ts';
import { dlugoscZaLicem, koniecBelki, zakotwienieWUtwierdzeniu } from './zakotwienie-podpory.ts';

export interface Kontekst {
  model: Model;
  przypadki: readonly Przypadek[];
  /** Gotowe wyniki nośności. */
  analiza: Pick<Analiza, 'sgn' | 'sgnPrzesunieta' | 'nosnosci'>;
}

type Warunek = (k: Kontekst, slad?: Krok[]) => Sprawdzenie;

const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;
const odcinki = (model: Model) => {
  const p = podzialZginania(model);
  return p.ok ? p.wartosc.odcinki : [];
};

/** Belka krótsza niż trzy wysokości to tarcza: siły idą w niej ukosem wprost do podpór, a przekroje nie zostają płaskie. */
const granicaBelki: Warunek = ({ model }, slad) => {
  const { x, geometria: { h }, projekt } = model;
  const zSila = (od: number, do_: number) => projekt.obciazenia.some((o) =>
    (o.rodzaj === 'sila' && o.x >= od && o.x <= do_) || (o.rodzaj === 'pojazd' && (o.przejazd || o.osie.some((os) => o.x + os.dx >= od && o.x + os.dx <= do_))));
  const utwierdzone = projekt.belka.podpory.some((p) => p.rodzaj === 'utwierdzenie');
  const kandydaci = odcinki(model).flatMap(({ od, do: do_, dlugosc, rodzaj }) => {
    // Kawałek belki wystający za podporę bez siły skupionej nie jest krótkim wspornikiem, tylko oparciem z zapasem.
    if (rodzaj !== 'przeslo' && !utwierdzone && !zSila(x[od]!, x[do_]!)) return [];
    return [{ L: (rodzaj === 'przeslo' ? 1 : 2) * dlugosc, dlugosc, rodzaj, x: (x[od]! + x[do_]!) / 2 }];
  });
  const n = kandydaci.reduce((a, b) => (b.L < a.L ? b : a));
  const smuklosc = (n.L * 1000) / h;
  slad?.push({
    symbol: 'L/h', punkt: '5.3.1(3)', jednostka: '', wynik: smuklosc,
    opis: n.rodzaj === 'przeslo' ? 'Rozpiętość względem wysokości.' : 'Podwójny wysięg względem wysokości, bo wspornik zachowuje się jak połowa przęsła.',
    wzor: String.raw`\frac{L}{h} \ge 3`, podstawienie: String.raw`\frac{${tex(n.L * 1000, 0)}}{${tex(h)}}`,
  });
  return sprawdzenie({
    id: 'granicaBelki', nazwa: 'Belka czy tarcza', grupa: 'nosnosc', punkt: '5.3.1(3)', warunek: 'min', jednostka: '',
    wartosc: smuklosc, granica: 3, x: n.x,
    opis: {
      dobrze: 'Element jest dość długi, żeby liczyć go jak belkę.',
      zle: `${n.rodzaj === 'przeslo' ? 'Przęsło' : 'Wspornik'} ${pl(n.dlugosc, 2)} m przy wysokości ${pl(h)} mm jest za krótkie na belkę. To tarcza albo krótki wspornik, więc nośności pokazane obok jej nie dotyczą. Policz ją metodą kratownicową (6.5, 9.7) albo zmniejsz wysokość do ${pl(Math.floor((n.L * 1000) / 30) * 10)} mm.`,
    },
  });
};

/** Wąska i wysoka belka bez stropu może się przewrócić na bok, zanim wyczerpie się przekrój. Norma pozwala to pominąć w podanych granicach. */
const smukloscBoczna: Warunek = ({ model }, slad) => {
  const { x, geometria: { h, pasy }, projekt: { belka } } = model;
  // Pas ściskany to krawędź przekroju razem z półką.
  const [dol, gora] = [pasy[0]!.b0, pasy.at(-1)!.b1];
  const opis = { id: 'smukloscBoczna', nazwa: 'Smukłość w poziomie', grupa: 'nosnosc', punkt: '5.9(3) (5.40a)', jednostka: '', warunek: 'max' } as const;
  if (stezonaZBoku(model.projekt)) return nieDotyczy({ ...opis, opis: 'Belkę trzyma z boku strop albo inny element.' });
  const L = x[x.length - 1]!;
  const stezenia = belka.podpory.filter((p) => p.blokujeSkrecanie).map((p) => zaokraglijX(p.x)).sort((a, b) => a - b);
  // Swobodny koniec bez stężenia: podwójny wysięg. Na wsporniku ściskany jest dół, w przęśle góra.
  const pola = [
    { od: 0, do: stezenia[0] ?? L, mnoznik: 2, b: dol },
    ...stezenia.slice(1).map((b, i) => ({ od: stezenia[i]!, do: b, mnoznik: 1, b: gora })),
    ...(stezenia.length > 0 ? [{ od: stezenia.at(-1)!, do: L, mnoznik: 2, b: dol }] : []),
  ].filter((p) => p.do > p.od);
  const kandydaci = pola.flatMap((p) => {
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
  const bMin = Math.ceil(Math.max(h / 2.5, (n.l0t * Math.cbrt(h)) ** 0.75 / 50 ** 0.75) / 10) * 10;
  return sprawdzenie({
    ...opis, wartosc: n.wartosc, granica: n.granica, x: (n.od + n.do) / 2,
    opis: {
      dobrze: 'Belka jest dość szeroka, żeby nie przechyliła się na bok.',
      zle: `Belka jest za wąska i może się przechylić na bok, czego program nie liczy. Połącz ją ze stropem na całej długości i zaznacz to w danych belki, dodaj stężenie albo poszerz ją do ${pl(bMin)} mm.`,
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
  const plyta = kawalki[0]!;
  return otwor ? Math.min(spod, srodniki.reduce((s, q) => s + q.b + (plyta.y1 - plyta.y0), 0)) : spod;
}

/** Reakcja rozłożona na powierzchnię podparcia i ukośne pasmo betonu, które do niej dochodzi. */
const docisk: Warunek = ({ model, przypadki, analiza }, slad) => {
  const { geometria, beton: { fck }, projekt: { belka, zbrojenie } } = model;
  const opis = { id: 'docisk', nazwa: 'Docisk nad podporą', grupa: 'nosnosc', punkt: '6.7, 6.5.4(4)', warunek: 'max', jednostka: 'MPa' } as const;
  const reakcje = obwiedniaReakcji(model, przypadki, 'sgn');
  const b = szerokoscOparcia(geometria);
  const niPrim = 1 - fck / 250;
  const kandydaci = belka.podpory.flatMap((podpora, nr): NaciskNaPodpore[] => {
    const R = reakcje[nr]!.Rmax;
    if (podpora.rodzaj === 'utwierdzenie' || podpora.szerokosc === 0 || R <= 1e-6) return [];
    const a = podpora.szerokosc;
    const sigma = (R * 1e3) / (a * b);
    const znak = koniecBelki(model, podpora);
    if (znak === null) return [{ podpora, R, a, sigma, krzyzulec: null, granica: niPrim * fcd(model), sigmaMax: sigma }];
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
    const a2 = a * sin + u * cot * sin;
    const krzyzulec = { cot, sin, u, a2, sigma: (R * 1e3) / sin / (a2 * b) };
    return [{ podpora, R, a, sigma, krzyzulec, granica: 0.85 * niPrim * fcd(model), sigmaMax: Math.max(sigma, krzyzulec.sigma) }];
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
      dobrze: `Beton nad podporą ${n.podpora.id} wytrzyma nacisk. Wytrzymałość samej podpory, na przykład muru, sprawdź osobno.`,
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
    if (p.rodzaj === 'utwierdzenie' || (os !== pierwsza && os !== ostatnia) || pierwsza === ostatnia) return [];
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

/**
 * Charakterystyczne obciążenie, które wisi w miejscu `x`, kN/m. Siłę skupioną podnoszą strzemiona na odcinku `zasieg` po obu stronach.
 * @param polozenie położenie pierwszej osi w przejeździe
 */
function zawieszone(o: OdDolu, polozenie: number | null, x: number, zasieg: number): number {
  if (o.rodzaj === 'liniowe') {
    const [a, b, qa, qb] = o.x1 <= o.x2 ? [o.x1, o.x2, o.q1, o.q2] : [o.x2, o.x1, o.q2, o.q1];
    return x < a || x > b || a === b ? 0 : qa + ((qb - qa) * (x - a)) / (b - a);
  }
  const osie = o.rodzaj === 'sila' ? [{ x: o.x, P: o.P }] : o.osie.map(({ dx, P }) => ({ x: (polozenie ?? o.x) + dx, P }));
  return osie.reduce((s, os) => (Math.abs(os.x - x) <= zasieg + 1e-9 ? s + os.P / (2 * zasieg) : s), 0);
}

/** Strzemiona najpierw podnoszą zawieszone obciążenie do góry, a dopiero potem przenoszą je na podporę, więc oba zadania się sumują. */
const podwieszenie: Warunek = ({ model, przypadki, analiza }, slad) => {
  const { x, geometria: { h }, projekt: { obciazenia } } = model;
  const opis = { id: 'podwieszenie', nazwa: 'Podwieszenie obciążenia od dołu', grupa: 'nosnosc', punkt: '6.2.1(9), 9.2.5', warunek: 'max', jednostka: 'cm²/m' } as const;
  const wiszace = obciazenia.filter((o): o is OdDolu => 'poziom' in o && o.poziom === 'dolna_polka');
  if (wiszace.length === 0) return nieDotyczy({ ...opis, opis: 'Wszystkie obciążenia działają od góry.' });
  // Jak dla belki opartej na belce: h/3 po obu stronach, rys. 9.7. Szerokości tego, co wisi, program nie zna, więc jej nie dolicza.
  const zasieg = h / 3000;
  const czesci = odcinki(model);
  const wPrzesle = (nr: number | null, i: number) => nr === null || (i >= czesci[nr]!.od && i <= czesci[nr]!.do);
  const wMiejscu = (i: number) => Math.max(0, najgorszyUkladStanu(model, przypadki, 'sgn', przypadki.map((p) => {
    const o = wiszace.find((q) => q.id === p.idObciazenia);
    return o && wPrzesle(p.przeslo, i) ? zawieszone(o, p.polozenie, x[i]!, zasieg) : 0;
  })).skutek);
  const { sgn, nosnosci } = analiza;
  let n: { i: number; q: number; odV: number; odQ: number; odT: number; jest: number } | undefined;
  for (let i = 0; i < x.length; i++) {
    const q = wMiejscu(i);
    if (q <= 1e-9) continue;
    const s = sekcjaW(model, i).strzemiona;
    const jest = s ? s.Asw / s.rozstaw : 0;
    // Redukcje siły przy podporze dotyczą obciążenia od góry, więc tu bierzemy ją w całości.
    const V = Math.max(Math.abs(sgn.Vmin[i]!), Math.abs(sgn.Vmax[i]!));
    const odV = V <= nosnosci.VRdc[i]! || nosnosci.VRds[i] === 0 ? 0 : (jest * V) / nosnosci.VRds[i]!;
    const T = Math.max(Math.abs(sgn.Tmin[i]!), Math.abs(sgn.Tmax[i]!));
    const odT = jest > 0 && T > nosnosci.TRdc[i]! ? jest * Math.min(1, stosunek(T, nosnosci.TRd[i]!)) : 0;
    const odQ = q / fywd(model);
    if (!n || (odV + odT + odQ) / jest > (n.odV + n.odT + n.odQ) / n.jest) n = { i, q, odV, odQ, odT, jest };
  }
  if (!n) return nieDotyczy({ ...opis, opis: 'Obciążenie od dołu leży poza belką.' });
  // mm²/mm to 10 cm²/m.
  const [potrzeba, jest] = [10 * (n.odV + n.odT + n.odQ), 10 * n.jest];
  slad?.push({
    symbol: 'q_d', punkt: opis.punkt, jednostka: 'kN/m', wynik: n.q,
    opis: `Obliczeniowe obciążenie zawieszone pod belką w x = ${pl(x[n.i]!, 2)} m. Siłę skupioną rozkładamy na strzemiona na długości ${pl(2 * zasieg * 1000)} mm.`,
    wzor: String.raw`q_d = \sum \gamma \cdot q_k`, podstawienie: tex(n.q, 2),
  }, {
    symbol: String.raw`(A_{sw}/s)_{pion}`, punkt: '6.2.1(9)', jednostka: 'cm²/m', wynik: 10 * n.odQ,
    opis: 'Strzemiona, które podnoszą to obciążenie do góry belki.',
    wzor: String.raw`\frac{q_d}{f_{ywd}}`, podstawienie: String.raw`\frac{${tex(n.q, 3)}}{${tex(fywd(model), 2)}} \cdot 10`,
  }, {
    symbol: String.raw`(A_{sw}/s)_{V}`, punkt: '6.2.3(3) (6.8)', jednostka: 'cm²/m', wynik: 10 * (n.odV + n.odT),
    opis: `Strzemiona zajęte przez ścinanie${n.odT > 0 ? ' i skręcanie' : ''}. Siły przy podporze nie zmniejszamy, bo to wolno tylko dla obciążenia od góry.`,
    wzor: String.raw`\frac{A_{sw}}{s} \cdot \frac{V_{Ed}}{V_{Rd,s}}`, podstawienie: tex(10 * (n.odV + n.odT), 3),
  }, {
    symbol: String.raw`(A_{sw}/s)_{razem}`, punkt: opis.punkt, jednostka: 'cm²/m', wynik: potrzeba,
    opis: 'Oba zadania razem. Tyle strzemion musi być w tym miejscu.',
    wzor: String.raw`(A_{sw}/s)_{pion} + (A_{sw}/s)_{V}`, podstawienie: `${tex(10 * n.odQ, 3)} + ${tex(10 * (n.odV + n.odT), 3)}`,
  });
  const s = sekcjaW(model, n.i).strzemiona;
  const rozstaw = s ? Math.max(10, Math.floor((s.rozstaw * jest) / potrzeba / 10) * 10) : 0;
  return sprawdzenie({
    ...opis, wartosc: potrzeba, granica: jest, x: x[n.i]!,
    opis: {
      dobrze: 'Strzemiona podnoszą obciążenie zawieszone od dołu i przenoszą jeszcze ścinanie.',
      zle: s
        ? `Obciążenie wisi na dole belki, a strzemiona w x = ${pl(x[n.i]!, 2)} m nie podniosą go razem ze ścinaniem. Zagęść je do co najwyżej ${pl(rozstaw)} mm.`
        : `Obciążenie wisi na dole belki, a w x = ${pl(x[n.i]!, 2)} m nie ma strzemion, które je podniosą. Dodaj strzemiona, co najmniej ${pl(potrzeba, 1)} cm² na metr.`,
    },
  });
};

// --- Lista ---

const WARUNKI = {
  granicaBelki, smukloscBoczna, docisk, podwieszenie, pretyNadPodpora, pretyWNarozach, klasaBetonu: klasaBetonuWSrodowisku, klasaStali,
  zakotwienieWUtwierdzeniu: ({ model, analiza }, slad) => zakotwienieWUtwierdzeniu(model, analiza, slad),
  odrywanie: ({ model, przypadki }, slad) => sprawdzOdrywanie(model, przypadki, slad),
} satisfies Record<string, Warunek>;

export const czyGraniczny = (id: string): id is keyof typeof WARUNKI => Object.hasOwn(WARUNKI, id);
export const sprawdzeniaGraniczne = (k: Kontekst): Sprawdzenie[] => Object.values<Warunek>(WARUNKI).map((w) => w(k));

export function sladGraniczny(k: Kontekst, id: keyof typeof WARUNKI): Krok[] {
  const slad: Krok[] = [];
  WARUNKI[id](k, slad);
  return slad;
}

export const uwagiGraniczne = (k: Kontekst): Uwaga[] => [...uwagiMlodegoBetonu(k.model), ...uwagiZakladow(k)];

/** Pręty z hurtowni mają najwyżej tyle, m. */
const DLUGOSC_HANDLOWA = 12;

/** Część pręta za końcem belki, w podporze, m. */
function wPodporze({ projekt: { belka, zbrojenie } }: Model, koniec: number): number {
  const p = belka.podpory.find((q) => zaokraglijX(q.x) === zaokraglijX(koniec));
  if (!p) return 0;
  // Utwierdzona belka zaczyna się w licu, a oparta w osi podpory.
  return Math.max(0, dlugoscZaLicem(p, zbrojenie.otulina) - (p.rodzaj === 'utwierdzenie' ? 0 : p.szerokosc / 2)) / 1000;
}

/** Dłuższy pręt trzeba złożyć z kawałków. Zakład kładziemy tam, gdzie pręty są najmniej potrzebne. */
function uwagiZakladow({ model, analiza: { sgnPrzesunieta } }: Kontekst): Uwaga[] {
  const warunki = warunkiGrup(model);
  return model.projekt.zbrojenie.prety.flatMap((g, nr): Uwaga[] => {
    const dlugosc = g.doX - g.odX + (g.odX <= 0 ? wPodporze(model, 0) : 0) + (g.doX >= model.projekt.belka.dlugosc ? wPodporze(model, model.projekt.belka.dlugosc) : 0);
    if (dlugosc <= DLUGOSC_HANDLOWA || g.doX - g.odX <= DLUGOSC_HANDLOWA / 2) return [];
    const { l0 } = dlugoscZakotwienia(model, g.srednica, warunki[nr]!);
    const wstep = { poziom: 'ostrzezenie', pole: `zbrojenie.prety.${nr}` } as const;
    const zaDlugie = `Pręty mają ${pl(dlugosc, 1)} m, a kupisz najwyżej ${DLUGOSC_HANDLOWA} m.`;
    // Grube albo gładkie pręty w słabym betonie: zakład zająłby więcej niż połowę pręta.
    if (l0 > (DLUGOSC_HANDLOWA * 1000) / 2) return [{ ...wstep, tresc: `${zaDlugie} Zakład musiałby mieć ${pl(l0 / 1000, 1)} m, więc połącz je łącznikami albo spawaniem.` }];
    const rozciaganie = (i: number) => Math.max(0, g.polozenie === 'gora' ? -sgnPrzesunieta.Mmin[i]! : g.polozenie === 'dol' ? sgnPrzesunieta.Mmax[i]!
      : Math.max(sgnPrzesunieta.Mmax[i]!, -sgnPrzesunieta.Mmin[i]!));
    const miejsca: number[] = [];
    // Od lewej: następny zakład jak najdalej, ale w drugiej połowie zasięgu pręta wybieramy miejsce o najmniejszym momencie.
    for (let od = g.odX - (g.odX <= 0 ? wPodporze(model, 0) : 0); od + DLUGOSC_HANDLOWA < g.odX + dlugosc;) {
      const [a, b] = [od + DLUGOSC_HANDLOWA / 2, od + DLUGOSC_HANDLOWA - l0 / 2000];
      let naj = -1;
      model.x.forEach((x, i) => { if (x >= a && x <= b && (naj < 0 || rozciaganie(i) <= rozciaganie(naj))) naj = i; });
      const x = naj < 0 ? b : model.x[naj]!;
      miejsca.push(x);
      od = x - l0 / 2000;
    }
    return [{
      ...wstep,
      tresc: `${zaDlugie} Połącz je na zakład ${pl(Math.ceil(l0 / 10) * 10)} mm, najlepiej w x = ${miejsca.map((x) => pl(x, 2)).join(' i ')} m, gdzie są najmniej potrzebne.`,
    }];
  });
}
