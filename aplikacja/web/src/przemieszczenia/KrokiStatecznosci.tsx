import { memo } from 'react';
import {
  FUNKCJE_TEX,
  funkcjePreta,
  macierzStatecznosci,
  wyznacznikWzgledny,
  momentyStanu,
  symbolStopnia,
  tex4,
  texNazwy,
  wartoscWspolczynnika,
  type FunkcjaPreta,
  type MomentStanu,
  type PretStatecznosci,
  type Statecznosc,
  type Symbole,
  type WspolczynnikStatecznosci,
  type WyrazStatecznosci,
} from '@strzemie/metody';
import { doCyfr } from '@strzemie/silnik/zapis';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { symbolNiewiadomej } from './KrokiBlokad.tsx';
import { macierzTex, Szeroki, wektorTex } from './KrokiMacierzy.tsx';
import { W4 } from './liczby.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { BlokadyNaRysunku } from './RysunekBlokad.tsx';
import { Nazwy, Podpory, Schemat } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import { useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Sztywnosc = Symbole['sztywnosc'];

const NAJWIECEJ_LITERAMI = 3;

const PROBY_WYZNACZNIKA = [0, 0.5, 0.9, 1, 1.05];

const razy = (k: number, litera: string): string => (Math.abs(k - 1) < 1e-9 ? litera : `${W4(k)} ${litera}`);

const nu = (p: Pick<PretStatecznosci, 'id'>): string => `\\nu_{${texNazwy(p.id)}}`;

function wyrazTex({ prety }: Statecznosc, { razyEI, funkcja, pret }: WyrazStatecznosci, sztywnosc: Sztywnosc): string {
  const liczba = Math.abs(Math.abs(razyEI) - 1) < 1e-9 ? (razyEI < 0 ? '-' : '') : `${tex4(razyEI)}\\,`;

  return `${liczba}${sztywnosc}${funkcja && pret !== null ? `\\,${FUNKCJE_TEX[funkcja].symbol}(${nu(wymagane(prety[pret], 'pręt'))})` : ''}`;
}

const suma = (skladniki: readonly string[]): string => skladniki.join(' + ').replaceAll('+ -', '- ');

function wspolczynnikTex(s: Statecznosc, r: WspolczynnikStatecznosci, sztywnosc: Sztywnosc): string {
  const skladniki = [...r.wyrazy.map((w) => wyrazTex(s, w, sztywnosc)), ...(r.razyLambda2EI === 0 ? [] : [`${tex4(r.razyLambda2EI)}\\,\\lambda^2\\,${sztywnosc}`])];

  return skladniki.length > 0 ? suma(skladniki) : '0';
}

function momentTex(s: Statecznosc, { pret, koniec, wyrazy }: MomentStanu, sztywnosc: Sztywnosc): string {
  const [od, dokad] = wymagane(s.prety[pret], 'pręt').konce;
  const [tu, tam] = koniec === 'od' ? [od, dokad] : [dokad, od];

  return `M_{\\text{${tu}${tam}}} = ${suma(wyrazy.map((w) => wyrazTex(s, w, sztywnosc)))}`;
}

function krokSil(s: Statecznosc, sztywnosc: Sztywnosc): KrokMetody {
  const sciskane = s.prety.filter((p) => p.krotnoscP > 0);
  const rozciagane = s.prety.some((p) => p.krotnoscP < 0);

  return {
    id: 'normalne',
    tytul: 'Siły podłużne',
    wynik: sciskane.slice(0, 3).map((p) => `${nu(p)}^2 = ${tex4(p.nu2PrzezLambda2)}\\,\\lambda^2`).join(',\\; '),
    tresc: (
      <>
        <Wzor tex={`\\nu^2 = \\frac{N\\,l^2}{${sztywnosc}_{pr}}, \\qquad \\lambda^2 = \\frac{P}{${sztywnosc}}`} />
        <Tabela nazwa="Siły podłużne">
          <thead><tr><th scope="col">Pręt</th><th scope="col">N</th><th scope="col">l, m</th><th scope="col">{sztywnosc}</th><th scope="col">ν²</th></tr></thead>
          <tbody>
            {s.prety.map((p) => (
              <tr key={p.id}>
                <th scope="row">{p.id}</th>
                <td>{p.krotnoscP === 0 ? '0' : `${razy(Math.abs(p.krotnoscP), 'P')}, ${p.krotnoscP > 0 ? 'ściskanie' : 'rozciąganie'}`}</td>
                <td>{W4(p.L)}</td>
                <td>{razy(p.EI / s.EI, sztywnosc)}</td>
                <td><b>{p.krotnoscP === 0 ? '0' : `${W4(p.nu2PrzezLambda2)} λ²`}</b></td>
              </tr>
            ))}
          </tbody>
        </Tabela>
        <p>Siły bierze się z ramy, która się jeszcze nie wygięła. Pręt bez siły podłużnej ma zwykłe wzory.</p>
        {rozciagane ? <p>Rozciągany pręt ma ν² ujemne. W jego funkcjach sinus i cosinus zamieniają się na hiperboliczne.</p> : null}
      </>
    ),
  };
}

function krokNiewiadomych({ metoda }: Statecznosc, stopien: string): KrokMetody {
  const { uklad, niewiadome } = metoda;
  const belka = jestBelka(uklad);

  return {
    id: 'niewiadome',
    tytul: 'Niewiadome',
    wynik: `${stopien} = ${niewiadome.length}`,
    pytanie: { co: stopien, wartosc: niewiadome.length, jednostka: '' },
    tresc: (
      <>
        <Wzor tex={niewiadome.map((z, i) => `z_{${i + 1}} = ${symbolNiewiadomej(z)}`).join(',\\quad ')} />
        <div className={css.maleNiewiadome}>
          <Plotno uklad={uklad} margines={belka ? { gora: 44, prawo: 60, dol: 62, lewo: 60 } : { gora: 54, prawo: 80, dol: 56, lewo: 80 }} najwyzej={belka ? 120 : 220} opis="Blokady w węzłach" poczatkowa={320}>
            {(rzut) => (
              <>
                <Schemat uklad={uklad} rzut={rzut} />
                <Podpory uklad={uklad} rzut={rzut} />
                <Nazwy uklad={uklad} rzut={rzut} />
                <BlokadyNaRysunku m={metoda} rzut={rzut} />
              </>
            )}
          </Plotno>
        </div>
        <p>Blokady są te same co w metodzie przemieszczeń.</p>
      </>
    ),
  };
}

function krokStanow(s: Statecznosc, sztywnosc: Sztywnosc): KrokMetody {
  return {
    id: 'stanyStatecznosci',
    tytul: 'Momenty w stanach z = 1',
    tresc: (
      <>
        <Wzor tex={`M_{ik} = \\frac{${sztywnosc}}{l}\\,\\bigl[\\alpha'(\\nu)\\,\\varphi_i + \\beta'(\\nu)\\,\\varphi_k - \\gamma'(\\nu)\\,\\psi\\bigr], \\qquad M_{ik} = \\frac{${sztywnosc}}{l}\\,\\alpha''(\\nu)\\,(\\varphi_i - \\psi)`} />
        <p>Drugi wzór jest dla pręta z przegubem na końcu k. Bez siły podłużnej α′ = 4, β′ = 2, γ′ = 6, α″ = 3.</p>
        {s.metoda.niewiadome.map((z, k) => (
          <div key={k} className={css.naprezenieGrupy}>
            <h4><Wzor tex={`${symbolNiewiadomej(z)} = 1`} /></h4>
            {momentyStanu(s, k).map((m) => <Wzor key={`${m.pret}-${m.koniec}`} tex={momentTex(s, m, sztywnosc)} />)}
          </div>
        ))}
      </>
    ),
  };
}

function krokWspolczynnikow(s: Statecznosc, sztywnosc: Sztywnosc): KrokMetody {
  const pary = s.wspolczynniki.flatMap((wiersz, i) => wiersz.slice(i).map((r, dalej) => ({ i, k: i + dalej, r })));

  return {
    id: 'wspolczynnikiStatecznosci',
    tytul: 'Współczynniki równań',
    pytanie: s.wspolczynniki.length > 0 ? { co: `r_{11}(\\lambda = 0) : ${sztywnosc}`, wartosc: wartoscWspolczynnika(s, wymagane(s.wspolczynniki[0]?.[0], 'współczynnik'), 0), jednostka: '' } : undefined,
    tresc: (
      <>
        {pary.map(({ i, k, r }) => <Szeroki key={`${i}${k}`} opis={`Współczynnik r${i + 1}${k + 1}`} tex={`r_{${i + 1}${k + 1}} = ${wspolczynnikTex(s, r, sztywnosc)}`} />)}
        <p>Przy obrocie sumuje się momenty w węźle, a przy przesuwie liczy pracę na obrotach prętów ψ.</p>
        <Wzor tex="\Delta r_{ik} = -\sum N\,l\,\psi_i\,\psi_k" />
        <p>Ten wyraz to praca siły podłużnej, która po przesunięciu węzła stoi już obok osi pręta. Dlatego ściskanie zmiękcza ramę.</p>
      </>
    ),
  };
}

function rownanieTex({ wspolczynniki }: Statecznosc): string {
  const n = wspolczynniki.length;

  if (n === 1) return 'r_{11} = 0';

  return n === 2 ? '\\begin{vmatrix} r_{11} & r_{12} \\\\ r_{12} & r_{22} \\end{vmatrix} = r_{11}\\,r_{22} - r_{12}^2 = 0' : '\\det\\,[r] = 0';
}

function krokWyznacznika(s: Statecznosc, sztywnosc: Sztywnosc): KrokMetody {
  const przesuwaja = s.wybaczaSie === 'węzły się przesuwają albo obracają';
  const rozpisane = s.wspolczynniki.length === 2 ? `\\left(${wspolczynnikTex(s, wymagane(s.wspolczynniki[0]?.[0], 'współczynnik'), sztywnosc)}\\right)\\left(${wspolczynnikTex(s, wymagane(s.wspolczynniki[1]?.[1], 'współczynnik'), sztywnosc)}\\right) - \\left(${wspolczynnikTex(s, wymagane(s.wspolczynniki[0]?.[1], 'współczynnik'), sztywnosc)}\\right)^2 = 0` : null;

  return {
    id: 'wyznacznik',
    tytul: 'Równanie stateczności',
    wynik: `P_{kr} = ${tex4(s.lambda2Krytyczne)}\\,${sztywnosc}`,
    pytanie: { co: `P_{kr} : ${sztywnosc}`, wartosc: s.lambda2Krytyczne, jednostka: '' },
    tresc: przesuwaja ? (
      <>
        <p>Rama może się wygiąć bez żadnej dodatkowej siły, gdy równania mają rozwiązanie różne od zera.</p>
        <Wzor tex={rownanieTex(s)} />
        {rozpisane ? <Szeroki opis="Równanie rozpisane" tex={rozpisane} /> : null}
        <Tabela nazwa="Szukanie pierwiastka">
          <thead><tr><th scope="col">λ²</th><th scope="col">Wyznacznik wobec tego bez sił</th></tr></thead>
          <tbody>
            {PROBY_WYZNACZNIKA.map((u) => <tr key={u}><th scope="row">{W4(u * s.lambda2Krytyczne)}</th><td>{u === 1 ? <b>0</b> : W4(doCyfr(wyznacznikWzgledny(s, u * s.lambda2Krytyczne), 3))}</td></tr>)}
          </tbody>
        </Tabela>
        <Wzor tex={`\\lambda^2_{kr} = ${tex4(s.lambda2Krytyczne)} \\;\\Rightarrow\\; P_{kr} = \\lambda^2_{kr}\\,${sztywnosc} = ${tex4(s.lambda2Krytyczne)}\\,${sztywnosc}`} />
        {s.wspolczynniki.length > NAJWIECEJ_LITERAMI ? <Szeroki opis="Macierz przy sile krytycznej" tex={`[r(\\lambda_{kr})] = ${sztywnosc}\\,${macierzTex(macierzStatecznosci(s, s.lambda2Krytyczne), 1)}`} /> : null}
      </>
    ) : (
      <>
        <p>Węzły stoją w miejscu, a pręt wybacza się między nimi. Wtedy decyduje sam pręt, a nie wyznacznik.</p>
        <Wzor tex={najsmuklejszy(s, sztywnosc)} />
      </>
    ),
  };
}

function najsmuklejszy(s: Statecznosc, sztywnosc: Sztywnosc): string {
  const p = s.prety.reduce((a, b) => (b.nu2Krytyczne > a.nu2Krytyczne ? b : a));

  return `${nu(p)} = ${tex4(Math.sqrt(p.nu2Krytyczne))} \\;\\Rightarrow\\; P_{kr} = \\frac{${tex4(p.nu2Krytyczne)}}{${tex4(p.nu2PrzezLambda2)}}\\,${sztywnosc} = ${tex4(s.lambda2Krytyczne)}\\,${sztywnosc}`;
}

function krokPostaciWyboczenia({ z, metoda }: Statecznosc): KrokMetody[] {
  if (z.length === 0) return [];

  return [{
    id: 'postacWyboczenia',
    tytul: 'Postać wyboczenia',
    wynik: z.slice(0, 3).map((v, i) => `z_{${i + 1}} = ${tex4(v)}`).join(',\\; '),
    tresc: (
      <>
        <Wzor tex={`${wektorTex(metoda.niewiadome.map(symbolNiewiadomej))} = ${wektorTex(z)}`} />
        <p>Jedną niewiadomą przyjmuje się równą 1, a pozostałe wychodzą z równań. Kształt pokazuje rysunek na górze, a jego wielkość jest dowolna.</p>
      </>
    ),
  }];
}

function krokDlugosci(s: Statecznosc): KrokMetody {
  const sciskane = s.prety.filter((p) => p.dlugoscWyboczeniowa !== null);

  return {
    id: 'dlugosci',
    tytul: 'Długości wyboczeniowe',
    tresc: (
      <>
        <Wzor tex="l_w = \mu\,l, \qquad \mu = \frac{\pi}{\nu_{kr}}" />
        <Tabela nazwa="Długości wyboczeniowe">
          <thead><tr><th scope="col">Pręt</th><th scope="col">ν przy P kr</th><th scope="col">μ</th><th scope="col">l w, m</th></tr></thead>
          <tbody>
            {sciskane.map((p) => (
              <tr key={p.id}><th scope="row">{p.id}</th><td>{W4(Math.sqrt(p.nu2Krytyczne))}</td><td>{W4(wymagane(p.dlugoscWyboczeniowa, 'długość wyboczeniowa') / p.L)}</td><td><b>{W4(wymagane(p.dlugoscWyboczeniowa, 'długość wyboczeniowa'))}</b></td></tr>
            ))}
          </tbody>
        </Tabela>
        {sciskane.length > 1 ? <p>Pręt ściskany słabo ma tu dużą długość, bo rama wybacza się przez inny pręt.</p> : null}
      </>
    ),
  };
}

const KOLEJNOSC: FunkcjaPreta[] = ['α′', 'β′', 'γ′', 'α″', 'κ'];

function krokFunkcji(s: Statecznosc): KrokMetody[] {
  const uzyte = new Map<string, { funkcja: FunkcjaPreta; pret: number }>();

  for (const { wyrazy } of [...s.wspolczynniki.flat(), ...s.metoda.niewiadome.flatMap((_, k) => momentyStanu(s, k))]) {
    for (const { funkcja, pret } of wyrazy) if (funkcja && pret !== null) uzyte.set(`${funkcja} ${pret}`, { funkcja, pret });
  }

  if (uzyte.size === 0) return [];

  const kolejne = [...uzyte.values()].toSorted((a, b) => KOLEJNOSC.indexOf(a.funkcja) - KOLEJNOSC.indexOf(b.funkcja) || a.pret - b.pret);
  const rodzaje = [...new Set(kolejne.map((q) => q.funkcja))];

  return [{
    id: 'funkcje',
    tytul: 'Funkcje pręta ściskanego',
    tresc: (
      <>
        {rodzaje.map((f) => <Wzor key={f} tex={`${FUNKCJE_TEX[f].symbol}(\\nu) = ${FUNKCJE_TEX[f].sciskany}`} />)}
        <Tabela nazwa="Wartości funkcji">
          <thead><tr><th scope="col">Funkcja</th><th scope="col">Pręt</th><th scope="col">Bez siły</th><th scope="col">Przy P kr</th></tr></thead>
          <tbody>
            {kolejne.map(({ funkcja, pret }) => (
              <tr key={`${funkcja}${pret}`}><th scope="row">{funkcja}</th><td>{wymagane(s.prety[pret], 'pręt').id}</td><td>{FUNKCJE_TEX[funkcja].bezSily}</td><td><b>{W4(funkcjePreta(wymagane(s.prety[pret], 'pręt').nu2Krytyczne)[funkcja])}</b></td></tr>
            ))}
          </tbody>
        </Tabela>
      </>
    ),
  }];
}

export const KrokiStatecznosci = memo(function KrokiStatecznosci({ s }: { s: Statecznosc }) {
  const { sztywnosc, stopienKinematyczny } = useSymbole();
  const zNiewiadomymi = s.wspolczynniki.length > 0 ? [krokStanow(s, sztywnosc), krokWspolczynnikow(s, sztywnosc)] : [];

  return <Kroki kroki={[krokSil(s, sztywnosc), krokNiewiadomych(s, symbolStopnia(stopienKinematyczny)), ...zNiewiadomymi, krokWyznacznika(s, sztywnosc), ...krokPostaciWyboczenia(s), krokDlugosci(s), ...krokFunkcji(s)]} />;
});
