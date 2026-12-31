/** Przemieszczenie punktu z równania pracy wirtualnej, w kolejności z zajęć: siła 1, dwa wykresy, iloczyn, pozostałe przyczyny, tabela. */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { GitBranch } from 'lucide-react';
import { bezResztek, skalaRuchu, type Policzony } from '@strzemie/uklady';
import {
  liniaUgiecia, NAZWA_PRZYCZYNY, odPrzyczyn, przemieszczenie, przygotujPrzemieszczenie, rodzajKierunku, ruchPunktu, stanJednostkowy, stronaKierunku, stronyPrzegubu, symbole, tex4, texNazwy, ukladyPodstawowe, WZAJEMNY, wykresPrzyczyny, wzorLinii,
  type Kierunek, type Praca, type Przyczyna, type Punkt, type ZadaniePrzemieszczenia,
} from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Ostrzezenia } from '../powloka/Ostrzezenia.tsx';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { krokPracy } from './KrokPracy.tsx';
import { krokRedukcyjny } from './KrokRedukcyjny.tsx';
import { wKolorze } from './kolory-stanow.ts';
import { jednostkaRuchu, literaTex, nazwaKierunku, ruch, W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import type { Podstawa } from './obliczenia.ts';
import { glownyIloczyn, maPozostale, pozostaleIloczyny, PozostaleSkladniki, sumaTex } from './Skladniki.tsx';
import { ReakcjeStanow, type StanDoReakcji } from './Reakcje.tsx';
import { pretNaEkranie, type Rzut } from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { Wypadkowa } from './Wypadkowa.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function KrokiPunktu({ podstawa, wynik, punkt, kierunek }: { podstawa: Podstawa; wynik: Policzony; punkt: Punkt; kierunek: Kierunek }) {
  const { uklad, przyczyny, EI, litery, kratownica } = podstawa;
  const { redukcja, ciecia, oznaczenia } = usePrzemieszczenia(useShallow((s) => ({ redukcja: s.redukcja, ciecia: s.ciecia, oznaczenia: s.oznaczenia })));
  const n = wynik.wyznaczalnosc.stopien;
  const zdjete = useMemo(() => (redukcja && n > 0 ? ukladyPodstawowe(wynik, 1)[0] ?? [] : []), [redukcja, n, wynik]);
  const zadanie = useMemo(() => przygotujPrzemieszczenie(uklad, punkt, zdjete), [uklad, punkt, zdjete]);
  const policzone = useMemo(() => (zadanie.ok ? {
    praca: przemieszczenie(zadanie, przyczyny, kierunek, ciecia), rzeczywisty: odPrzyczyn(zadanie.wynik, przyczyny), jednostkowy: stanJednostkowy(zadanie, kierunek),
  } : null), [zadanie, przyczyny, kierunek, ciecia]);
  if (!zadanie.ok || !policzone) return <Ostrzezenia z={[zadanie]} />;
  const { praca, rzeczywisty, jednostkowy } = policzone;
  const nazwaPunktu = 'wezel' in punkt ? punkt.wezel : kratownica ? punkt.pret : zadanie.wezel;
  const co = `${literaTex(kierunek)}_{${texNazwy(nazwaPunktu)}}`;
  const M = kratownica ? 'N' : 'M';
  const samaPrzyczyna = przyczyny.length === 1 ? wymagane(przyczyny[0], 'przyczyna') : null;
  const nazwaM = n > 0 ? `${M}^{(n)}` : samaPrzyczyna ? wykresPrzyczyny(oznaczenia, M, samaPrzyczyna) : M;
  const nazwaJ = `\\bar{${M}}${n > 0 ? (redukcja ? '^{(0)}' : '^{(n)}') : ''}`;
  const zginanie = glownyIloczyn(praca)?.suma ?? 0;
  // Jeden wzór na całą belkę ma sens tylko przy samych siłach i stałym EI.
  const linia = kierunek !== 'poziomo' && przyczyny.every((p) => p === 'sily') ? liniaUgiecia(rzeczywisty) : null;
  const [obrot, strona] = [rodzajKierunku(kierunek) === 'obrot', stronaKierunku(kierunek)];
  const jednostkowa = kierunek === WZAJEMNY ? 'Para momentów 1 w przegubie' : strona ? `Moment 1 przy przegubie, na pręcie ${strona}` : `${obrot ? 'Moment 1' : 'Siła 1'} w punkcie, ${nazwaKierunku(kierunek)}`;

  const odSily1: StanDoReakcji = { klucz: 'jeden', nazwa: wKolorze(nazwaJ, kratownica ? undefined : '1'), slownie: 'Reakcje od siły 1', rachunek: jednostkowy, odJedynki: true };
  const odObciazenia: StanDoReakcji = { klucz: 'obciazenie', nazwa: wKolorze(nazwaM, kratownica ? undefined : 'P'), slownie: 'Reakcje od obciążenia', rachunek: rzeczywisty, odJedynki: false };
  const stanyReakcji = n > 0 ? [odSily1] : [odSily1, odObciazenia];

  const kroki: KrokMetody[] = [
    {
      id: 'jednostkowy', tytul: kratownica && 'pret' in punkt ? 'Para sił 1/l na końcach pręta' : jednostkowa, wynik: undefined,
      tresc: (
        <>
          <Wzor tex={wzorPracy(praca, { M, nazwaM, nazwaJ, co, litery, ogrzanie: symbole(oznaczenia).ogrzanie.tex })} />
          {n > 0 ? (
            <Przyciski><Przycisk znak={GitBranch} aria-pressed={redukcja} onClick={() => ustaw({ redukcja: !redukcja, ciecia: [] })}>Twierdzenie redukcyjne</Przycisk></Przyciski>
          ) : null}
          {redukcja ? <Ostrzezenia z={[zadanie]} /> : null}
          <ReakcjeStanow stany={stanyReakcji} />
          {n > 0 ? <p>{redukcja ? 'Siła 1 stoi na układzie podstawowym, więc jej wykres jest prosty do narysowania. Przemieszczenie wychodzi to samo.' : 'Siła 1 stoi na tym samym układzie, więc jej wykres trzeba by najpierw policzyć metodą sił.'}</p> : null}
        </>
      ),
    },
    ...(zdjete.length > 0 && samaPrzyczyna === 'sily' ? krokRedukcyjny({ podstawa, naPodstawowym: zadanie, zdjete, kierunek, co }) : []),
    {
      id: 'mnozenie', tytul: 'Mnożenie wykresów', wynik: praca.mnozenia.length > 0 ? `\\frac{${tex4(zginanie * EI)}}{${litery}}` : '0',
      pytanie: praca.mnozenia.length > 0 ? { co: `${co} \\cdot ${litery}`, wartosc: zginanie * EI, jednostka: '' } : undefined,
      tresc: (
        <Mnozenie
          rzeczywisty={rzeczywisty} jednostkowy={jednostkowy} praca={praca} EI={EI} litery={litery} nazwy={{ rzeczywisty: nazwaM, jednostkowy: nazwaJ, wynik: co }} stany={kratownica ? undefined : { rzeczywisty: 'P', jednostkowy: '1' }}
          jednostki={kratownica ? { rzeczywisty: 'kN', jednostkowy: '–' } : { rzeczywisty: 'kNm', jednostkowy: obrot ? '–' : 'm' }}
          naJednostkowym={(rzut) => <SilaJeden zadanie={zadanie} kierunek={kierunek} rzut={rzut} />} podzial={{ ciecia, onZmiana: (c) => ustaw({ ciecia: c }) }}
        />
      ),
    },
    ...(maPozostale(praca) ? [{
      id: 'pozostale', tytul: nazwaPozostalych(praca), wynik: tex4(1000 * (praca.razem - zginanie)) + `\\;\\text{${jednostkaRuchu(kierunek)}}`,
      pytanie: { co: 'suma', wartosc: 1000 * (praca.razem - zginanie), jednostka: jednostkaRuchu(kierunek) }, tresc: <PozostaleSkladniki praca={praca} uklad={zadanie.uklad} EI={EI} litery={litery} jednostka={jednostkaRuchu(kierunek)} />,
    }] : []),
    ...(linia ? [{
      id: 'linia', tytul: 'Linia ugięcia całej belki', wynik: undefined,
      tresc: (
        <>
          <Wzor tex={`M(x) = ${wzorLinii(linia, 0)}`} />
          <Wzor tex={`${litery}\\,\\varphi(x) = C - \\int M\\,dx = ${wzorLinii(linia, 1)}`} />
          <Wzor tex={`${litery}\\,v(x) = D + C\\,x - \\iint M\\,dx\\,dx = ${wzorLinii(linia, 2)}`} />
          <Wzor tex={`${linia.warunki.slice(0, 2).map((w) => `${w.co === 'obrot' ? '\\varphi' : 'v'}(${tex4(w.x)}) = 0`).join(',\\; ')} \\;\\Rightarrow\\; C = ${tex4(linia.C)},\\; D = ${tex4(bezResztek(linia.D, Math.abs(linia.C)))}`} />
          <p>Wyraz w nawiasie ⟨ ⟩ działa dopiero od swojego miejsca. Przed nim jest zerem.</p>
        </>
      ),
    }] : []),
    {
      id: 'wynik', tytul: 'Przemieszczenie', wynik: `${co} = ${tex4(1000 * praca.razem)}\\;\\text{${jednostkaRuchu(kierunek)}}`, pytanie: { co, wartosc: 1000 * praca.razem, jednostka: jednostkaRuchu(kierunek) },
      tresc: (
        <>
          <Wzor tex={sumaTex(co, praca, EI, litery, jednostkaRuchu(kierunek))} />
          <Tabela zadanie={zadanie} podstawa={podstawa} kierunek={kierunek} />
          {zadanie.kierunki.includes('pionowo') ? <Wypadkowa u={ruchPunktu(zadanie, przyczyny, 'poziomo')} v={ruchPunktu(zadanie, przyczyny, 'pionowo')} wezel={nazwaPunktu} /> : null}
        </>
      ),
    },
    ...(samaPrzyczyna === 'sily' ? krokPracy(zadanie.wynik, kratownica, litery) : []),
  ];
  return <Kroki kroki={kroki} />;
}

function nazwaPozostalych(p: Praca): string {
  const co = [...(pozostaleIloczyny(p).length > 0 ? ['siły podłużne'] : []), ...(p.sprezyny.length > 0 ? ['sprężyny'] : []), ...(p.ogrzania.length > 0 ? ['temperatura'] : []), ...(p.osiadania.length > 0 ? ['osiadania'] : [])];
  const zdanie = co.length > 1 ? `${co.slice(0, -1).join(', ')} i ${co.at(-1)}` : wymagane(co[0], 'nazwa');
  return wymagane(zdanie[0], 'zdanie').toUpperCase() + zdanie.slice(1);
}

/** Równanie pracy z tymi składnikami, które w zadaniu naprawdę są. */
interface NazwyWePracy {
  readonly M: string;
  readonly nazwaM: string;
  readonly nazwaJ: string;
  readonly co: string;
  readonly litery: string;
  readonly ogrzanie: string;
}

export function wzorPracy(p: Praca, { M, nazwaM, nazwaJ, co, litery, ogrzanie }: NazwyWePracy): string {
  const N = nazwaJ.replace('{M}', '{N}');
  const skladniki = [
    ...(M === 'N' ? [String.raw`\sum \frac{${nazwaJ}\,${nazwaM}\,l}{EA}`] : p.mnozenia.some((m) => m.wielkosc === 'M') || p.ogrzania.length + p.osiadania.length === 0 ? [String.raw`\sum\!\int \frac{${nazwaJ}\,${nazwaM}}{${litery}}\,dx`] : []),
    ...(M !== 'N' && p.mnozenia.some((m) => m.wielkosc === 'N') ? [String.raw`\sum\!\int \frac{${N}\,${nazwaM.replace('M', 'N')}}{EA}\,dx`] : []),
    ...(p.sprezyny.length > 0 ? [String.raw`\sum \frac{\bar{R}\,R}{k}`] : []),
    ...(p.ogrzania.some((o) => o.wielkosc === 'M') ? [String.raw`\sum\!\int \bar{M}\,\frac{\alpha_t\,\Delta t}{h}\,dx`] : []),
    ...(p.ogrzania.some((o) => o.wielkosc === 'N') ? [String.raw`\sum\!\int \bar{N}\,\alpha_t\,${ogrzanie}\,dx`] : []),
  ];
  return String.raw`\bar{1}\cdot ${co} = ${skladniki.join(' + ') || (p.osiadania.length > 0 ? '' : '0')}${p.osiadania.length > 0 ? String.raw` - \sum \bar{R}\,\Delta` : ''}`;
}

/** Różowe byłoby do chwycenia, a ta siła stoi tam, gdzie punkt na głównym rysunku. */
function SilaJeden({ zadanie, kierunek, rzut }: { zadanie: ZadaniePrzemieszczenia; kierunek: Kierunek; rzut: Rzut }) {
  if (zadanie.uklad.prety.every((p) => p.praca === 'osiowa') && 'pret' in zadanie.punkt) return null;
  const w = wymagane(zadanie.uklad.wezly.find((q) => q.id === zadanie.wezel), 'węzeł');
  const [x, y] = rzut.px(w.x, w.y);
  if (rodzajKierunku(kierunek) === 'obrot') {
    const strona = stronaKierunku(kierunek);
    const strony = strona === null ? [] : stronyPrzegubu(zadanie.uklad, zadanie.wezel);
    // Przy przegubie moment stoi na swoim pręcie, a nie w węźle.
    const momenty = strona === null ? [{ x, y, M: 1 }] : strony.flatMap((q, i) => {
      if (strona !== '' && q.pret !== strona) return [];
      const p = pretNaEkranie(zadanie.uklad, zadanie.uklad.prety.findIndex((r) => r.id === q.pret), rzut);
      const s = q.koniec === 'od' ? 22 : -22;
      return [{ x: x + s * p.wzdluz[0], y: y + s * p.wzdluz[1], M: strona === '' && i === 0 ? -1 : 1 }];
    });
    return (
      <g pointerEvents="none" className={css.jedynka}>
        {momenty.map((m) => {
          const l = m.M > 0 ? luk(m.x, m.y, 15, 15, 150, 390, 9) : luk(m.x, m.y, 15, 15, 30, -210, 9);
          return <g key={`${m.x} ${m.y}`}><path className={css.trzonJedynki} d={l.linia} /><path d={l.grot} /><text x={m.x + 18} y={m.y - 14}>1</text></g>;
        })}
      </g>
    );
  }
  const [dx, dy] = kierunek === 'poziomo' ? [1, 0] : [0, 1];
  return (
    <g pointerEvents="none" className={css.jedynka}>
      <path className={css.trzonJedynki} d={`M${x - dx * 40} ${y - dy * 40}L${x - dx * 12} ${y - dy * 12}`} />
      <path d={grot(x - dx * 4, y - dy * 4, dx, dy, 10)} />
      <text x={x - dx * 40 + (dy ? 6 : 0)} y={y - dy * 40 + (dy ? 8 : -6)}>1</text>
    </g>
  );
}

/** Tabela z formularza: przyczyna razy składowa. Klik w liczbę rozpisuje właśnie ją. */
function Tabela({ zadanie, podstawa: { dostepne, wybrana }, kierunek }: { zadanie: ZadaniePrzemieszczenia; podstawa: Podstawa; kierunek: Kierunek }) {
  const mozliwe = zadanie.kierunki;
  const przyczyny: { id: Przyczyna | 'razem'; nazwa: string; z: Przyczyna[] }[] = dostepne.map((p) => ({ id: p, nazwa: NAZWA_PRZYCZYNY[p], z: [p] }));

  if (dostepne.length > 1) przyczyny.push({ id: 'razem', nazwa: 'Razem', z: dostepne });

  const wiersze = przyczyny.map((w) => ({ ...w, skala: skalaRuchu(zadanie.wynik, odPrzyczyn(zadanie.wynik, w.z).stan) }));
  const maWypadkowa = mozliwe.includes('poziomo') && mozliwe.includes('pionowo');
  return (
    <table className={css.tabela}>
      <thead><tr><th scope="col">Przyczyna</th>{mozliwe.map((k) => <th key={k} scope="col">{nazwaKierunku(k)}</th>)}{maWypadkowa ? <th scope="col">wypadkowa</th> : null}</tr></thead>
      <tbody>
        {wiersze.map(({ id, nazwa, z, skala }) => (
          <tr key={id}>
            <th scope="row">{nazwa}</th>
            {mozliwe.map((k) => {
              const v = ruchPunktu(zadanie, z, k);
              const ta = k === kierunek && (id === wybrana || (dostepne.length === 1 && wybrana === 'razem'));
              return <td key={k}><button type="button" aria-pressed={ta} onClick={() => ustaw({ kierunek: k, przyczyny: id, ciecia: [] })}>{ruch(v, k, skala)}</button></td>;
            })}
            {maWypadkowa ? <td>{W4(1000 * Math.hypot(ruchPunktu(zadanie, z, 'poziomo'), ruchPunktu(zadanie, z, 'pionowo')))}{'\u202f'}mm</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
