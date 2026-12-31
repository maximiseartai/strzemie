export interface Pole {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface Napis {
  readonly pole: Pole;
  readonly waga: 'staly' | 'liczba' | 'nazwa';
}

type Przesuniecie = readonly [dx: number, dy: number];

const BEZ_ZMIAN: Przesuniecie = [0, 0];

const ODLEGLOSCI_PX = [8, 14, 20, 28, 36, 48, 60];

const KIERUNKI = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

const PROBY: readonly Przesuniecie[] = [BEZ_ZMIAN, ...ODLEGLOSCI_PX.flatMap((r) => KIERUNKI.map((kat): Przesuniecie => [Math.round(r * Math.sin(kat)), Math.round(-r * Math.cos(kat))]))];

const ODSTEP_PX = 2;

const przesun = ({ x0, x1, y0, y1 }: Pole, [dx, dy]: Przesuniecie): Pole => ({ x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy });

const zachodza = (a: Pole, b: Pole): boolean => a.x0 < b.x1 + ODSTEP_PX && b.x0 < a.x1 + ODSTEP_PX && a.y0 < b.y1 && b.y0 < a.y1;

const wSrodku = (a: Pole, calosc: Pole): boolean => a.x0 >= calosc.x0 && a.x1 <= calosc.x1 && a.y0 >= calosc.y0 && a.y1 <= calosc.y1;

export function miejscaNapisow(napisy: readonly Napis[], zajete: readonly Pole[], calosc: Pole): ReadonlyMap<Napis, Przesuniecie | 'ukryty'> {
  const pola = [...zajete, ...napisy.flatMap(({ pole, waga }) => (waga === 'staly' ? [pole] : []))];
  const miejsca = new Map<Napis, Przesuniecie | 'ukryty'>();

  for (const waga of ['liczba', 'nazwa'] as const) {
    for (const napis of napisy.filter((n) => n.waga === waga)) {
      const wolne = PROBY.find((proba) => {
        const pole = przesun(napis.pole, proba);

        return !pola.some((p) => zachodza(p, pole)) && (proba === BEZ_ZMIAN || wSrodku(pole, calosc));
      });

      const miejsce = wolne ?? (waga === 'liczba' ? BEZ_ZMIAN : 'ukryty');
      miejsca.set(napis, miejsce);

      if (miejsce !== 'ukryty') pola.push(przesun(napis.pole, miejsce));
    }
  }

  return miejsca;
}

const PUSTE_NAD_I_POD_CYFRAMI = 0.2;

function poleNapisu(tekst: SVGTextElement): Pole {
  const { left, right, top, bottom, height } = tekst.getBoundingClientRect();
  const puste = height * PUSTE_NAD_I_POD_CYFRAMI;

  return { x0: left, x1: right, y0: top + puste, y1: bottom - puste };
}

const poleElementu = (element: Element): Pole => {
  const { left, right, top, bottom } = element.getBoundingClientRect();

  return { x0: left, x1: right, y0: top, y1: bottom };
};

function wagaNapisu(tekst: SVGTextElement): Napis['waga'] {
  if (tekst.closest('[role="slider"], [role="button"], [data-uchwyt]')) return 'staly';

  return /\d/.test(tekst.textContent) ? 'liczba' : 'nazwa';
}

function odsunKarte(karta: HTMLElement, napisy: readonly Napis[], calosc: Pole): Pole {
  const pole = poleElementu(karta);
  const styl = getComputedStyle(karta);
  const [x, y] = [calosc.x0 + parseFloat(styl.getPropertyValue('--x')), calosc.y0 + parseFloat(styl.getPropertyValue('--y'))];
  const [naDrugaStrone, nadPunkt] = [2 * x - pole.x0 - pole.x1, 2 * y - pole.y0 - pole.y1];
  const strony = ([BEZ_ZMIAN, [0, nadPunkt], [naDrugaStrone, 0], [naDrugaStrone, nadPunkt]] as const).map((proba) => ({ proba, gdzie: przesun(pole, proba) }));
  const zasloni = (gdzie: Pole): number => napisy.filter((n) => zachodza(n.pole, gdzie)).length;
  const wOknie = strony.filter(({ proba, gdzie }) => proba === BEZ_ZMIAN || wSrodku(gdzie, calosc));
  const najlepsza = wOknie.reduce((a, b) => (zasloni(b.gdzie) < zasloni(a.gdzie) ? b : a));
  karta.style.translate = `${najlepsza.proba[0]}px ${najlepsza.proba[1]}px`;

  return najlepsza.gdzie;
}

const jestPrzezroczyste = (wypelnienie: string): boolean => wypelnienie === 'none' || wypelnienie === 'transparent' || wypelnienie.endsWith(', 0)');

const kolkaPrzyciskow = (ramka: HTMLElement): Pole[] => [...ramka.querySelectorAll(':scope > svg :is([role="button"], [role="slider"], [data-uchwyt]) circle')]
  .flatMap((kolko) => (jestPrzezroczyste(getComputedStyle(kolko).fill) ? [] : [poleElementu(kolko)]));

export const rozsunWRamce = ({ current }: { readonly current: HTMLElement | null }): void => {
  if (current) rozsunNapisy(current);
};

export function rozsunNapisy(ramka: HTMLElement): void {
  const teksty = [...ramka.querySelectorAll<SVGTextElement>(':scope > svg text')];
  const karty = [...ramka.querySelectorAll<HTMLElement>('[data-karta]')];

  for (const { style } of [...teksty, ...karty]) {
    style.translate = '';
    style.visibility = '';
  }

  const calosc = poleElementu(ramka);
  const opisane = teksty.map((tekst) => ({ tekst, napis: { pole: poleNapisu(tekst), waga: wagaNapisu(tekst) } satisfies Napis }));
  const napisy = opisane.map(({ napis }) => napis);
  const zajete = [...kolkaPrzyciskow(ramka), ...karty.map((karta) => odsunKarte(karta, napisy, calosc))];
  const miejsca = miejscaNapisow(napisy, zajete, calosc);

  for (const { tekst, napis } of opisane) {
    const miejsce = miejsca.get(napis);

    if (miejsce === 'ukryty') tekst.style.visibility = 'hidden';
    else if (miejsce && miejsce !== BEZ_ZMIAN) tekst.style.translate = `${miejsce[0]}px ${miejsce[1]}px`;
  }
}
