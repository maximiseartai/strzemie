import { useMemo } from 'react';
import { Spline } from 'lucide-react';
import {
  liniaWplywuUkladu,
  odPrzyczyn,
  reakcjePodpor,
  torPoWierzchu,
  wartoscLinii,
  type LiniaUkladu,
  type RuchReakcji,
  type SilaPreta,
  type WielkoscLinii,
} from '@strzemie/metody';
import { Wybor } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { KrokiLinii } from './KrokiLinii.tsx';
import { dana, W4 } from './liczby.ts';
import type { MiejsceNaPrecie } from './Przesuwka.tsx';
import { RysunekLinii } from './RysunekLinii.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAZWY_REAKCJI: Record<RuchReakcji, string> = { x: 'Reakcja pozioma w', y: 'Reakcja pionowa w', wokolZ: 'Moment utwierdzenia w' };

const SILY: { sila: SilaPreta; nazwa: string }[] = [
  { sila: 'M', nazwa: 'Moment w przekroju α' },
  { sila: 'T', nazwa: 'Siła poprzeczna w przekroju α' },
  { sila: 'N', nazwa: 'Siła podłużna w przekroju α' },
];

interface Szukana {
  klucz: string;
  etykieta: string;
  wielkosc: (przekroj: MiejsceNaPrecie) => WielkoscLinii;
}

function mozliweWielkosci(wynik: Policzona, kratownica: boolean): Szukana[] {
  const reakcje = reakcjePodpor(odPrzyczyn(wynik, ['sily'])).map(({ wezel, ruch }): Szukana => ({
    klucz: `reakcja ${ruch} ${wezel}`,
    etykieta: `${NAZWY_REAKCJI[ruch]} ${wezel}`,
    wielkosc: () => ({ co: 'reakcja', wezel, ruch }),
  }));

  if (kratownica) return [...wynik.model.prety.map((p): Szukana => ({ klucz: `pret ${p.dane.id}`, etykieta: `Siła w pręcie ${p.dane.id}`, wielkosc: () => ({ co: 'sila', pret: p.dane.id, x: 0, sila: 'N' }) })), ...reakcje];

  return [
    ...SILY.map(({ sila, nazwa }): Szukana => ({ klucz: `sila ${sila}`, etykieta: nazwa, wielkosc: (przekroj) => ({ co: 'sila', ...przekroj, sila }) })),
    ...reakcje,
    { klucz: 'przemieszczenie', etykieta: 'Ugięcie punktu α', wielkosc: (przekroj) => ({ co: 'przemieszczenie', ...przekroj, kierunek: 'pionowo' }) },
  ];
}

const dlugoscPreta = ({ model }: Pick<Policzona, 'model'>, pret: string): number => wymagane(model.prety[wymagane(model.numerPreta.get(pret), 'numer pręta')], 'pręt').L;

const istnieje = ({ model }: Policzona, m: MiejsceNaPrecie | null): MiejsceNaPrecie | null => (m && model.numerPreta.has(m.pret) && m.x <= dlugoscPreta({ model }, m.pret) + 1e-9 ? m : null);

function gdzieStoi({ model }: Policzona, { pret, x }: MiejsceNaPrecie): string {
  const p = wymagane(model.prety[wymagane(model.numerPreta.get(pret), 'numer pręta')], 'pręt');

  if (x < 1e-6) return `w węźle ${p.dane.od}`;

  return x > p.L - 1e-6 ? `w węźle ${p.dane.do}` : `na pręcie ${pret}, ${dana(Math.round(x * 1000) / 1000)}\u202fm od ${p.dane.od}`;
}

const wSrodku = (wynik: Policzona, pret: string, udzial: number): MiejsceNaPrecie => ({ pret, x: Math.round(20 * udzial * dlugoscPreta(wynik, pret)) / 20 });

export function jednostkaLinii({ wielkosc: w }: Pick<LiniaUkladu, 'wielkosc'>): string {
  if (w.co === 'przemieszczenie') return 'mm/kN';

  return (w.co === 'sila' && w.sila === 'M') || (w.co === 'reakcja' && w.ruch === 'wokolZ') ? 'm' : '';
}

export const naEkranLinii = ({ wielkosc }: Pick<LiniaUkladu, 'wielkosc'>, v: number): number => (wielkosc.co === 'przemieszczenie' ? 1000 * v : v);

export function LinieWplywu({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const stan = usePrzemieszczenia((s) => s.linia);
  const { kratownica } = podstawa;
  const zmien = (zmiana: Partial<typeof stan>) => ustaw((s) => ({ linia: { ...s.linia, ...zmiana } }));

  const tor = useMemo(() => {
    const wybrany = (stan.tor ?? []).filter((id) => wynik.model.numerPreta.has(id));

    return wybrany.length > 0 ? wybrany : torPoWierzchu(podstawa.uklad);
  }, [stan.tor, wynik, podstawa.uklad]);

  const szukane = useMemo(() => mozliweWielkosci(wynik, kratownica), [wynik, kratownica]);
  const szukana = szukane.find((q) => q.klucz === stan.szukana) ?? wymagane(szukane[0], 'szukana');
  const najdluzszy = tor.reduce((a, b) => (dlugoscPreta(wynik, b) > dlugoscPreta(wynik, a) + 1e-9 ? b : a), tor[0] ?? wymagane(wynik.model.prety[0], 'pręt').dane.id);
  const przekroj = istnieje(wynik, stan.przekroj) ?? wSrodku(wynik, najdluzszy, 0.4);
  const policzona = useMemo(() => liniaWplywuUkladu(podstawa.uklad, tor, szukana.wielkosc(przekroj)), [podstawa.uklad, tor, szukana, przekroj.pret, przekroj.x]);

  const dane = (
    <section className={css.dane} aria-label="Linia wpływu">
      <div className={css.wyborStanow}>
        <Wybor nazwa="Szukana wielkość" wartosc={szukana.klucz} opcje={szukane.map((q) => ({ wartosc: q.klucz, etykieta: q.etykieta }))} onZmiana={(klucz) => zmien({ szukana: klucz })} />
      </div>
      <WierszDanych znak={Spline} nazwa="Droga siły" streszczenie={tor.join(', ')}>
        <div className={css.pary} role="group" aria-label="Pręty, po których jedzie siła">
          {wynik.model.prety.map(({ dane: { id } }) => <button key={id} type="button" aria-pressed={tor.includes(id)} onClick={() => zmien({ tor: przelaczony(tor, id), sila: null })}>{id}</button>)}
        </div>
        {kratownica ? <p>W kratownicy siła przechodzi na węzły, więc między nimi linia jest prosta.</p> : null}
      </WierszDanych>
    </section>
  );

  if (!policzona.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>Tej linii nie da się narysować</h1><p>{policzona.powod}</p></div>} />;

  const { linia } = policzona;
  const naTorze = istnieje(wynik, stan.sila);
  const sila = naTorze && tor.includes(naTorze.pret) ? naTorze : { pret: linia.najwieksza.odcinek.id, x: linia.najwieksza.x };
  const jednostka = jednostkaLinii(linia);
  const zapis = (v: number) => `${W4(naEkranLinii(linia, v))}${jednostka ? `\u202f${jednostka}` : ''}`;

  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>Rzędna <span className={css.liczba}>{zapis(wartoscLinii(linia, sila.pret, sila.x) ?? 0)}</span></h1>
      <p>Tyle wynosi {szukana.etykieta.charAt(0).toLowerCase()}{szukana.etykieta.slice(1)}, gdy siła 1 stoi {gdzieStoi(wynik, sila)}.</p>
      <p>Najwięcej jest {zapis(linia.najwieksza.wartosc)}, a najmniej {zapis(linia.najmniejsza.wartosc)}.</p>
    </div>
  );

  return (
    <Arkusz podstawa={podstawa} uwagi={linia.uwagi} gora={gora} dane={dane} odpowiedz={odpowiedz}>
      <RysunekLinii linia={linia} sila={sila} przekroj={kratownica || linia.wielkosc.co === 'reakcja' ? null : przekroj} najwyzej={najwyzej} zapis={zapis} onSila={(nowa) => zmien({ sila: nowa })} onPrzekroj={(nowy) => zmien({ przekroj: nowy })} />
      <KrokiLinii linia={linia} sila={sila} nazwa={szukana.etykieta} obciazenia={podstawa.zadanie.uklad.obciazenia} litery={podstawa.litery} />
    </Arkusz>
  );
}

const przelaczony = (tor: readonly string[], id: string): string[] => {
  if (!tor.includes(id)) return [...tor, id];

  return tor.length > 1 ? tor.filter((q) => q !== id) : [...tor];
};
