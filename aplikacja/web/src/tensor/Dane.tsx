import { useId } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { Input } from '@base-ui/react/input';
import { Box, Grid3x3, Layers2, Scale, Sigma } from 'lucide-react';
import { odczytajWielomian, odksztalceniaZNaprezen, OSIE, skladowa, SKLADOWE, type Skladowa, type Tensor, type Wektor3 } from '@strzemie/silnik';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { W4 } from '../przemieszczenia/liczby.ts';
import { POLE, PoleLiczbowe, Segmenty } from '../ui/index.tsx';
import { materialTensora, naprezeniaZeStanu, razyKazda, ustawTensor, useTensor, type TrzyZapisy, type Wpisane } from './stan.ts';
import css from './tensor.module.css';

const DOLNE = ['₁', '₂', '₃'] as const;

const indeks = (s: Skladowa): string => `${DOLNE[Number(s[0]) - 1]}${DOLNE[Number(s[1]) - 1]}`;

const WPISANE: { wartosc: Wpisane; etykieta: string }[] = [
  { wartosc: 'naprezenia', etykieta: 'Naprężenia σ' },
  { wartosc: 'odksztalcenia', etykieta: 'Odkształcenia ε' },
];

function PoleMacierzy({ nazwa, wartosc, krok, onZmiana }: { nazwa: string; wartosc: number; krok: number; onZmiana: (v: number) => void }) {
  return (
    <NumberField.Root className={css.pole} value={wartosc} onValueChange={(v) => v !== null && onZmiana(v)} step={krok} smallStep={krok / 10} largeStep={krok * 10} locale="pl-PL" format={{ maximumFractionDigits: 3 }}>
      <NumberField.Group className={POLE.ramka}>
        <NumberField.Input className={POLE.wejscie} aria-label={nazwa} />
      </NumberField.Group>
    </NumberField.Root>
  );
}

export function MacierzDanych() {
  const s = useTensor();
  const wpisuje = s.wpisane === 'naprezenia';
  const t = wpisuje ? s.naprezeniaMPa : s.odksztalceniaPromile;
  const [litera, jednostka] = wpisuje ? ['σ', 'MPa'] : ['ε', '‰'];

  const zmien = (ktora: Skladowa, v: number) => {
    const nowy: Tensor = { ...t, [ktora]: v };
    ustawTensor(wpisuje ? { naprezeniaMPa: nowy } : { odksztalceniaPromile: nowy });
  };

  const przelacz = (wpisane: Wpisane) => {
    const naprezenia = naprezeniaZeStanu(s);

    ustawTensor(wpisane === 'naprezenia' ? { wpisane, naprezeniaMPa: zaokraglony(naprezenia, 2) } : { wpisane, odksztalceniaPromile: zaokraglony(razyKazda(odksztalceniaZNaprezen(naprezenia, materialTensora(s)), 1000), 3) });
  };

  return (
    <section className={css.macierz} aria-label="Tensor">
      <Segmenty nazwa="Co wpisuję" wartosc={s.wpisane} opcje={WPISANE} onZmiana={przelacz} />
      <div className={css.trzyNaTrzy}>
        {OSIE.flatMap((i) => OSIE.map((j) => {
          const ktora = skladowa(i, j);

          return <PoleMacierzy key={`${i}${j}`} nazwa={`${litera}${DOLNE[i]}${DOLNE[j]}, ${jednostka}`} wartosc={t[ktora]} krok={wpisuje ? 5 : 0.05} onZmiana={(v) => zmien(ktora, v)} />;
        }))}
      </div>
      <p>{jednostka}. Tensor jest symetryczny, więc {litera}₁₂ i {litera}₂₁ zmieniają się razem.</p>
    </section>
  );
}

const zaokraglony = (t: Tensor, miejsc: number): Tensor => {
  const z = (v: number) => Math.round(v * 10 ** miejsc) / 10 ** miejsc;

  return { 11: z(t['11']), 22: z(t['22']), 33: z(t['33']), 12: z(t['12']), 13: z(t['13']), 23: z(t['23']) };
};

function trzyLiczby(v: Wektor3, os: number, nowa: number): Wektor3 {
  return [os === 0 ? nowa : v[0], os === 1 ? nowa : v[1], os === 2 ? nowa : v[2]];
}

export function DaneNaprezenia() {
  const { EGPa, nu, granicaMPa, normalna, spojrzenie } = useTensor();

  return (
    <>
      <WierszDanych znak={Layers2} nazwa="Płaszczyzna" streszczenie={`n = [${normalna.map(W4).join('; ')}]`} otwarty={spojrzenie === 'plaszczyzna'} onZmiana={(tak) => ustawTensor({ spojrzenie: tak ? 'plaszczyzna' : 'kostka' })}>
        <div className={css.trzy}>{OSIE.map((os) => <PoleMacierzy key={os} nazwa={`n${DOLNE[os]}`} wartosc={normalna[os]} krok={0.1} onZmiana={(v) => ustawTensor({ normalna: trzyLiczby(normalna, os, v) })} />)}</div>
        <p>Długość wektora nie ma znaczenia, program sam go skraca do 1.</p>
      </WierszDanych>
      <WierszDanych znak={Scale} nazwa="Materiał" streszczenie={`E = ${W4(EGPa)} GPa, ν = ${W4(nu)}`}>
        <PoleLiczbowe etykieta="Moduł E" jednostka="GPa" wartosc={EGPa} krok={5} min={0.001} miejsca={3} onZmiana={(v) => ustawTensor({ EGPa: v })} />
        <PoleLiczbowe etykieta="Współczynnik ν" jednostka="" wartosc={nu} krok={0.01} min={0} max={0.49} miejsca={3} onZmiana={(v) => ustawTensor({ nu: v })} />
        <PoleLiczbowe etykieta="Wytrzymałość f" jednostka="MPa" wartosc={granicaMPa} krok={5} min={0.1} miejsca={1} onZmiana={(v) => ustawTensor({ granicaMPa: v })} />
      </WierszDanych>
    </>
  );
}

function PoleWzoru({ etykieta, zapis, onZmiana }: { etykieta: string; zapis: string; onZmiana: (zapis: string) => void }) {
  const wynik = odczytajWielomian(zapis);
  const idBledu = useId();

  return (
    <label className={css.wzor}>
      <span>{etykieta} =</span>
      <span className={POLE.ramka} data-blad={wynik.ok ? undefined : ''}>
        <Input className={POLE.wejscie} value={zapis} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={!wynik.ok || undefined} aria-describedby={wynik.ok ? undefined : idBledu} onValueChange={(v) => onZmiana(String(v))} />
      </span>
      {wynik.ok ? null : <small id={idBledu}>{wynik.powod}</small>}
    </label>
  );
}

const podmieniony = (z: TrzyZapisy, os: number, nowy: string): TrzyZapisy => [os === 0 ? nowy : z[0], os === 1 ? nowy : z[1], os === 2 ? nowy : z[2]];

export function DanePrzemieszczen() {
  const { przemieszczenia, punkt } = useTensor();

  return (
    <>
      <section className={css.macierz} aria-label="Pole przemieszczeń">
        {OSIE.map((os) => <PoleWzoru key={os} etykieta={`u${DOLNE[os]}`} zapis={przemieszczenia[os]} onZmiana={(z) => ustawTensor({ przemieszczenia: podmieniony(przemieszczenia, os, z) })} />)}
        <p>Pisz tak: 2x1^2 - 3x2 + x1x3.</p>
      </section>
      <WierszDanych znak={Box} nazwa="Punkt" streszczenie={`(${punkt.map(W4).join('; ')})`}>
        <div className={css.trzy}>{OSIE.map((os) => <PoleMacierzy key={os} nazwa={`x${DOLNE[os]}`} wartosc={punkt[os]} krok={1} onZmiana={(v) => ustawTensor({ punkt: trzyLiczby(punkt, os, v) })} />)}</div>
      </WierszDanych>
    </>
  );
}

export function DaneRownowagi() {
  const { poleNaprezen, silyObjetosciowe } = useTensor();

  return (
    <>
      <WierszDanych znak={Grid3x3} nazwa="Naprężenia" streszczenie="σᵢⱼ(x₁, x₂, x₃)" otwarty>
        {SKLADOWE.map((s) => <PoleWzoru key={s} etykieta={`σ${indeks(s)}`} zapis={poleNaprezen[s]} onZmiana={(z) => ustawTensor({ poleNaprezen: { ...poleNaprezen, [s]: z } })} />)}
      </WierszDanych>
      <WierszDanych znak={Sigma} nazwa="Siły objętościowe" streszczenie={silyObjetosciowe.join('; ')} otwarty>
        {OSIE.map((os) => <PoleWzoru key={os} etykieta={`G${DOLNE[os]}`} zapis={silyObjetosciowe[os]} onZmiana={(z) => ustawTensor({ silyObjetosciowe: podmieniony(silyObjetosciowe, os, z) })} />)}
      </WierszDanych>
    </>
  );
}
