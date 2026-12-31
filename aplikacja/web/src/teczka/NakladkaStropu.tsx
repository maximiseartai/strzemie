/** To, co leży na bryle stropu: siła na podłodze, jej droga do gruntu, liczby na stykach i strzałki reakcji. */
import type { KeyboardEvent, ReactNode } from 'react';
import { skrajneStyku, ustawGrubosc, type SkrajneStyku, type Sily, type StykDrogi, type Teczka } from '@strzemie/strop';
import { liczba, zJednostka } from '../format.ts';
import { useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { rzut as rzutKamery, type Kamera, type Px } from '../kamera/rzut.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { drogaSlowami, type BrylaElementu, type Bryly, type Strumien } from './geometria.ts';
import { nazwaSztuki, oIle, silaStyku } from './opisy.ts';
import { silyStropu, ustaw, useStrop } from './stan.ts';
import css from './strop.module.css';

type Ok = Extract<Sily, { ok: true }>;

interface Props {
  t: Teczka;
  sily: Ok;
  b: Bryly;
  k: Kamera;
  strumien: Strumien | null;
  telefon: boolean;
  /** Wolne miejsce, px. Liczby nie wchodzą pod paski. */
  pole: { lewo: number; prawo: number; dol: number };
}

const n = (v: number): string => (Math.round(v * 10) / 10).toString();

const kreska = ([a, b]: Px, [c, d]: Px): string => `M${n(a)} ${n(b)}L${n(c)} ${n(d)}`;

export function NakladkaStropu(p: Props) {
  const { t, k, strumien: s } = p;
  const E = rzutKamery(k);
  const postawiona = useStrop((q) => q.postawiona);

  return (
    <>
      {s ? <g key={postawiona} role="img" aria-label={opisDrogi(t, s)} data-droga=""><Droga s={s} E={E} skala={k.s} /></g> : null}
      {s ? <Liczby {...p} s={s} E={E} /> : null}
      {s ? <Sila b={p.b} E={E} /> : null}
      <Grubosc {...p} E={E} />
      <Reakcje {...p} E={E} />
    </>
  );
}

const opisDrogi = (t: Teczka, s: Strumien): string => `Droga siły: ${drogaSlowami(t, s.droga, (id, nr) => nazwaSztuki(t, id, nr))}`;

// ---------------------------------------------------------------- droga siły

/** Na małym rysunku strumień jest cieńszy, żeby nie zakrył belki, po której płynie. */
const grubosc = (ile: number, skala: number): number => 1 + 9.5 * Math.min(1, skala / 40) * Math.sqrt(Math.min(Math.abs(ile), 1));

/** Strumień jest tym grubszy, im więcej siły nim idzie. Część, która podnosi element, zamiast go dociskać, jest przerywana. */
function Droga({ s, E, skala }: { s: Strumien; E: (p: Punkt) => Px; skala: number }) {
  const groty = s.kawalki.filter((q) => q.styk && q.ile > 0);

  return (
    <>
      {s.kawalki.map((q, i) => (
        <path
          key={i} className={css.strumien} d={kreska(E(q.od), E(q.do))} strokeWidth={n(grubosc(q.ile, skala))} data-unosi={q.ile < 0 || undefined} data-slaby={Math.abs(q.ile) < 0.12 || undefined}
          style={{ animationDelay: `${q.pietro * 45}ms` }}
        />
      ))}
      {groty.map((q, i) => {
        const [[ax, ay], [x, y]] = [E(q.od), E(q.do)];
        const [r, L] = [grubosc(q.ile, skala) / 2 + 1.5 + 2 * Math.min(1, skala / 40), Math.hypot(x - ax, y - ay)];

        // Grot mieści się na styku, więc przy złożonym stropie, gdzie szczeliny nie ma, znika.
        return L < 2 * r ? null : <path key={i} className={css.grot} data-slaby={q.ile < 0.12 || undefined} d={`M${n(x - r)} ${n(y - 1.6 * r)}h${n(2 * r)}L${n(x)} ${n(y)}z`} style={{ animationDelay: `${q.pietro * 45}ms` }} />;
      })}
    </>
  );
}

// ---------------------------------------------------------------- liczby na stykach

interface Tabliczka {
  klucz: string;
  /** Styk, do którego należy, px. */
  px: Px;
  glowna: string;
  /** Mniejszym pismem, nad liczbą i pod nią. */
  nad: string;
  pod: string;
}

const WIERSZ = 16;

const GLOWNE = { komputer: 16, telefon: PISMO } as const;

/** Zmiana wobec stropu sprzed ostatniego ruchu, wszystkie obciążenia razem. */
function roznica(przed: Ok | null, s: StykDrogi, skladanie: Teczka['ustawienia']['skladanie']): string {
  const stary = przed?.sztuki.get(`${s.z.element}#${s.z.nr}`)?.oddaje.find((o) => o.podpora === s.z.podpora && (o.polaczenie?.id ?? null) === s.polaczenie);
  const suma = (q: SkrajneStyku) => q.stale + q.zmienne.reduce((a, z) => a + z.max, 0);

  return stary ? oIle(suma(s.razem), suma(skrajneStyku(stary.sila[skladanie]))) : '';
}

function Liczby({ t, s, E, telefon, pole }: Props & { s: Strumien; E: (p: Punkt) => Px }) {
  const przed = useTeczka((q) => q.przed);
  const silyPrzed = przed ? silyStropu(przed) : null;

  const srodek = (styk: StykDrogi): Px | null => {
    const q = s.kawalki.find((w) => w.styk === styk);

    if (!q) return null;
    const [a, c] = [E(q.od), E(q.do)];

    return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  };

  const glowne: Tabliczka[] = s.droga.glowna.flatMap((styk, i, wszystkie) => {
    const px = srodek(styk);
    const ostatni = i === wszystkie.length - 1;

    return px ? [{
      klucz: `${styk.z.element}-${i}`, px, glowna: silaStyku(styk.razem, styk.jednostka).tekst, nad: i === 0 && styk.razem.zmienne.length > 0 ? 'stałe + zmienne' : '',
      pod: [ostatni ? `${liczba(styk.udzial * 100, 'procent')}% tej siły` : '', roznica(silyPrzed?.ok ? silyPrzed : null, styk, t.ustawienia.skladanie)].filter(Boolean).join(', '),
    }] : [];
  });

  const boczne = s.droga.styki.filter((q) => q.do === null && !s.droga.glowna.includes(q) && Math.abs(q.udzial) >= 0.045);
  const pismo = GLOWNE[telefon ? 'telefon' : 'komputer'];
  const ulozone = uloz(glowne, pismo, pole);

  return (
    <g className={css.liczby}>
      {boczne.map((q) => {
        const w = s.kawalki.find((v) => v.styk === q);

        if (!w) return null;
        const [x, y] = E(w.do);
        const podTabliczka = ulozone.some((v) => x > v.x - 16 && x < v.x + v.szer + 16 && y + 19 > v.y && y + 2 < v.y + v.wys);

        return podTabliczka ? null : <text key={`${q.z.element}-${q.z.nr}-${q.z.podpora}`} className={css.udzial} x={n(x)} y={n(y + 15)} textAnchor="middle">{liczba(q.udzial * 100, 'procent')}%</text>;
      })}
      {ulozone.map(({ q, x, y, szer, wys }) => (
        <g key={q.klucz} data-styk={q.klucz}>
          <path className={css.odnosnik} d={kreska(q.px, [x, y + wys / 2])} />
          <rect className={css.tabliczka} x={n(x)} y={n(y)} width={n(szer)} height={n(wys)} rx={6} />
          {q.nad ? <text className={css.dopisek} x={n(x + 8)} y={n(y + 14)}>{q.nad}</text> : null}
          <text className={css.sila} style={telefon ? { fontSize: 'var(--t-1)' } : undefined} x={n(x + 8)} y={n(y + (q.nad ? WIERSZ : 0) + 4 + pismo * 0.86)}>{q.glowna}</text>
          {q.pod ? <text className={css.dopisek} x={n(x + 8)} y={n(y + wys - 6)}>{q.pod}</text> : null}
        </g>
      ))}
    </g>
  );
}

/** Tabliczki stoją z prawej strony swoich styków, od góry do dołu, i nie nachodzą na siebie ani na paski. */
function uloz(lista: readonly Tabliczka[], pismo: number, pole: Props['pole']) {
  let dol = 8;
  const wys = (q: Tabliczka) => pismo + 8 + (q.nad ? WIERSZ : 0) + (q.pod ? WIERSZ : 0);
  const suma = lista.reduce((s, q) => s + wys(q) + 6, 0);
  let zostalo = suma;

  return lista.map((q) => {
    const h = wys(q);
    const szer = 16 + Math.max(szerokoscTekstu(q.glowna, pismo) * 1.04, szerokoscTekstu(q.nad, PISMO), szerokoscTekstu(q.pod, PISMO));
    // Tabliczka niżej musi się jeszcze zmieścić, więc wyższa nie zejdzie za nisko.
    const y = Math.max(Math.min(q.px[1] - h / 2, pole.dol - 8 - zostalo), dol);
    zostalo -= h + 6;
    dol = y + h + 6;
    const x = Math.min(q.px[0] + 22, pole.prawo - szer - 8);

    return { q, x: Math.max(x, pole.lewo + 8), y, szer, wys: h };
  });
}

// ---------------------------------------------------------------- siła na podłodze

const KROK: Record<string, readonly [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Sila({ b, E }: { b: Bryly; E: (p: Punkt) => Px }) {
  const sila = useStrop((q) => q.sila)!;
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta');

  if (!plyta) return null;
  const [x, y] = E({ x: sila.x, y: plyta.do.y, z: sila.z });

  const klawisz = (e: KeyboardEvent) => {
    const d = KROK[e.key];

    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const m = e.shiftKey ? 1 : 0.25;
    const w = (v: number, a: number, c: number) => Math.round(Math.min(Math.max(v, a), c) * 100) / 100;
    ustaw({ sila: { x: w(sila.x + d[0] * m, plyta.od.x, plyta.do.x), z: w(sila.z + d[1] * m, plyta.od.z, plyta.do.z) } });
  };

  return (
    <g className={css.chwyt} data-chwyt="sila" role="button" tabIndex={0} aria-label={`Siła 1 kN na podłodze: ${zJednostka(sila.x, 'polozenie')} i ${zJednostka(sila.z, 'polozenie')} od naroża. Przesuwają ją strzałki.`} onKeyDown={klawisz}>
      <circle className={css.cel} cx={n(x)} cy={n(y - 26)} r={26} />
      <path className={css.strzalka} d={`M${n(x)} ${n(y - 46)}V${n(y - 9)}`} />
      <path className={css.grotChwytu} d={`M${n(x - 6)} ${n(y - 11)}h12L${n(x)} ${n(y)}z`} />
      <circle className={css.uchwyt} cx={n(x)} cy={n(y - 48)} r={7} />
      <text className={css.wartosc} x={n(x)} y={n(y - 60)} textAnchor="middle">1 kN</text>
    </g>
  );
}

// ---------------------------------------------------------------- grubość płyty

function Grubosc({ t, b, E }: Props & { E: (p: Punkt) => Px }) {
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta');
  const e = t.elementy.find((q) => q.id === plyta?.element);

  if (!plyta || e?.rodzaj !== 'plyta') return null;
  // Naroże najbliżej patrzącego i najbardziej z lewej, bo z prawej stoją liczby.
  const katy: Punkt[] = [{ x: plyta.od.x, y: plyta.do.y, z: plyta.do.z }, { x: plyta.od.x, y: plyta.do.y, z: plyta.od.z }, { x: plyta.do.x, y: plyta.do.y, z: plyta.do.z }, { x: plyta.do.x, y: plyta.do.y, z: plyta.od.z }];
  const [x, y] = katy.map(E).reduce((a, c) => (c[0] < a[0] ? c : a));
  const h = e.plyta.grubosc;
  const zmien = (v: number) => { zmienTeczke((q) => ustawGrubosc(q, e.id, Math.min(Math.max(v, 60), 400)), 'grubosc'); zakonczGestTeczki(); };

  return (
    <g
      className={css.chwyt} data-chwyt="grubosc" data-element={e.id} data-os="pion" role="slider" tabIndex={0} aria-label="Grubość płyty, mm" aria-valuenow={h} aria-valuemin={60} aria-valuemax={400} aria-valuetext={zJednostka(h, 'wymiar')} aria-orientation="vertical"
      onKeyDown={(k) => { const d = { ArrowUp: 10, ArrowRight: 10, ArrowDown: -10, ArrowLeft: -10 }[k.key];

 if (d) { k.preventDefault(); k.stopPropagation(); zmien(h + d); } }}
    >
      <circle className={css.cel} cx={n(x)} cy={n(y)} r={22} />
      <path className={css.strzalka} d={`M${n(x)} ${n(y - 15)}V${n(y + 15)}`} />
      <path className={css.grotChwytu} d={`M${n(x - 4)} ${n(y - 13)}h8l-4 -7zM${n(x - 4)} ${n(y + 13)}h8l-4 7z`} />
      <circle className={css.uchwyt} cx={n(x)} cy={n(y)} r={7} />
      <text className={css.wartosc} x={n(x - 4)} y={n(y + 38)} textAnchor="middle">{zJednostka(h, 'wymiar')}</text>
    </g>
  );
}

// ---------------------------------------------------------------- reakcje

const srodekDolu = (q: BrylaElementu): Punkt => ({ x: (q.od.x + q.do.x) / 2, y: q.od.y, z: (q.od.z + q.do.z) / 2 });

/** Strzałki reakcji zaznaczonej sztuki. Pociągnięta na inny element opiera na nim tę podporę. */
function Reakcje({ t, sily, b, E }: Props & { E: (p: Punkt) => Px }) {
  const zaznaczona = useStrop((q) => q.zaznaczona);
  const przenoszona = useStrop((q) => q.przenoszona);

  if (!zaznaczona) return null;
  const klucz = `${zaznaczona.element}#${zaznaczona.nr}`;
  const [bryla, s] = [b.wgKlucza.get(klucz), sily.sztuki.get(klucz)];

  if (!bryla || !s || bryla.rodzaj === 'stopa') return null;

  const strzalki: ReactNode[] = s.oddaje.map((o, i) => {
    const pod = srodekDolu(bryla);
    const punkt = bryla.os === 'x' ? { ...pod, x: bryla.od.x + o.x } : bryla.os === 'z' ? { ...pod, z: bryla.od.z + o.x } : pod;
    const [x, y] = E(punkt);
    const wReku = przenoszona?.z.podpora === o.podpora;
    const wartosc = silaStyku(skrajneStyku(o.sila[t.ustawienia.skladanie]), bryla.rodzaj === 'plyta' ? 'kN/m' : 'kN').tekst;
    const cel = o.polaczenie ? nazwaSztuki(t, o.polaczenie.do.element, o.polaczenie.do.nr) : null;

    if (wReku) {
      const [kx, ky] = przenoszona.kursor;

      return <g key={o.podpora} className={css.chwyt} data-chwyt="reakcja"><path className={css.strzalka} data-szuka={przenoszona.cel ? undefined : ''} d={kreska([x, y], [kx, ky])} /><circle className={css.uchwyt} cx={n(kx)} cy={n(ky)} r={7} />{przenoszona.cel ? <text className={css.wartosc} x={n(kx + 14)} y={n(ky + 5)}>{nazwaSztuki(t, przenoszona.cel.element, przenoszona.cel.nr)}{przenoszona.cel.x === undefined ? '' : `, ${zJednostka(przenoszona.cel.x, 'polozenie')}`}</text> : null}</g>;
    }

    return (
      <g key={`${o.podpora}-${i}`} className={css.chwyt} data-chwyt="reakcja" data-element={zaznaczona.element} data-nr={zaznaczona.nr} data-podpora={o.podpora} aria-label={`Reakcja ${o.podpora}: ${wartosc}, ${cel ? `opiera się na: ${cel}` : 'bez podparcia w tym stropie'}`} role="img">
        <circle className={css.cel} cx={n(x)} cy={n(y + 24)} r={24} />
        <path className={css.strzalka} d={`M${n(x)} ${n(y + 40)}V${n(y + 10)}`} />
        <path className={css.grotChwytu} d={`M${n(x - 6)} ${n(y + 12)}h12L${n(x)} ${n(y + 1)}z`} />
        <circle className={css.uchwyt} cx={n(x)} cy={n(y + 42)} r={7} />
        <text className={css.wartosc} x={n(x + 13)} y={n(y + 47)}>{wartosc}</text>
      </g>
    );
  });

  return <g>{strzalki}</g>;
}
