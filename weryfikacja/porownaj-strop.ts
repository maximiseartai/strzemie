/**
 * Porównuje siły w stropie i płytę z rachunkiem w Pythonie (`strop.py`): 100 losowych stropów obiema drogami i 80 losowych płyt.
 *
 *   npx tsx weryfikacja/porownaj-strop.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { analizujPlyte, nowaPlyta, nowyProjekt, RODZAJE_PODPOR, wymiarujPlyte, zbudujModel, type IdOddzialywania, type KlasaBetonu, type KlasaEkspozycji, type Obciazenie, type Plyta, type Podpora, type Projekt } from '@strzemie/silnik';
import { bilans, drogaDoGruntu, PODSTAWA, policzSily, silySztuki, skrajneStyku, zestawySil, type Droga, type Element, type Polaczenie, type Teczka } from '@strzemie/strop';

/** Siły są liniowe, więc zostaje samo zaokrąglenie. Nośność ma osobne całkowanie. Moment płyty silnik bierze z 30 stacji na przęsło, a szczyt między nimi jest wyższy najwyżej o 0,17%. */
const TOLERANCJE = {
  'płyta na żebro': 1e-6, 'żebro na podciąg': 1e-6, 'żebro na podciąg, jak na zajęciach': 1e-6, 'podciąg na słup': 1e-6, 'zestawy sił słupa': 1e-6, 'udział siły 1 kN': 1e-6, 'bilans z Pythonem': 1e-8, 'bilans z gruntem': 1e-9,
  'moment płyty': 2e-3, 'potrzebne zbrojenie płyty': 2e-3, 'M_Rd płyty': 5e-4, 'V_Rd,c płyty': 1e-6, 'warunki z 9.3 i otulina': 1e-6,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;
const wpisy = new Map<Wielkosc, { ile: number; naj: number; gdzie: string }>((Object.keys(TOLERANCJE) as Wielkosc[]).map((k) => [k, { ile: 0, naj: 0, gdzie: '' }]));
function porownaj(co: Wielkosc, gdzie: string, silnik: number | undefined, odniesienie: number, skala = Math.abs(odniesienie)): void {
  const w = wpisy.get(co)!;
  const odchylka = silnik === undefined || !Number.isFinite(silnik) ? Infinity : Math.abs(silnik - odniesienie) / Math.max(skala, 1e-9);
  w.ile++;
  if (odchylka > w.naj) [w.naj, w.gdzie] = [odchylka, `${gdzie}: ${silnik} wobec ${odniesienie}`];
}

type Zmienne = [IdOddzialywania, number][];
type Styk = Record<string, number>;
type Zestaw = Record<'N' | 'Ndol' | 'M' | 'Mdol' | 'H', number>;
interface Wyniki {
  plyta: Styk[]; zebra: Styk[][]; droga: Record<string, number>; bilans: { stale: number; zmienne: number };
  slupy: { stale: number; staleM: number; skrajne: Record<string, [number, number]>; zestawyUklad: Record<string, Zestaw>; zestawyZajecia: Record<string, Zestaw> }[];
}
interface Strop {
  id: string; zebra: number[]; podciagi: number[]; slupy: number[]; punkt: [number, number];
  plyta: { L: number; podpory: number[]; grubosc: number; g: number; zmienne: Zmienne };
  zebro: { L: number; podpory: number[]; bw: number; h: number; hf: number; bf: number; zmienne: Zmienne; sila: [number, number, IdOddzialywania] | null };
  podciag: { L: number; podpory: number[]; b: number; h: number; x_zeber: number[]; obrot: number[]; g: number };
  slup: { bok: number; H: number; podstawa: 'przegub' | 'utwierdzenie'; dach: [number, number] | null };
  stopa: { B: number; L: number; h: number; D: number; zasypka: number; posadzka: number };
  wyniki: Record<Droga, Wyniki>;
}
interface PlytaOdniesienia {
  id: string; podpory: number[]; grubosc: number; beton: KlasaBetonu; ekspozycja: KlasaEkspozycji; lata: 50 | 100; otulina: number; dol: [number, number]; gora: [number, number]; rozdzielcze: [number, number]; g: number; q: number; kategoria: IdOddzialywania;
  wyniki: Record<'MRdDol' | 'MRdGora' | 'VRdcDol' | 'AsMinDol' | 'AsMinGora' | 'AsDol' | 'AsGora' | 'rozstawMax' | 'rozdzielczeMin' | 'rozdzielczeMaxRozstaw' | 'otulina', number> & { wymiarowanie: { miejsce: string; M: number; As: number }[] };
}
const { stropy, plyty } = JSON.parse(readFileSync(new URL('./odniesienie/strop.json', import.meta.url), 'utf8')) as { stropy: Strop[]; plyty: PlytaOdniesienia[] };

const id = (i: number): string => String.fromCharCode(65 + i);
const podpora = (x: number, i: number, obrot = 0): Podpora => ({
  id: id(i), x, szerokosc: 0, osiadanie: 0, blokujeSkrecanie: true,
  wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy, ...(obrot > 0 && { obrot: { sztywnosc: obrot } }) },
});
const rowne = (nazwa: string, dzialanie: IdOddzialywania, q: number, L: number): Obciazenie & { rodzaj: 'liniowe' } => ({ id: nazwa, nazwa, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

function teczka(s: Strop, droga: Droga): Teczka {
  const { parametry } = nowyProjekt();
  const plyta: Plyta = { ...nowaPlyta(), grubosc: s.plyta.grubosc, belka: { dlugosc: s.plyta.L, podpory: s.plyta.podpory.map((x, i) => podpora(x, i)) }, obciazenia: [rowne('g', 'G', s.plyta.g, s.plyta.L), ...s.plyta.zmienne.map(([d, q]) => rowne(`q-${d}`, d, q, s.plyta.L))] };
  const zebro: Projekt = {
    ...nowyProjekt(), nazwa: 'Żebro', belka: { dlugosc: s.zebro.L, podpory: s.zebro.podpory.map((x, i) => podpora(x, i)) },
    przekroj: { ksztalt: 'teowy', bw: s.zebro.bw, h: s.zebro.h, bf: s.zebro.bf, hf: s.zebro.hf, polka: 'gora' },
    obciazenia: [...s.zebro.zmienne.map(([d, q]) => rowne(`q-${d}`, d, q, s.zebro.L)), ...(s.zebro.sila ? [{ id: 'P', nazwa: 'P', dzialanie: s.zebro.sila[2], rodzaj: 'sila', x: s.zebro.sila[0], P: s.zebro.sila[1], mimosrod: 0 } as const] : [])],
  };
  const podciag: Projekt = { ...nowyProjekt(), nazwa: 'Podciąg', przekroj: { ksztalt: 'prostokat', b: s.podciag.b, h: s.podciag.h }, obciazenia: [rowne('g', 'G', s.podciag.g, s.podciag.L)], belka: { dlugosc: s.podciag.L, podpory: s.podciag.podpory.map((x, i) => podpora(x, i)) } };
  // Podatność na obrót jest podana względem EI podciągu, a silnik chce kNm/rad.
  const m = zbudujModel(podciag);
  const EI = m.beton.Ecm * m.geometria.I * 1e-9;
  podciag.belka.podpory = s.podciag.podpory.map((x, i) => podpora(x, i, s.podciag.obrot[i]! * EI));
  const [nz, nb, ns] = [s.zebra.length, s.podciagi.length, s.slupy.length];
  const elementy: Element[] = [
    { id: 'plyta', rodzaj: 'plyta', plyta }, { id: 'zebro', rodzaj: 'belka', projekt: zebro, ile: nz }, { id: 'podciag', rodzaj: 'belka', projekt: podciag, ile: nb },
    { id: 'slup', rodzaj: 'slup', ile: nb * ns, slup: {
      nazwa: 'Słup', przekroj: { ksztalt: 'prostokat', b: s.slup.bok, h: s.slup.bok }, wysokosc: s.slup.H, ciezar: 25, podstawa: s.slup.podstawa, parametry,
      obciazenia: s.slup.dach ? [{ id: 'dach-g', nazwa: 'Dach', dzialanie: 'G', N: s.slup.dach[0], M: 0 }, { id: 'dach-s', nazwa: 'Śnieg', dzialanie: 'snieg', N: s.slup.dach[1], M: 0 }] : [],
    } },
    { id: 'stopa', rodzaj: 'stopa', ile: nb * ns, stopa: { nazwa: 'Stopa', B: s.stopa.B, L: s.stopa.L, wysokosc: s.stopa.h, ciezar: 25, parametry, ustawienia: { glebokosc: s.stopa.D, zasypka: s.stopa.zasypka, naziom: s.stopa.posadzka } } },
  ];
  const polaczenia: Polaczenie[] = [
    ...s.zebra.map((k, nr) => ({ id: `p${nr}`, z: { element: 'plyta', podpora: id(k) }, do: { element: 'zebro', nr } })),
    ...s.zebra.flatMap((_, nr) => s.podciagi.map((m2, b) => ({ id: `z${nr}-${b}`, z: { element: 'zebro', nr, podpora: id(m2) }, do: { element: 'podciag', nr: b, x: s.podciag.x_zeber[nr]! } }))),
    ...s.podciagi.flatMap((_, b) => s.slupy.map((c, i) => ({ id: `b${b}-${i}`, z: { element: 'podciag', nr: b, podpora: id(c) }, do: { element: 'slup', nr: b * ns + i } }))),
    ...Array.from({ length: nb * ns }, (_, nr) => ({ id: `s${nr}`, z: { element: 'slup', nr, podpora: PODSTAWA }, do: { element: 'stopa', nr } })),
  ];
  return { rodzaj: 'teczka', wersja: 1, nazwa: s.id, elementy, polaczenia, ustawienia: { droga, skladanie: 'uklad' } };
}

/** Największa reakcja w stropie, bo zero porównuje się względem niej, a nie samego siebie. */
const najwieksza = (o: Styk): number => Math.max(1, ...Object.values(o).map(Math.abs));

const czasy: number[] = [];
for (const s of stropy) {
  for (const droga of ['reakcja', 'pasmo'] as const) {
    const o = s.wyniki[droga];
    const t = teczka(s, droga);
    const start = performance.now();
    const sily = policzSily(t);
    czasy.push(performance.now() - start);
    const gdzie = `${s.id} ${droga}`;
    if (!sily.ok || sily.nieliczone.size > 0) throw new Error(`${gdzie}: ${sily.ok ? [...sily.nieliczone.values()][0]!.powod : 'pętla'}`);
    const styk = (co: Wielkosc, miejsce: string, element: string, nr: number, nrPodpory: number, odniesienie: Styk) => {
      const oddana = silySztuki(sily, element, nr)!.oddaje.find((q) => q.podpora === id(nrPodpory))!;
      const k = skrajneStyku(oddana.sila.uklad);
      const skala = najwieksza(odniesienie);
      porownaj(co, miejsce, k.stale, odniesienie['stale']!, skala);
      for (const [klucz, v] of Object.entries(odniesienie)) {
        const [rodzaj, d] = klucz.split(' ');
        if (rodzaj === 'max' || rodzaj === 'min') porownaj(co, `${miejsce} ${klucz}`, k.zmienne.find((q) => q.dzialanie === d)?.[rodzaj], v, skala);
        if (rodzaj === 'zajecia' && oddana.polaczenie) porownaj('żebro na podciąg, jak na zajęciach', `${miejsce} ${klucz}`, skrajneStyku(oddana.sila.zajecia).zmienne.find((q) => q.dzialanie === d)?.max ?? 0, v, skala);
      }
    };
    o.plyta.forEach((q, k) => styk('płyta na żebro', `${gdzie} płyta ${id(k)}`, 'plyta', 0, k, q));
    o.zebra.forEach((lista, nr) => lista.forEach((q, k) => styk('żebro na podciąg', `${gdzie} żebro ${nr} ${id(k)}`, 'zebro', nr, k, q)));
    o.slupy.forEach((q, nr) => {
      const { przekroje } = silySztuki(sily, 'slup', nr)!;
      const k = skrajneStyku(przekroje!.gora.uklad);
      const skala = Math.max(1, Math.abs(q.stale));
      porownaj('podciąg na słup', `${gdzie} słup ${nr}`, k.stale, q.stale, skala);
      for (const [d, [max, min]] of Object.entries(q.skrajne)) {
        const z = k.zmienne.find((v) => v.dzialanie === d);
        porownaj('podciąg na słup', `${gdzie} słup ${nr} max ${d}`, z?.max, max, skala);
        porownaj('podciąg na słup', `${gdzie} słup ${nr} min ${d}`, z?.min, min, skala);
      }
      for (const [skladanie, lista] of [['uklad', q.zestawyUklad], ['zajecia', q.zestawyZajecia]] as const) {
        const nasze = zestawySil(przekroje!, skladanie, nowyProjekt().parametry);
        for (const [idZestawu, z] of Object.entries(lista)) {
          const n = nasze.find((v) => v.id === idZestawu);
          // Przy momencie i sile, które w dwóch kombinacjach wychodzą równe, wybór może być inny, więc porównujemy wielkość, dla której zestaw powstał, i resztę.
          for (const co of ['N', 'Ndol', 'M', 'Mdol', 'H'] as const) porownaj('zestawy sił słupa', `${gdzie} słup ${nr} ${skladanie} ${idZestawu} ${co}`, n?.[co], z[co], Math.max(1, Math.abs(z.N)));
        }
      }
    });
    const d = drogaDoGruntu(t, sily, { x: s.punkt[0], z: s.punkt[1] })!;
    const naGruncie = new Map<string, number>();
    for (const q of d.styki.filter((v) => !v.do)) {
      const nrPodpory = q.z.podpora.charCodeAt(0) - 65;
      const klucz = q.z.element === 'stopa' ? `stopa ${q.z.nr}` : q.z.element === 'plyta' ? `plyta ${nrPodpory}` : `${q.z.element} ${q.z.nr} ${nrPodpory}`;
      naGruncie.set(klucz, (naGruncie.get(klucz) ?? 0) + q.udzial);
    }
    for (const [klucz, v] of Object.entries(o.droga)) porownaj('udział siły 1 kN', `${gdzie} ${klucz}`, naGruncie.get(klucz) ?? 0, v, 1);
    const b = bilans(sily)!;
    porownaj('bilans z Pythonem', gdzie, b.polozono.stale, o.bilans.stale);
    porownaj('bilans z Pythonem', gdzie, b.polozono.zmienne, o.bilans.zmienne);
    porownaj('bilans z gruntem', gdzie, b.naGruncie.stale, b.polozono.stale);
    porownaj('bilans z gruntem', gdzie, b.naGruncie.zmienne, b.polozono.zmienne);
  }
}

for (const p of plyty) {
  const L = p.podpory.at(-1)!;
  const nowa = nowaPlyta();
  const plyta: Plyta = {
    ...nowa, grubosc: p.grubosc, belka: { dlugosc: L, podpory: p.podpory.map((x, i) => podpora(x, i)) }, materialy: { ...nowa.materialy, beton: p.beton },
    srodowisko: { ...nowa.srodowisko, ekspozycja: p.ekspozycja, okresUzytkowania: p.lata }, obciazenia: [rowne('g', 'G', p.g, L), rowne('q', p.kategoria, p.q, L)],
    zbrojenie: { otulina: p.otulina, prety: (['dol', 'gora'] as const).map((s) => ({ id: s, polozenie: s, srednica: p[s][0], rozstaw: p[s][1], odX: 0, doX: L })), rozdzielcze: { srednica: p.rozdzielcze[0], rozstaw: p.rozdzielcze[1] } },
  };
  const w = analizujPlyte(plyta);
  if (!w.ok) throw new Error(p.id);
  const o = p.wyniki;
  const srodek = Math.floor(w.analiza.x.length / 2);
  porownaj('M_Rd płyty', `${p.id} dół`, w.analiza.nosnosci.MRdDol[srodek], o.MRdDol);
  porownaj('M_Rd płyty', `${p.id} góra`, w.analiza.nosnosci.MRdGora[srodek], o.MRdGora);
  // Tam, gdzie w żadnym układzie góra nie jest rozciągana, o ścinaniu decydują pręty dolne. W krótkim przęśle obok długiego takiego miejsca nie ma.
  const wPrzesle = w.analiza.x.findIndex((x, i) => x >= p.podpory[1]! * 0.3 && x <= p.podpory[1]! * 0.6 && w.analiza.sgnPrzesunieta.Mmin[i]! >= 0);
  if (wPrzesle >= 0) porownaj('V_Rd,c płyty', p.id, w.analiza.nosnosci.VRdc[wPrzesle], o.VRdcDol);
  const wiersze = wymiarujPlyte(w);
  for (const q of o.wymiarowanie) {
    const r = wiersze.find((v) => v.nazwa === q.miejsce);
    porownaj('moment płyty', `${p.id} ${q.miejsce}`, r?.MEd, q.M, Math.max(...o.wymiarowanie.map((v) => v.M)));
    if (!r?.zaCienka) porownaj('potrzebne zbrojenie płyty', `${p.id} ${q.miejsce}`, r?.As1, q.As, Math.max(...o.wymiarowanie.map((v) => v.As)));
  }
  const s = (nazwa: string) => w.analiza.sprawdzenia.find((v) => v.id === `plyta-${nazwa}`)!;
  const minimum = s('zbrojenieMinimalne');
  const [dol, gora] = [o.AsMinDol / o.AsDol, o.AsMinGora / o.AsGora];
  const zGora = p.podpory.length > 2;
  porownaj('warunki z 9.3 i otulina', `${p.id} minimum`, minimum.wytezenie, zGora ? Math.max(dol, gora) : dol);
  const [rd, rg] = [p.dol[1], p.gora[1]];
  porownaj('warunki z 9.3 i otulina', `${p.id} rozstaw`, s('rozstawPretow').wytezenie, Math.max(rd, zGora ? rg : 0) / o.rozstawMax);
  porownaj('warunki z 9.3 i otulina', `${p.id} rozdzielcze`, s('zbrojenieRozdzielcze').granica * 100, o.rozdzielczeMin);
  porownaj('warunki z 9.3 i otulina', `${p.id} rozstaw rozdzielczych`, s('rozstawRozdzielczych').granica, o.rozdzielczeMaxRozstaw);
  porownaj('warunki z 9.3 i otulina', `${p.id} otulina`, s('otulina').granica, o.otulina);
}

let kod = 0;
console.log(`${stropy.length} stropów obiema drogami i ${plyty.length} płyt\n`);
for (const [co, { ile, naj, gdzie }] of wpisy) {
  const zle = ile === 0 || naj > TOLERANCJE[co];
  if (zle) kod = 1;
  console.log(`${zle ? 'ŹLE ' : 'ok  '} ${co.padEnd(38)} ${String(ile).padStart(6)} porównań, największa odchyłka ${(naj * 100).toExponential(1)}%, tolerancja ${(TOLERANCJE[co] * 100).toExponential(1)}%${zle ? `\n       ${gdzie}` : ''}`);
}
czasy.sort((a, b) => a - b);
console.log(`\nSiły całego stropu: mediana ${czasy[czasy.length >> 1]!.toFixed(1)} ms, 95% poniżej ${czasy[Math.floor(czasy.length * 0.95)]!.toFixed(1)} ms`);
process.exit(kod);
