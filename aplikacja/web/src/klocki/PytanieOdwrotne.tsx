import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { krokiPytania, mierzonaWielkosc, odwrocWyboczenie, plaszczyznaPytania, przekrojKlockow, wyboczenieKlockow, zlozKlocki, type Klocek, type PlaszczyznaPytania, type PretPytania, type PretSciskany, type WarunekWyboczenia, type Wyboczenie } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { Tok } from '../obliczenia/Slad.tsx';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { cyfry } from './liczby.ts';
import { doWyboru, kluczSzukanej, przyWymiarze, type Szukana } from './naprezenia.ts';
import { useKlocki, zmien } from './stan.ts';
import { wymiar } from './uklad.ts';
import css from './klocki.module.css';
import type { Niepusta } from '@strzemie/silnik/krotki';

type Niewiadoma = { co: 'dlugosc' } | { co: 'rozstaw' } | Extract<Szukana, { co: 'calosc' | 'wymiar' }>;

type Cel = 'silaKN' | 'silaRazy' | 'naprezenieMPa' | 'naprezenieRazy' | 'granica';

const CELE: { wartosc: Cel; etykieta: string }[] = [
  { wartosc: 'silaKN', etykieta: 'Siła krytyczna ma być równa' },
  { wartosc: 'silaRazy', etykieta: 'Siła krytyczna ma wzrosnąć tyle razy' },
  { wartosc: 'naprezenieMPa', etykieta: 'Naprężenie krytyczne ma być równe' },
  { wartosc: 'naprezenieRazy', etykieta: 'Naprężenie krytyczne ma wzrosnąć tyle razy' },
  { wartosc: 'granica', etykieta: 'Pręt ma być na granicy zakresu sprężystego' },
];

const POLE_CELU = {
  silaKN: { etykieta: 'Siła krytyczna', jednostka: 'kN', krok: 10 },
  silaRazy: { etykieta: 'Ile razy większa', jednostka: '', krok: 0.5 },
  naprezenieMPa: { etykieta: 'Naprężenie krytyczne', jednostka: 'MPa', krok: 10 },
  naprezenieRazy: { etykieta: 'Ile razy większe', jednostka: '', krok: 0.5 },
} as const;

const klucz = (n: Niewiadoma): string => (n.co === 'dlugosc' || n.co === 'rozstaw' ? n.co : kluczSzukanej(n));

function dwaKlocki(klocki: readonly Klocek[]) {
  const [a, b, trzeci] = klocki;

  if (!a || !b || trzeci || a.odjety || b.odjety) return null;

  const [pa, pb] = [zlozKlocki([a]), zlozKlocki([b])];

  return pa && pb && Math.abs(pa.x - pb.x) > 1e-6 ? { a, b, rozstaw: pb.x - pa.x } : null;
}

export function odSrodka(klocki: readonly Klocek[]): number | null {
  const dwa = dwaKlocki(klocki);

  return dwa && Math.abs(dwa.rozstaw) / 2;
}

export function rozsuniete(klocki: readonly Klocek[], d: number): Klocek[] | null {
  const dwa = dwaKlocki(klocki);

  if (dwa === null) return null;

  const { a, b, rozstaw } = dwa;
  const ruch = Math.sign(rozstaw) * (d - Math.abs(rozstaw) / 2);

  return [{ ...a, x: a.x - ruch }, { ...b, x: b.x + ruch }];
}

function niewiadome(klocki: readonly Klocek[], zLiczb: boolean): Niepusta<{ niewiadoma: Niewiadoma; nazwa: string }> {
  if (zLiczb) return [{ niewiadoma: { co: 'dlugosc' }, nazwa: 'Długość L' }];

  return [
    { niewiadoma: { co: 'dlugosc' }, nazwa: 'Długość L' },
    ...(odSrodka(klocki) === null ? [] : [{ niewiadoma: { co: 'rozstaw' as const }, nazwa: 'Odległość d od osi do środka klocka' }]),
    ...doWyboru(klocki).flatMap(({ szukana, nazwa }) => (szukana.co === 'profil' ? [] : [{ niewiadoma: szukana, nazwa }])),
  ];
}

function obecna(n: Niewiadoma, klocki: readonly Klocek[], L: number): number {
  if (n.co === 'dlugosc') return L;

  if (n.co === 'rozstaw') return odSrodka(klocki) ?? 1;

  const k = n.co === 'wymiar' ? klocki.find((q) => q.id === n.id) : undefined;

  return k && n.co === 'wymiar' ? wymiar(k.ksztalt, n.klucz) : 1;
}

const zKlockow = (n: Niewiadoma, klocki: readonly Klocek[], v: number): Klocek[] | null => (n.co === 'dlugosc' ? [...klocki] : n.co === 'rozstaw' ? rozsuniete(klocki, v) : przyWymiarze(klocki, n, v));

const naSiatce = (v: number, wGore: boolean, krok: number): number => (wGore ? Math.ceil(v / krok - 1e-9) : Math.floor(v / krok + 1e-9)) * krok;

const SKALA = 'razy';

const jednostka = (n: Niewiadoma): string => (n.co === 'dlugosc' ? 'm' : n.co === 'calosc' ? SKALA : 'mm');

interface Props {
  A: number;
  zLiczb: boolean;
  dane: PretSciskany;
  wyboczenie: Wyboczenie;
  onDlugosc: (L: number) => void;
}

export function PytanieOdwrotne({ A, zLiczb, dane, wyboczenie, onDlugosc }: Props) {
  const klocki = useKlocki((s) => s.przekroj.klocki);
  const [wybrana, wybierz] = useState('dlugosc');
  const [cel, ustawCel] = useState<Cel>('silaRazy');
  const [liczby, ustawLiczby] = useState<Record<Exclude<Cel, 'granica'>, number>>({ silaKN: 100, silaRazy: 2, naprezenieMPa: 100, naprezenieRazy: 2 });
  const [plaszczyzna, ustawPlaszczyzne] = useState<PlaszczyznaPytania>('slabsza');
  const lista = useMemo(() => niewiadome(klocki, zLiczb), [klocki, zLiczb]);
  const { niewiadoma, nazwa } = lista.find((q) => klucz(q.niewiadoma) === wybrana) ?? lista[0];
  const teraz = obecna(niewiadoma, klocki, dane.L);

  const { warunek, znaleziony } = useMemo(() => {
    const pret: PretPytania = { polePrzekrojuMm2: A, dane, wyboczenie };
    const co: WarunekWyboczenia['co'] = cel === 'granica' ? 'granica' : cel === 'silaKN' || cel === 'silaRazy' ? 'silaKN' : 'naprezenieMPa';
    const liczba = cel === 'granica' ? 0 : liczby[cel];
    const pytanie: WarunekWyboczenia = { co, plaszczyzna, cel: cel === 'silaRazy' || cel === 'naprezenieRazy' ? liczba * mierzonaWielkosc(pret, { co, plaszczyzna }) : liczba };

    const pretPrzy = (v: number): PretPytania | null => {
      const nowe = niewiadoma.co === 'dlugosc' ? { ...dane, L: v } : dane;

      if (niewiadoma.co === 'dlugosc' && zLiczb) return { ...pret, dane: nowe, wyboczenie: { ...wyboczenie, ...przeskalowane(wyboczenie, v / dane.L) } };

      const p = przekrojKlockow(zKlockow(niewiadoma, klocki, v) ?? []);

      return p && { polePrzekrojuMm2: p.A, dane: nowe, wyboczenie: wyboczenieKlockow(p, nowe) };
    };

    return { warunek: pytanie, znaleziony: odwrocWyboczenie(pretPrzy, pytanie, teraz) };
  }, [A, dane, wyboczenie, cel, liczby, plaszczyzna, niewiadoma, klocki, zLiczb, teraz]);

  const jedn = jednostka(niewiadoma);
  const okragla = znaleziony && (niewiadoma.co === 'calosc' ? znaleziony.wartosc : naSiatce(znaleziony.wartosc, znaleziony.wiekszeSpelnia, niewiadoma.co === 'dlugosc' ? 0.01 : 1));

  const przyjmij = () => {
    if (okragla === null || okragla <= 0) return;

    if (niewiadoma.co === 'dlugosc') onDlugosc(okragla);
    else zmien((p) => ({ ...p, klocki: zKlockow(niewiadoma, p.klocki, okragla) ?? p.klocki }));
  };

  const osie = [{ wartosc: 'slabsza', etykieta: 'Wokół osi, która decyduje' }, ...wyboczenie.plaszczyzny.map((q, i) => ({ wartosc: String(i), etykieta: `Wokół osi ${q.os}` }))];

  return (
    <section className={css.odwrotnie} aria-label="Pytanie odwrotne">
      <h3>Pytanie odwrotne</h3>
      <div className={css.grupa}>
        <Wybor nazwa="Czego szukam" wartosc={klucz(niewiadoma)} opcje={lista.map((q) => ({ wartosc: klucz(q.niewiadoma), etykieta: q.nazwa }))} onZmiana={wybierz} />
        <Wybor nazwa="Warunek" wartosc={cel} opcje={CELE} onZmiana={ustawCel} />
        {cel === 'granica' ? null : <PoleLiczbowe {...POLE_CELU[cel]} min={0.001} miejsca={3} wartosc={liczby[cel]} onZmiana={(v) => ustawLiczby({ ...liczby, [cel]: v })} />}
        <Wybor nazwa="Płaszczyzna" wartosc={String(plaszczyzna)} opcje={osie} onZmiana={(v) => ustawPlaszczyzne(v === '0' ? 0 : v === '1' ? 1 : 'slabsza')} />
      </div>
      {znaleziony && okragla !== null ? (
        <>
          <p role="status"><b>{nazwa}: {cyfry(znaleziony.wartosc)}{jedn === SKALA ? ' razy tyle' : `\u202f${jedn}`}</b>{jedn === SKALA ? '' : `, czyli ${zapisKrotko(znaleziony.wartosc / teraz, 4)} razy tyle, co teraz`}. {znaleziony.wiekszeSpelnia ? 'Większa wartość też spełnia warunek.' : 'Mniejsza wartość też spełnia warunek.'}</p>
          <p>Pręt wybacza się wtedy wokół osi {znaleziony.pret.wyboczenie.plaszczyzny[znaleziony.pret.wyboczenie.decyduje].os} przy sile {cyfry(znaleziony.pret.wyboczenie.Fkr)} kN. Smukłość, o którą pytasz, to {cyfry(plaszczyznaPytania(znaleziony.pret, warunek).lambda)}.</p>
          <Przyciski><Przycisk znak={Check} onClick={przyjmij}>{niewiadoma.co === 'calosc' ? 'Zmień wszystkie wymiary' : `Ustaw ${zapisKrotko(okragla, 2)} ${jedn}`}</Przycisk></Przyciski>
          <Tok kroki={krokiPytania(warunek, znaleziony, niewiadoma.co === 'dlugosc')} nauka={false} />
        </>
      ) : <p role="status">Zmiana tej liczby nie wystarczy, żeby spełnić warunek.</p>}
    </section>
  );
}

function przeskalowane({ plaszczyzny: [a, b] }: Wyboczenie, razy: number): Pick<Wyboczenie, 'plaszczyzny'> {
  return { plaszczyzny: [{ ...a, lw: a.lw * razy, lambda: a.lambda * razy }, { ...b, lw: b.lw * razy, lambda: b.lambda * razy }] };
}
