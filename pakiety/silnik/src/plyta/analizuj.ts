/**
 * Obliczenia płyty. Statyka, nośność i użytkowalność to te same funkcje co w belce, tylko na modelu z prętami w prawdziwym rozstawie.
 * Inne są warunki konstrukcyjne i rady: płyty nie ratuje się strzemionami, tylko rozstawem prętów i grubością.
 */
import { sladObliczen } from '../analizuj.ts';
import { zaokraglijX } from '../model.ts';
import { uwagiPozaNorma } from '../poza-norma.ts';
import { nosnoscBelki } from '../sgn/sytuacje.ts';
import { fcd, fyd, pl, wGore, type Strona } from '../sgn/wspolne.ts';
import { NAZWA, zapas } from '../sgn/wzdluz.ts';
import { przygotujUzytkowanie, sprawdzeniaSgu } from '../sgu/index.ts';
import { krzywiznaTemperatury, polaStanu, popekaneUkosnie } from '../sgu/pola.ts';
import { przypadkiPodstawowe, przypadkiRownowagi } from '../statyka/belka.ts';
import { obwiedniaReakcji, obwiedniaRownowagi, wspolczynnikiStanu, zlozStan } from '../statyka/kombinacje.ts';
import { uwagiUnoszenia } from '../statyka/unoszenie.ts';
import { wgNormy, type KrokZeZrodlem, type SprawdzenieZeZrodlem } from '../normy.ts';
import type { Analiza, IdStanu, PolaStanu, Uwaga, WynikAnalizy } from '../wyniki.ts';
import { krotkieCzesci, krotszeNizPlyta, nazwaCzesci, type Czesc } from './krotkie-przeslo.ts';
import { nachodzacePodpory, oparcieWPlycie } from '../oparcie.ts';
import { modelPlyty } from './model.ts';
import type { Plyta } from './schemat.ts';
import { oIleWyrownano, porownajMomenty } from './porownanie.ts';
import { bezSprawdzaniaRys, dWMiejscu, rozstawNaPole, rysyNieWymagane, sladWarunkuPlyty, warunkiPlyty } from './warunki.ts';

/** Ten sam kształt co wynik belki, więc przyjmują go `przekrojW`, `zapasBelki`, `ugiecieWCzasie` i wykresy. Kroki daje `sladPlyty`. */
export type WynikPlyty = (Extract<WynikAnalizy, { ok: true }> & { plyta: Plyta; wyrownanie?: number }) | Extract<WynikAnalizy, { ok: false }>;

/** Warunki dla belek, które w płycie nie mają sensu albo mają odpowiednik w `warunki.ts`. */
const TYLKO_BELKA = new Set([
  'zbrojenieMinimalne', 'stopienStrzemion', 'rozstawStrzemion', 'rozstawRamion', 'otulina', 'doprowadzeniePretow', 'zakotwienieNaPodporze', 'pretyNaObwodzie',
  'skrecanie', 'scinanieISkrecanie', 'granicaBelki', 'smukloscBoczna', 'podwieszenie', 'pretyNadPodpora', 'pretyWNarozach', 'sgu-boki',
]);

export function analizujPlyte(plyta: Plyta): WynikPlyty {
  const nachodzace = podporyNachodzace(plyta);

  if (nachodzace) return { ok: false, uwagi: [{ poziom: 'blad', pole: 'belka.podpory', tresc: nachodzace }], mechanizm: null };
  const model = modelPlyty(plyta);
  const statyka = przypadkiPodstawowe(model);

  if (!statyka.ok) {
    const { blad } = statyka;
    const pole = blad.rodzaj === 'przegub' ? `belka.przeguby.${plyta.belka.przeguby!.findIndex((g) => g.id === blad.idPrzegubu)}` : 'belka.podpory';

    return { ok: false, uwagi: [{ poziom: 'blad', pole, tresc: blad.opis }], mechanizm: blad.rodzaj === 'mechanizm' ? blad : null };
  }

  const przypadki = statyka.wartosc;
  const nosnosc = nosnoscBelki(model, przypadki);
  const { sgn, wytezenia: w } = nosnosc;
  const uzytkowanie = przygotujUzytkowanie(model, przypadki);
  const sgu = sprawdzeniaSgu(uzytkowanie);

  const zlozony = (stan: IdStanu) => {
    const mnozniki = wspolczynnikiStanu(model, przypadki, stan);

    return { mnozniki, ...zlozStan(przypadki, mnozniki) };
  };

  const stany = { teraz: zlozony('teraz'), sgn: zlozony('sgn'), charakterystyczna: zlozony('charakterystyczna'), quasiStala: zlozony('quasiStala') };

  const pola = (stan: Exclude<IdStanu, 'quasiStala'>): PolaStanu => {
    const { mnozniki, sily } = stany[stan];
    const udzial = (id: string) => mnozniki[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0;
    const p = polaStanu(model, sily, stan, { wymuszona: krzywiznaTemperatury(model, udzial) });

    return stan === 'charakterystyczna' && uzytkowanie.zMomentemWLicu ? uzytkowanie.zMomentemWLicu(stan, mnozniki, p) : p;
  };

  const charakterystyczna = pola('charakterystyczna');

  const obwiednieReakcji = {
    sgn: obwiedniaReakcji(model, przypadki, 'sgn'), rownowaga: obwiedniaRownowagi(model, przypadkiRownowagi(model, przypadki)),
    charakterystyczna: obwiedniaReakcji(model, przypadki, 'charakterystyczna'), quasiStala: obwiedniaReakcji(model, przypadki, 'quasiStala'),
  };

  const wyrownanie = model.wyrownaneMomenty ? oIleWyrownano(porownajMomenty(model, przypadki)) : 0;
  const kontekst = { plyta, model, obwiednia: sgn, wyrownanie };

  const sprawdzenia = [
    ...[...nosnosc.sprawdzenia, ...nosnosc.graniczne].filter((s) => !TYLKO_BELKA.has(s.id)),
    ...warunkiPlyty(kontekst), ...sgu.sprawdzenia.filter((s) => !TYLKO_BELKA.has(s.id)),
  ];

  const najmniejsze = [obwiednieReakcji.sgn, obwiednieReakcji.rownowaga].map((z) => z.map((r) => ({ idPodpory: r.idPodpory, R: r.Rmin })));

  const analiza: Analiza = {
    x: model.x, sgn, sgnPrzesunieta: nosnosc.sgnPrzesunieta, VEdMiarodajne: nosnosc.VEdMiarodajne,
    stany: { teraz: pola('teraz'), sgn: pola('sgn'), charakterystyczna, quasiStala: uzytkowanie.pokazUklad(stany.quasiStala.mnozniki, popekaneUkosnie(charakterystyczna)) },
    nosnosci: nosnosc.nosnosci, nosnosciBok: null,
    wytezenia: { ...w, ...sgu.wytezenia, miarodajne: w.zginanie.map((v, i) => Math.max(v, w.scinanie[i]!)) },
    reakcje: { teraz: stany.teraz.reakcje, sgn: stany.sgn.reakcje, charakterystyczna: stany.charakterystyczna.reakcje, quasiStala: stany.quasiStala.reakcje },
    obwiednieReakcji,
    sprawdzenia: wgNormy('EC2-1-1:2008', bezSprawdzaniaRys(kontekst, sprawdzenia) ? sprawdzenia.map(rysyNieWymagane) : sprawdzenia),
    zapas: nosnosc.zapas,
    ...(nosnosc.sytuacjaSgn && { sytuacjaSgn: nosnosc.sytuacjaSgn }),
    uwagi: [...uwagiZasiegu(plyta), ...uwagiKrotkich(plyta), ...[...uwagiUnoszenia(plyta.belka.podpory, najmniejsze), ...uwagiPozaNorma(model.projekt), ...sgu.uwagi].map((u) => ({ ...u, tresc: oPlycie(u.tresc) }))],
    pozar: null, krzywe: null, strop: null,
  };

  const wynik = { ok: true, model, analiza, plyta, ...(model.wyrownaneMomenty && { wyrownanie }) } as const;

  return { ...wynik, analiza: { ...analiza, sprawdzenia: analiza.sprawdzenia.map((s) => poPlytowemu(wynik, s)) } };
}

/** Zdania silnika mówią o belce, a „płyta” odmienia się tak samo. */
const oPlycie = (tekst: string): string => tekst.replace(/(?<!\p{L})([Bb])el(ka|ki|ce|kę|ką|ek)(?!\p{L})/gu, (_, b: string, koniec: keyof typeof ODMIANA) => (b === 'B' ? 'P' : 'p') + ODMIANA[koniec]);

const ODMIANA = { ka: 'łyta', ki: 'łyty', ce: 'łycie', kę: 'łytę', ką: 'łytą', ek: 'łyt' } as const;

/** Te same liczby co w belce, ale zdanie mówi o płycie: rozstaw zamiast sztuk i grubość zamiast strzemion. */
function poPlytowemu({ model, analiza, plyta }: Extract<WynikPlyty, { ok: true }>, s: SprawdzenieZeZrodlem): SprawdzenieZeZrodlem {
  if (s.x === null || (s.id !== 'zginanie' && s.id !== 'scinanie')) return { ...s, opis: oPlycie(s.opis) };
  const gdzie = `x = ${pl(s.x, 2)} m`;
  const zle = s.status === 'przekroczone';

  if (s.id === 'scinanie') {
    return { ...s, opis: zle ? `Sam beton nie przeniesie siły poprzecznej w ${gdzie}. Zwiększ grubość płyty albo zagęść nad podporą pręty. Strzemion w płycie cieńszej niż 200 mm norma nie pozwala liczyć (9.3.2(1)).` : `Sam beton przenosi siłę poprzeczną w ${gdzie}. ${zapas(s.wytezenie)}` };
  }

  const i = analiza.x.findIndex((x) => x >= s.x! - 1e-9);
  const strona: Strona = analiza.sgnPrzesunieta.Mmax[i]! / analiza.nosnosci.MRdDol[i]! >= -analiza.sgnPrzesunieta.Mmin[i]! / analiza.nosnosci.MRdGora[i]! ? 'dol' : 'gora';

  if (!zle) return { ...s, opis: `Pręty ${NAZWA[strona]} przenoszą moment w ${gdzie}. ${zapas(s.wytezenie)}` };
  const srednica = plyta.zbrojenie.prety.find((g) => g.polozenie === strona)?.srednica ?? 8;
  const As = potrzebnePole(model.beton.eta * fcd(model), fyd(model), dWMiejscu(model, i, strona), s.wartosc);
  const rozstaw = As === null ? 0 : Math.floor(rozstawNaPole(srednica, As) / 10) * 10;

  return {
    ...s, opis: As === null || rozstaw < 70 ? `Płyta jest za cienka na moment w ${gdzie}. Zwiększ grubość${As === null ? '' : ` albo użyj prętów grubszych niż ⌀${pl(srednica)}`}.`
      : `W ${gdzie} pręty ${NAZWA[strona]} nie wystarczą: potrzeba ${wGore(As / 100, 2)} cm²/m, na przykład ⌀${pl(srednica)} co ${pl(rozstaw)} mm.`,
  };
}

/** Pole prętów na metr z prostokątnego wykresu naprężeń, mm²/m. null = beton nie zrównoważy takiego momentu. @param M kNm/m */
export function potrzebnePole(fc: number, fy: number, d: number, M: number): number | null {
  const mu = (M * 1e6) / (fc * 1000 * d * d);

  return mu > 0.5 ? null : ((1 - Math.sqrt(1 - 2 * mu)) * fc * 1000 * d) / fy;
}

function uwagiZasiegu({ belka, obciazenia }: Plyta): Uwaga[] {
  return obciazenia.flatMap((o, i): Uwaga[] => {
    const [od, dokad] = o.rodzaj === 'liniowe' ? [Math.min(o.x1, o.x2), Math.max(o.x1, o.x2)] : 'x' in o ? [o.x, o.x] : [0, 0];

    if (o.rodzaj === 'liniowe' && zaokraglijX(od) === zaokraglijX(dokad)) return [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${o.nazwa || 'Obciążenie'}: początek i koniec są w tym samym miejscu, więc nie działa.` }];

    return od < 0 || dokad > belka.dlugosc + 1e-9
      ? [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${o.nazwa || 'Obciążenie'}: część leży poza płytą i nie jest liczona.` }] : [];
  });
}

function podporyNachodzace(plyta: Plyta): string | null {
  const para = nachodzacePodpory(plyta.belka.podpory, (s) => oparcieWPlycie(plyta, s));

  return para && `Podpory ${para.lewa.id} i ${para.prawa.id} stoją co ${pl(para.prawa.x - para.lewa.x, 2)} m, a mają szerokość ${pl(para.lewa.szerokosc)} i ${pl(para.prawa.szerokosc)} mm, więc nachodzą na siebie. Rozsuń je albo zostaw jedną szerszą.`;
}

function nazwy(lista: readonly Czesc[], { belka: { podpory } }: Plyta): string {
  const przesla = lista.filter((c) => c.uklad !== 'wspornik');
  const wszystkie = przesla.length > 1 && przesla.length === podpory.length - 1;

  return [...(wszystkie ? ['Wszystkie przęsła'] : przesla.map(nazwaCzesci)), ...lista.flatMap((c) => (c.uklad === 'wspornik' ? [nazwaCzesci(c)] : []))].join(', ');
}

function uwagiKrotkich(plyta: Plyta): Uwaga[] {
  const krotkie = krotkieCzesci(plyta);
  const szerokieBelki = krotszeNizPlyta(plyta).filter((c) => !krotkie.some((k) => k.od === c.od && k.do === c.do));

  return [
    ...(krotkie.length > 0 ? [`${nazwy(krotkie, plyta)}: krócej niż trzy grubości płyty, więc program liczy tam tarczę, czyli ściąg, krzyżulec i zakotwienie (5.3.1(3), 6.5). Momenty są z belki ciągłej, bez odkształceń od ścinania.`] : []),
    ...(szerokieBelki.length > 0 ? [`${nazwy(szerokieBelki, plyta)}: krócej niż pięć grubości, więc norma nazywa je belką, a nie płytą (5.3.1(4)). Nośność liczy się tak samo, a rysy trzeba sprawdzić także w płycie do 200 mm.`] : []),
  ].map((tresc) => ({ poziom: 'informacja', pole: 'belka.podpory', tresc }));
}

/** Kroki obliczeń jednego sprawdzenia płyty, wspólnego z belką albo własnego. */
export function sladPlyty(wynik: Extract<WynikPlyty, { ok: true }>, id: string): KrokZeZrodlem[] {
  const wlasny = sladWarunkuPlyty({ plyta: wynik.plyta, model: wynik.model, obwiednia: wynik.analiza.sgn, wyrownanie: wynik.wyrownanie ?? 0 }, id);

  return wlasny ? wgNormy('EC2-1-1:2008', wlasny) : sladObliczen(wynik, id).map((k) => ({ ...k, opis: oPlycie(k.opis) }));
}
