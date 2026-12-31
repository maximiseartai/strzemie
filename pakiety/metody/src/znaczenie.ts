import { bezResztek, type WiezUkladu } from '@strzemie/uklady';
import { kierunekPodpory, type Plaski } from './kartka.ts';
import { wolneRazem, type MetodaPrzemieszczen, type Niewiadoma } from './metodaPrzemieszczen.ts';
import { wspolczynnik, wyrazWolny, type MetodaSil } from './metodaSil.ts';
import type { Praca } from './praca.ts';
import { sztywnoscWiezi } from './wiezi.ts';
import type { Przyczyna } from './zadanie.ts';

export interface WyrazRownania {
  stan: number | null;
  wartosc: number;
  zdanie: string;
}

export interface ZnaczenieRownania {
  zdanie: string;
  wyrazy: WyrazRownania[];
}

const DOLNE = '₀₁₂₃₄₅₆₇₈₉';

const PROSTO = 1e-9;

const CO_DZIALA: Record<Przyczyna, string> = { sily: 'obciążenie', temperatura: 'ogrzanie', osiadanie: 'osiadanie podpór' };

const OD_CZEGO: Record<Przyczyna, string> = { sily: 'obciążenia', temperatura: 'ogrzania', osiadanie: 'osiadania podpór' };

const zNumerem = (litera: string, nr: number): string => litera + Array.from(String(nr + 1), (cyfra) => DOLNE[Number(cyfra)]!).join('');

const wyliczone = (rzeczy: readonly string[]): string => [rzeczy.slice(0, -1).join(', '), rzeczy.at(-1)!].filter((q) => q !== '').join(' i ');

const zDuzej = (tekst: string): string => tekst[0]!.toUpperCase() + tekst.slice(1);

const poKierunku = <T>([dx, dy]: Plaski, [poziomo, pionowo, skosnie]: readonly [T, T, T]): T => (Math.abs(dy) < PROSTO ? poziomo : Math.abs(dx) < PROSTO ? pionowo : skosnie);

interface RuchWMiejscu {
  gdzie: string;
  powod: string;
  ruch: string;
  tenSam: string;
  wiele: string;
  nieRusza: string;
}

const PRZESUW = { tenSam: 'ten sam przesuw', wiele: 'przesuwy', nieRusza: 'nie przesuwa tego miejsca' };

const OBROT = { tenSam: 'ten sam obrót', wiele: 'obroty', nieRusza: 'niczego tu nie obraca' };

function ruchWMiejscu({ uklad }: MetodaSil, w: WiezUkladu): RuchWMiejscu {
  if (w.co === 'podpora' && (w.ruch === 'x' || w.ruch === 'y')) {
    const kierunek = kierunekPodpory(uklad, uklad.wezly.findIndex((q) => q.id === w.wezel), w.ruch);

    return {
      ...PRZESUW, gdzie: w.wezel, powod: `Podpora w ${w.wezel} nie puszcza węzła ${poKierunku(kierunek, ['w poziomie', 'w pionie', 'wzdłuż swojej reakcji'])}`,
      ruch: poKierunku(kierunek, [`przesuw poziomy węzła ${w.wezel}`, `przesuw pionowy węzła ${w.wezel}`, `przesuw węzła ${w.wezel} wzdłuż reakcji`]),
    };
  }

  if (w.co === 'podpora') return { ...OBROT, gdzie: w.wezel, powod: `Utwierdzenie w ${w.wezel} nie pozwala na obrót`, ruch: `obrót przekroju w ${w.wezel}` };

  if (w.co === 'koniec' && w.ruch === 'obrot') {
    const pret = uklad.prety.find((p) => p.id === w.pret)!;
    const wezel = w.koniec === 'od' ? pret.od : pret.do;

    return { ...OBROT, gdzie: wezel, powod: `Pręt ${w.pret} jest naprawdę sztywno połączony z węzłem ${wezel}`, ruch: `obrót końca pręta ${w.pret} względem węzła ${wezel}` };
  }

  if (w.co === 'koniec' && w.ruch === 'wzdluz') {
    return { gdzie: w.pret, powod: `Pręt ${w.pret} jest naprawdę cały`, ruch: `rozsunięcie przeciętych końców pręta ${w.pret}`, tenSam: 'to samo rozsunięcie', wiele: 'rozsunięcia jego przeciętych końców', nieRusza: 'nie rozsuwa tych końców' };
  }

  return { ...PRZESUW, gdzie: w.co === 'koniec' ? w.pret : w.lacznik, powod: 'W tym miejscu układ jest naprawdę połączony', ruch: 'przesuw w miejscu zdjętej więzi' };
}

const rozmiarPracy = ({ mnozenia, sprezyny, ogrzania, osiadania }: Praca): number => [...mnozenia.flatMap((q) => q.figury), ...sprezyny, ...ogrzania, ...osiadania].reduce((s, q) => s + Math.abs(q.wklad), 0);

const wolnyBezResztek = (m: MetodaSil, i: number, przyczyny: readonly Przyczyna[]): number => bezResztek(wyrazWolny(m, i, przyczyny), przyczyny.reduce((s, p) => s + rozmiarPracy(m.wolne[p][i]!), 0));

export function znaczenieMetodySil(m: MetodaSil, przyczyny: readonly Przyczyna[]): ZnaczenieRownania[] {
  const odPrzyczyn = wyliczone(przyczyny.map((p) => OD_CZEGO[p]));

  return m.zdjete.map((w, i): ZnaczenieRownania => {
    const { gdzie, powod, ruch, tenSam, wiele, nieRusza } = ruchWMiejscu(m, w);
    const X = zNumerem('X', i);
    const sprezyna = sztywnoscWiezi(m.uklad, w) !== null;
    const osiada = przyczyny.includes('osiadanie') && m.prawa[i] !== 0;

    const zdanieWyrazu = (wartosc: number, poczatek: string, odCzego: string, coDziala: string): string => {
      if (wartosc === 0) return `Zero: ${coDziala} ${nieRusza}.`;

      return `${zDuzej(poczatek)} od ${odCzego}.${wartosc < 0 ? ` Minus: przeciwnie do ${X}.` : ''}`;
    };

    const wiersz = m.zdjete.map((_, k) => wspolczynnik(m, i, k));
    const pierwszy = wiersz.findIndex((v) => v !== 0);

    const odJedynek = wiersz.map((wartosc, k): WyrazRownania => {
      const zdanie = zdanieWyrazu(wartosc, k === pierwszy ? ruch : tenSam, `samego ${zNumerem('X', k)} = 1`, zNumerem('X', k));

      return { stan: k, wartosc, zdanie: k === i && sprezyna ? `${zdanie} Razem z ugięciem sprężyny.` : zdanie };
    });

    const wolny = wolnyBezResztek(m, i, przyczyny);
    const suma = `${wiele} od ${wyliczone([...m.zdjete.map((_, k) => zNumerem('X', k)), ...przyczyny.map((p) => OD_CZEGO[p])])}`;
    const delta = zNumerem('Δ', i);
    const przyczyna = osiada ? `Podpora w ${gdzie} sama rusza się o ${delta}` : sprezyna ? `Sprężyna w ${gdzie} ugina się razem z tym miejscem` : powod;

    return {
      zdanie: `${przyczyna}, więc ${suma} dają ${sprezyna ? 'z ugięciem sprężyny ' : ''}razem ${osiada ? delta : 'zero'}.`,
      wyrazy: [...odJedynek, { stan: null, wartosc: wolny, zdanie: zdanieWyrazu(wolny, tenSam, `${przyczyny.length === 1 ? 'samego ' : ''}${odPrzyczyn}`, wyliczone(przyczyny.map((p) => CO_DZIALA[p]))) }],
    };
  });
}

const laczySztywno = ({ prety }: MetodaPrzemieszczen, a: string, b: string): boolean => prety.some((p) => p.typ === 'utwierdzony' && p.konce.includes(a) && p.konce.includes(b));

export function znaczenieMetodyPrzemieszczen(m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[]): ZnaczenieRownania[] {
  const wolne = wolneRazem(m, przyczyny);
  const skala = Math.max(...wolne.map(Math.abs), 0);

  const kierunek = (z: Extract<Niewiadoma, { co: 'przesuw' }>): Plaski => kierunekPodpory(m.uklad, m.uklad.wezly.findIndex((q) => q.id === z.wezel), z.ruch);

  const ruszony = (z: Niewiadoma): string => (z.co === 'obrot' ? `sam węzeł ${z.wezel} obróci się o 1 rad` : `sam węzeł ${z.wezel} przesunie się o 1 m ${poKierunku(kierunek(z), ['w prawo', 'w dół', 'wzdłuż podpory'])}`);

  return m.niewiadome.map((z, i): ZnaczenieRownania => {
    const obrot = z.co === 'obrot';
    const reakcja = obrot ? `moment w blokadzie węzła ${z.wezel}` : `siła w podporze dodanej w ${z.wezel}`;
    const taSama = obrot ? 'ten sam moment' : 'ta sama siła';
    const minus = obrot ? 'przeciwnie do zegara' : poKierunku(kierunek(z), ['w lewo', 'w górę', 'przeciwnie do przyjętego kierunku']);
    const zeZnakiem = (wartosc: number, zdanie: string): string => (wartosc < 0 ? `${zdanie} Minus: ${minus}.` : zdanie);

    const wiersz = m.r[i]!.map((v, k) => bezResztek(v, Math.sqrt(Math.abs(m.r[i]![i]! * m.r[k]![k]!))));
    const pierwszy = wiersz.findIndex((v) => v !== 0);

    const odRuchu = m.niewiadome.map((q, k): WyrazRownania => {
      const wartosc = wiersz[k]!;

      if (wartosc !== 0) return { stan: k, wartosc, zdanie: zeZnakiem(wartosc, `${zDuzej(k === pierwszy ? reakcja : taSama)}, gdy ${ruszony(q)}.`) };

      const osobno = obrot && q.co === 'obrot' && !laczySztywno(m, z.wezel, q.wezel);

      return { stan: k, wartosc, zdanie: osobno ? `Zero: żaden pręt nie łączy sztywno ${z.wezel} z ${q.wezel}.` : 'Zero: ta blokada niczego wtedy nie trzyma.' };
    });

    const wolny = bezResztek(wolne[i]!, skala);
    const coDziala = `${przyczyny.length === 1 ? 'samo ' : ''}${wyliczone(przyczyny.map((p) => CO_DZIALA[p]))}`;

    return {
      zdanie: obrot ? `Blokady w ${z.wezel} naprawdę nie ma, więc jej moment musi być zerem. To równowaga momentów w węźle ${z.wezel}.`
        : `Podpory dodanej w ${z.wezel} naprawdę nie ma, więc jej siła musi być zerem. To równowaga sił w części, która przesuwa się razem z węzłem ${z.wezel}.`,
      wyrazy: [...odRuchu, { stan: null, wartosc: wolny, zdanie: wolny === 0 ? 'Zero: gdy węzły stoją, ta blokada niczego nie trzyma.' : zeZnakiem(wolny, `${zDuzej(taSama)}, gdy węzły stoją, a działa ${coDziala}.`) }],
    };
  });
}
