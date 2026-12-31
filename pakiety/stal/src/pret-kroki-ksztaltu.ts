import { czlon, Liczba, podstaw, wpisz, type Czlon, type Dane, type KrokRachunku } from '@strzemie/silnik/wspolne';
import { ETA_SCINANIA, poleScinania, wysokoscSrodnika } from './nosnosc.ts';
import { najmniejsza, najwieksza, zEC3, znaczaco } from './pret-slad.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';

const S = String.raw;

export type Zapis = Pick<KrokRachunku, 'wzor' | 'podstawienie' | 'z'>;

export type DanePrzekrojuPreta = Dane<PrzekrojStalowy>;

export function wymiaryScianek(p: DanePrzekrojuPreta): readonly Liczba[] {
  if ('tf' in p) return [p.b, p.h, p.tf, p.tw];

  return 't' in p ? [p.b, p.h, p.t] : [p.b, p.h];
}

type WymiarSrodnika = 'hw' | 'tw' | 'bf' | 'tf';

export function zrodlaSrodnika(p: DanePrzekrojuPreta): Readonly<Record<WymiarSrodnika, readonly Liczba[]>> {
  if ('tf' in p) return { hw: [p.h, p.tf], tw: [p.tw], bf: [p.b], tf: [p.tf] };

  return 't' in p ? { hw: [p.h, p.t], tw: [p.t], bf: [p.b], tf: [p.t] } : { hw: [p.h], tw: [p.b], bf: [p.b], tf: [p.h] };
}

export interface OpisScianki {
  symbol: string;
  nazwa: string;
  arkusz: string;
  zapis: Zapis;
}

const smuklosc = (znak: string): string => S`\left(\tfrac{c}{t}\right)_{${znak}}`;

export function opisyScianek(p: DanePrzekrojuPreta): Partial<Record<'pas' | 'srodnik', OpisScianki>> {
  switch (p.rodzaj) {
    case 'dwuteownik':
    case 'ceownik': return {
      pas: {
        symbol: smuklosc('pasa'), nazwa: 'Smukłość pasa', arkusz: 'arkusz 2',
        zapis: p.rodzaj === 'dwuteownik' ? { wzor: S`\frac{(b - t_w)/2 - r}{t_f}`, ...podstaw`\frac{(${p.b} - ${wpisz(p.tw)})/2 - ${p.r}}{${wpisz(p.tf)}}` } : { wzor: S`\frac{b - t_w - r}{t_f}`, ...podstaw`\frac{${p.b} - ${wpisz(p.tw)} - ${p.r}}{${wpisz(p.tf)}}` },
      },
      srodnik: { symbol: smuklosc('środnika'), nazwa: 'Smukłość środnika', arkusz: 'arkusz 1', zapis: { wzor: S`\frac{h - 2 t_f - 2 r}{t_w}`, ...podstaw`\frac{${p.h} - 2 \cdot ${wpisz(p.tf)} - 2 \cdot ${p.r}}{${wpisz(p.tw)}}` } },
    };
    case 'ruraProstokatna': return {
      pas: { symbol: smuklosc('b'), nazwa: 'Smukłość ścianki poziomej', arkusz: 'arkusz 1', zapis: { wzor: S`\frac{b - 3 t}{t}`, ...podstaw`\frac{${p.b} - 3 \cdot ${wpisz(p.t)}}{${wpisz(p.t)}}` } },
      srodnik: { symbol: smuklosc('h'), nazwa: 'Smukłość ścianki pionowej', arkusz: 'arkusz 1', zapis: { wzor: S`\frac{h - 3 t}{t}`, ...podstaw`\frac{${p.h} - 3 \cdot ${wpisz(p.t)}}{${wpisz(p.t)}}` } },
    };
    case 'ruraOkragla': return { srodnik: { symbol: S`\tfrac{d}{t}`, nazwa: 'Smukłość rury', arkusz: 'arkusz 3', zapis: { wzor: S`\frac{d}{t}`, ...podstaw`\frac{${wpisz(p.h)}}{${wpisz(p.t)}}` } } };
    case 'katownik': return {
      pas: { symbol: S`\tfrac{b + h}{2 t}`, nazwa: 'Smukłość obu ramion', arkusz: 'arkusz 3', zapis: { wzor: S`\frac{b + h}{2 t}`, ...podstaw`\frac{${p.b} + ${p.h}}{2 \cdot ${wpisz(p.t)}}` } },
      srodnik: { symbol: S`\tfrac{h}{t}`, nazwa: 'Smukłość ramienia', arkusz: 'arkusz 3', zapis: { wzor: S`\frac{h}{t}`, ...podstaw`\frac{\max(${p.h}; ${p.b})}{${wpisz(p.t)}}` } },
    };
    case 'pelny':
    case 'podany': return {};
    default: return p satisfies never;
  }
}

interface PoleScinania {
  opis: string;
  zapis: Zapis;
}

export function zapisPolaScinania(p: DanePrzekrojuPreta, os: 'z' | 'y', surowy: PrzekrojStalowy): PoleScinania {
  switch (p.rodzaj) {
    case 'dwuteownik':
    case 'ceownik': {
      const hw = wpisz(Liczba.zRachunku('Wysokość środnika', surowy.h - 2 * p.tf.wartosc, 'mm', [p.h, p.tf]));

      if (os === 'y') return { opis: 'Siłę w bok niosą oba pasy.', zapis: { wzor: S`A_{v,y} = A - h_w \cdot t_w`, ...podstaw`(${wpisz(p.A, 0)} - ${hw} \cdot ${wpisz(p.tw)}) \cdot 10^{-2}` } };
      const opis = 'Siłę pionową niesie środnik z kawałkiem pasów przy wyokrągleniach.';

      if (surowy.rodzaj === 'dwuteownik' && poleScinania(surowy) <= ETA_SCINANIA * wysokoscSrodnika(surowy) * surowy.tw) return { opis, zapis: { wzor: S`A_{v,z} = \eta \cdot h_w \cdot t_w`, ...podstaw`${zEC3(ETA_SCINANIA, '6.2.6(3)')} \cdot ${hw} \cdot ${wpisz(p.tw)} \cdot 10^{-2}` } };
      const ile = p.rodzaj === 'dwuteownik' ? czlon`2 \cdot ` : czlon``;

      return { opis, zapis: { wzor: p.rodzaj === 'dwuteownik' ? S`A_{v,z} = A - 2 b t_f + (t_w + 2 r) t_f` : S`A_{v,z} = A - 2 b t_f + (t_w + r) t_f`, ...podstaw`\left[${wpisz(p.A, 0)} - 2 \cdot ${p.b} \cdot ${wpisz(p.tf)} + (${wpisz(p.tw)} + ${ile}${p.r}) \cdot ${wpisz(p.tf)}\right] \cdot 10^{-2}` } };
    }

    case 'ruraProstokatna': {
      const bok = os === 'z' ? p.h : p.b;

      return { opis: 'Siłę niosą dwie ścianki równoległe do niej.', zapis: { wzor: os === 'z' ? S`A_{v,z} = \frac{A \cdot h}{b + h}` : S`A_{v,y} = \frac{A \cdot b}{b + h}`, ...podstaw`\frac{${wpisz(p.A, 0)} \cdot ${bok}}{${p.b} + ${p.h}} \cdot 10^{-2}` } };
    }

    case 'ruraOkragla': return { opis: 'Tyle przekroju rury okrągłej pracuje na ścinanie.', zapis: { wzor: S`A_v = \frac{2 A}{\pi}`, ...podstaw`\frac{2 \cdot ${wpisz(p.A, 0)}}{\pi} \cdot 10^{-2}` } };
    case 'katownik': return { opis: 'Siłę niesie ramię równoległe do niej.', zapis: { wzor: os === 'z' ? S`A_{v,z} = h \cdot t` : S`A_{v,y} = b \cdot t`, ...podstaw`${os === 'z' ? p.h : p.b} \cdot ${wpisz(p.t)} \cdot 10^{-2}` } };
    case 'pelny': return { opis: 'W pełnym przekroju pracuje całe pole.', zapis: { wzor: 'A_v = A', ...podstaw`${wpisz(p.A, 0)} \cdot 10^{-2}` } };
    case 'podany': return { opis: 'Pole podane przy przekroju, a gdy go nie ma, ostrożnie 30% całego pola.', zapis: { wzor: 'A_v', ...podstaw`${wpisz(os === 'z' ? p.AvZ : p.AvY, 0)} \cdot 10^{-2}` } };
    default: return p satisfies never;
  }
}

interface ZapisSkrecania {
  swobodne: Zapis;
  spaczeniowe: Zapis | null;
}

export function zapisSkrecania(p: DanePrzekrojuPreta, { swobodne, spaczeniowe }: { swobodne: Liczba; spaczeniowe: Liczba }): ZapisSkrecania {
  const otwarty = (t: Liczba): Zapis => ({ wzor: S`\tau_{t,Ed} = \frac{T_{t,Ed} \cdot t}{I_t}`, ...podstaw`\frac{${znaczaco(swobodne, 5)} \cdot 10^6 \cdot ${wpisz(t)}}{${wpisz(p.It, 0)}}` });

  switch (p.rodzaj) {
    case 'dwuteownik': return { swobodne: otwarty(p.tf), spaczeniowe: { wzor: S`\tau_{w,Ed} = \frac{T_{w,Ed} \cdot b^2 (h - t_f)}{16 \cdot I_w}`, ...podstaw`\frac{${znaczaco(spaczeniowe, 5)} \cdot 10^6 \cdot ${p.b}^2 \cdot (${p.h} - ${wpisz(p.tf)})}{16 \cdot ${wpisz(p.Iw, 0)}}` } };
    case 'ceownik': return { swobodne: otwarty(p.tf), spaczeniowe: { wzor: S`\tau_{w,Ed} = \frac{1{,}5 \cdot T_{w,Ed}}{(h - t_f) \cdot b \cdot t_f}`, ...podstaw`\frac{3 \cdot ${znaczaco(spaczeniowe, 5)} \cdot 10^6}{2 \cdot (${p.h} - ${wpisz(p.tf)}) \cdot ${p.b} \cdot ${wpisz(p.tf)}}` } };
    case 'ruraProstokatna': return { swobodne: { wzor: S`\tau_{t,Ed} = \frac{T_{Ed}}{W_t}`, ...podstaw`\frac{${znaczaco(swobodne, 5)} \cdot 10^6}{${wpisz(p.wskaznikSkrecania, 0)}}` }, spaczeniowe: null };
    case 'ruraOkragla': return { swobodne: { wzor: S`\tau_{t,Ed} = \frac{T_{Ed} \cdot d}{2 \cdot I_t}`, ...podstaw`\frac{${znaczaco(swobodne, 5)} \cdot 10^6 \cdot ${wpisz(p.h)}}{2 \cdot ${wpisz(p.It, 0)}}` }, spaczeniowe: null };
    case 'katownik': return { swobodne: otwarty(p.t), spaczeniowe: null };
    case 'pelny':
    case 'podany': return { swobodne: { wzor: S`\tau_{t,Ed} = \frac{T_{Ed} \cdot \min(b; h)}{I_t}`, ...podstaw`\frac{${znaczaco(swobodne, 5)} \cdot 10^6 \cdot \min(${wpisz(p.b)}; ${wpisz(p.h)})}{${wpisz(p.It, 0)}}` }, spaczeniowe: null };
    default: return p satisfies never;
  }
}

interface ZapisZSila {
  punkt: string;
  zapis: Zapis;
}

const przySile = (n: Liczba, a: Liczba): Czlon => najmniejsza({ wartosc: 1, zapis: zEC3(1, '6.2.9.1(5)') }, { wartosc: (1 - n.wartosc) / (1 - 0.5 * a.wartosc), zapis: czlon`\frac{1 - ${znaczaco(n, 4)}}{1 - ${zEC3(0.5, '6.2.9.1(5)')} \cdot ${znaczaco(a, 4)}}` });

const naBeleczce = (p: Extract<DanePrzekrojuPreta, { rodzaj: 'dwuteownik' }>, A: number): Liczba => (Liczba.zRachunku('Udział środnika w polu', Math.min(0.5, (A - 2 * p.b.wartosc * p.tf.wartosc) / A), '', [p.A, p.b, p.tf]));

export function zapisZSila(p: DanePrzekrojuPreta, os: 'y' | 'z', { MRd, n }: { MRd: Liczba; n: Liczba }): ZapisZSila | null {
  switch (p.rodzaj) {
    case 'dwuteownik': {
      const a = naBeleczce(p, p.A.wartosc);

      if (os === 'y') return { punkt: '6.2.9.1(5) (6.36)', zapis: { wzor: S`M_{N,y,Rd} = M_{y,Rd} \cdot \frac{1 - n}{1 - 0{,}5 a} \le M_{y,Rd}`, ...podstaw`${znaczaco(MRd, 3)} \cdot ${przySile(n, a)}` } };

      return { punkt: '6.2.9.1(5) (6.38)', zapis: { wzor: S`M_{N,z,Rd} = M_{z,Rd} \left[1 - \left(\frac{n - a}{1 - a}\right)^2\right]`, ...podstaw`${znaczaco(MRd, 3)} \cdot \left[1 - \left(\frac{${najwieksza({ wartosc: a.wartosc, zapis: znaczaco(a, 4) }, { wartosc: n.wartosc, zapis: znaczaco(n, 4) })} - ${znaczaco(a, 4)}}{1 - ${znaczaco(a, 4)}}\right)^{2}\right]` } };
    }

    case 'ruraProstokatna': {
      const [bok, znak] = os === 'y' ? [p.b, 'w'] : [p.h, 'f'];
      const a = Liczba.zRachunku('Udział ścianek w polu', Math.min(0.5, (p.A.wartosc - 2 * bok.wartosc * p.t.wartosc) / p.A.wartosc), '', [p.A, bok, p.t]);

      return { punkt: os === 'y' ? '6.2.9.1(5) (6.39)' : '6.2.9.1(5) (6.40)', zapis: { wzor: S`M_{N,${os},Rd} = M_{${os},Rd} \cdot \frac{1 - n}{1 - 0{,}5 a_${znak}} \le M_{${os},Rd}`, ...podstaw`${znaczaco(MRd, 3)} \cdot ${przySile(n, a)}` } };
    }

    case 'ruraOkragla': return { punkt: '6.2.9.1(6)', zapis: { wzor: S`M_{N,Rd} = M_{pl,Rd} \left(1 - n^{1{,}7}\right)`, ...podstaw`${znaczaco(MRd, 3)} \cdot (1 - ${znaczaco(n, 4)}^{${zEC3(1.7, '6.2.9.1(6)')}})` } };
    case 'ceownik':
    case 'katownik':
    case 'pelny':
    case 'podany': return null;
    default: return p satisfies never;
  }
}

export function zapisWykladnika(p: DanePrzekrojuPreta, n: Liczba): Zapis | null {
  if (p.rodzaj === 'dwuteownik') return { wzor: S`\beta = 5 n \ge 1`, ...podstaw`${najwieksza({ wartosc: 1, zapis: zEC3(1, '6.2.9.1(6)') }, { wartosc: 5 * n.wartosc, zapis: czlon`${zEC3(5, '6.2.9.1(6)')} \cdot ${znaczaco(n, 4)}` })}` };

  if (p.rodzaj !== 'ruraProstokatna') return null;
  const najwyzej = zEC3(6, '6.2.9.1(6)');

  if (1.13 * n.wartosc ** 2 >= 1) return { wzor: S`\alpha = \beta = 6`, ...podstaw`${najwyzej}` };

  return { wzor: S`\alpha = \beta = \frac{1{,}66}{1 - 1{,}13 n^2} \le 6`, ...podstaw`\min\left(${najwyzej}; \frac{${zEC3(1.66, '6.2.9.1(6)')}}{1 - ${zEC3(1.13, '6.2.9.1(6)')} \cdot ${znaczaco(n, 4)}^2}\right)` };
}
