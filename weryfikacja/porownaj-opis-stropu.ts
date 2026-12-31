import { readFileSync } from 'node:fs';
import { analizujPlyte, betonKlasy, momentyWyrownane, nowaPlyta, odlegloscOsiPlyty, odlegloscOsiSlupa, otulinaBelki, otulinaPlyty, otulinaSlupa, projektPlyty, type DaneSlupa, type IdOddzialywania, type KlasaBetonu, type KlasaEkspozycji, type KlasaTablicy, type Plyta } from '@strzemie/silnik';
import { policzSily, silySztuki, skrajneStyku, zbierzObciazenia, zestawySil, type Droga, type TabelaObciazen } from '@strzemie/strop';
import { podpora, rowne, teczka, type Strop } from './losowy-strop.ts';

const TOLERANCJE = {
  'tabela płyty': 1e-6, 'tabela żebra': 1e-6, 'siły na podciąg w tabeli': 1e-6, 'ciężar podciągu w tabeli': 1e-6, 'tabela słupa': 1e-6, 'tabela stopy': 1e-6,
  'otulina z trwałości i przyczepności': 1e-9, 'oś pręta w pożarze': 1e-9,
  'momenty po wyrównaniu': 1e-7, 'najmniejszy moment w przęśle': 1e-7, 'obwiednia po wyrównaniu': 3e-3, 'czy wolno wyrównać': 0,
  'działanie w wierszu': 1e-9, 'suma tabeli z siłą na styku': 1e-9, 'obliczeniowa suma z siłą w słupie': 1e-9,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;
type Suma = Record<'stale' | 'zmienne' | '6.10a' | '6.10b', number>;
interface Odniesienie {
  plyta: Suma;
  zebra: Suma[];
  podciagi: { sily: Suma[]; wlasny: Suma }[];
  slupy: Suma[];
  stopy: Suma[];
}

const wpisy = new Map((Object.keys(TOLERANCJE) as Wielkosc[]).map((k) => [k, { ile: 0, naj: 0, gdzie: '' }]));
function porownaj(co: Wielkosc, gdzie: string, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)): void {
  const w = wpisy.get(co)!;
  const odchylka = Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(skala, 1e-6) : Infinity;
  w.ile++;
  if (odchylka > w.naj) [w.naj, w.gdzie] = [odchylka, `${gdzie}: ${silnik} wobec ${odniesienie}`];
}

const tresc = (plik: string): string => readFileSync(new URL(`./odniesienie/${plik}`, import.meta.url), 'utf8');
const { stropy }: { stropy: Strop[] } = JSON.parse(tresc('strop.json'));
interface Otulina {
  id: string; element: 'plyta' | 'belka' | 'slup'; ekspozycja: KlasaEkspozycji; beton: KlasaBetonu; lata: 50 | 100; kruszywo: number; odchylka: number; pret: number; strzemie: number; klasa: KlasaTablicy; przesel: number; bok: number; pretow: number;
  wynik: { trwalosc: number; otulina: number; os: number | null };
}
interface Plastyczna {
  id: string; przesla: number[]; szerokosci: number[]; grubosc: number; g: number; zmienne: [IdOddzialywania, number][]; srednica: number; rozstaw: number;
  wynik: { p: number; przesla: number[]; podpory: number[]; najmniejsze: (number | null)[]; obwiednia: [x: number, min: number, max: number][]; wolno: boolean };
}
const { stropy: odniesienia, otuliny, plastyczne }: { stropy: Record<string, Record<Droga, Odniesienie>>; otuliny: Otulina[]; plastyczne: Plastyczna[] } = JSON.parse(tresc('opis-stropu.json'));

for (const q of plastyczne) {
  const osie = q.przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
  const L = osie.at(-1)!;
  const wzor = nowaPlyta();
  const w = analizujPlyte({
    ...wzor, metoda: 'plastyczna', grubosc: q.grubosc, belka: { dlugosc: L, podpory: osie.map((x, i) => ({ ...podpora(x, i), szerokosc: q.szerokosci[i]!, zespolona: true })) }, materialy: { ...wzor.materialy, beton: 'C25/30' },
    obciazenia: [rowne('g', 'G', q.g, L), ...q.zmienne.map(([d, v]) => rowne(`q-${d}`, d, v, L))],
    zbrojenie: { ...wzor.zbrojenie, otulina: 20, prety: (['dol', 'gora'] as const).map((s) => ({ id: s, polozenie: s, srednica: q.srednica, rozstaw: q.rozstaw, odX: 0, doX: L })) },
  });
  if (!w.ok) throw new Error(q.id);
  const m = momentyWyrownane(w.model)!;
  const { x, sgn } = w.analiza;
  porownaj('czy wolno wyrównać', q.id, w.model.wyrownaneMomenty ? 1 : 0, q.wynik.wolno ? 1 : 0, 1);
  porownaj('momenty po wyrównaniu', `${q.id} p`, m.p, q.wynik.p);
  q.wynik.przesla.forEach((M, i) => porownaj('momenty po wyrównaniu', `${q.id} przęsło ${i + 1}`, m.przesla[i]!.M, M));
  q.wynik.podpory.forEach((M, i) => porownaj('momenty po wyrównaniu', `${q.id} podpora ${i + 1}`, m.podpory[i]!.M, M));
  q.wynik.najmniejsze.forEach((M, i) => { if (M !== null) porownaj('najmniejszy moment w przęśle', `${q.id} przęsło ${i + 1}`, m.przesla[i]!.Mmin ?? NaN, M, q.wynik.przesla[i]); });
  if (!q.wynik.wolno) continue;
  const najwiekszy = Math.max(...q.wynik.podpory);
  for (const [gdzie, min, max] of q.wynik.obwiednia) {
    const i = x.findIndex((v) => v >= gdzie);
    const przyLicu = m.podpory.some((q) => [x[i - 1]!, x[i]!].some((v) => v >= q.od - 1e-9 && v <= q.do + 1e-9));
    if (przyLicu) continue;
    const wMiejscu = (t: ArrayLike<number>) => t[i - 1]! + ((t[i]! - t[i - 1]!) * (gdzie - x[i - 1]!)) / (x[i]! - x[i - 1]!);
    porownaj('obwiednia po wyrównaniu', `${q.id} dół ${gdzie}`, wMiejscu(sgn.Mmax), max, najwiekszy);
    porownaj('obwiednia po wyrównaniu', `${q.id} góra ${gdzie}`, wMiejscu(sgn.Mmin), min, najwiekszy);
  }
}

for (const q of otuliny) {
  const { fck } = betonKlasy(q.beton);
  const wzor = nowaPlyta();
  const srodowisko = { ...wzor.srodowisko, ekspozycja: q.ekspozycja, okresUzytkowania: q.lata };
  const plyta: Plyta = { ...wzor, srodowisko, materialy: { ...wzor.materialy, kruszywo: q.kruszywo }, zbrojenie: { ...wzor.zbrojenie, odchylkaOtuliny: q.odchylka, prety: wzor.zbrojenie.prety.map((g) => ({ ...g, srednica: q.pret })) } };
  const belka = projektPlyty(plyta);
  const strzemiona = [{ id: 's', odX: 0, doX: 1, srednica: q.strzemie, ramiona: 2, rozstaw: 100 }];
  const slup = { srodowisko, beton28: betonKlasy(q.beton), kruszywo: q.kruszywo, zbrojenie: { odchylkaOtuliny: q.odchylka, strzemiona: { srednica: q.strzemie } } } as DaneSlupa;
  const w = q.element === 'plyta' ? otulinaPlyty(plyta, fck) : q.element === 'belka' ? otulinaBelki({ ...belka, zbrojenie: { ...belka.zbrojenie, strzemiona } }, fck) : otulinaSlupa(slup, [q.pret]);
  porownaj('otulina z trwałości i przyczepności', q.id, w.wymagana, q.wynik.otulina);
  porownaj('otulina z trwałości i przyczepności', `${q.id} trwałość`, w.trwalosc, q.wynik.trwalosc);
  const jakSwobodna = q.przesel < 3 ? 'dwaPrzesla' : q.klasa > 60 ? 'klasaPonad60' : null;
  if (q.element !== 'belka') porownaj('oś pręta w pożarze', q.id, (q.element === 'plyta' ? odlegloscOsiPlyty({ wymagana: q.klasa, jakSwobodna }) : odlegloscOsiSlupa({ b: q.bok, pretow: q.pretow, wymagana: q.klasa })) ?? 0, q.wynik.os ?? 0, 1);
}

function sprawdzWiersze(gdzie: string, { wiersze, razem }: TabelaObciazen): void {
  for (const w of wiersze) if (w.czynniki.length > 0) porownaj('działanie w wierszu', `${gdzie} ${w.nazwa}`, w.czynniki.reduce((s, c) => s * c.wartosc, 1), w.charakterystyczne);
  porownaj('działanie w wierszu', `${gdzie} razem`, wiersze.reduce((s, w) => s + w.gamma * w.charakterystyczne, 0), razem.obliczeniowe);
}

function sprawdzSume(co: Wielkosc, gdzie: string, t: TabelaObciazen | undefined, o: Suma): void {
  if (!t) return porownaj(co, `${gdzie}, brak tabeli`, NaN, 1);
  const skala = Math.max(1, Math.abs(o.stale) + o.zmienne);
  porownaj(co, `${gdzie} stałe`, t.razem.stale, o.stale, skala);
  porownaj(co, `${gdzie} zmienne`, t.razem.zmienne, o.zmienne, skala);
  porownaj(co, `${gdzie} (6.10a)`, t.kombinacje!['6.10a'], o['6.10a'], skala);
  porownaj(co, `${gdzie} (6.10b)`, t.kombinacje!['6.10b'], o['6.10b'], skala);
  porownaj(co, `${gdzie} obliczeniowe`, t.razem.obliczeniowe, Math.max(o['6.10a'], o['6.10b']), skala);
  sprawdzWiersze(gdzie, t);
}

for (const s of stropy) {
  for (const droga of ['reakcja', 'pasmo'] as const) {
    const t = teczka(s, droga);
    const sily = policzSily(t);
    const o = odniesienia[s.id]![droga];
    const gdzie = `${s.id} ${droga}`;
    const zebrane = (element: string, nr: number) => zbierzObciazenia(t, sily, element, nr)!.tabele;
    const calosc = (tabele: readonly TabelaObciazen[]) => tabele.find((q) => q.miejsce.rodzaj !== 'punkty');
    sprawdzSume('tabela płyty', gdzie, calosc(zebrane('plyta', 0)), o.plyta);
    o.zebra.forEach((q, nr) => sprawdzSume('tabela żebra', `${gdzie} żebro ${nr}`, calosc(zebrane('zebro', nr)), q));
    o.podciagi.forEach((p, nr) => {
      const tabele = zebrane('podciag', nr);
      sprawdzSume('ciężar podciągu w tabeli', `${gdzie} podciąg ${nr}`, calosc(tabele), p.wlasny);
      p.sily.forEach((q, i) => sprawdzSume('siły na podciąg w tabeli', `${gdzie} podciąg ${nr}, żebro ${i}`, tabele.find((w) => w.miejsce.rodzaj === 'punkty' && w.miejsce.x.includes(s.podciag.x_zeber[i]!)), q));
    });
    for (const [element, sumy] of [['slup', o.slupy], ['stopa', o.stopy]] as const) {
      sumy.forEach((q, nr) => {
        const tabela = calosc(zebrane(element, nr))!;
        const miejsce = `${gdzie} ${element} ${nr}`;
        sprawdzSume(element === 'slup' ? 'tabela słupa' : 'tabela stopy', miejsce, tabela, q);
        const { przekroje } = silySztuki(sily, element, nr)!;
        const { stale, zmienne } = skrajneStyku(przekroje!.dol[t.ustawienia.skladanie]);
        porownaj('suma tabeli z siłą na styku', `${miejsce} stałe`, tabela.razem.stale, stale);
        porownaj('suma tabeli z siłą na styku', `${miejsce} zmienne`, tabela.razem.zmienne, zmienne.reduce((a, z) => a + z.max, 0));
        const e = t.elementy.find((v) => v.id === element)!;
        if (e.rodzaj === 'slup') porownaj('obliczeniowa suma z siłą w słupie', miejsce, tabela.razem.obliczeniowe, zestawySil(przekroje!, t.ustawienia.skladanie, e.slup.parametry)[0]!.Ndol);
      });
    }
  }
}

let kod = 0;
console.log(`Tabele obciążeń ${stropy.length} stropów obiema drogami, ${otuliny.length} otulin i ${plastyczne.length} płyt po wyrównaniu\n`);
for (const [co, { ile, naj, gdzie }] of wpisy) {
  const zle = ile === 0 || naj > TOLERANCJE[co];
  if (zle) kod = 1;
  console.log(`${zle ? 'ŹLE ' : 'ok  '} ${co.padEnd(38)} ${String(ile).padStart(6)} porównań, największa odchyłka ${(naj * 100).toExponential(1)}%, tolerancja ${(TOLERANCJE[co] * 100).toExponential(1)}%${zle ? `\n       ${gdzie}` : ''}`);
}
process.exit(kod);
