import type { Okno, P2, RuchKamery } from './prawo.ts';

export type Trzyma = 'obrot' | 'przesuniecie' | 'rzecz';

export type Zmieniono = 'chwyt' | 'obrot' | 'kadr' | 'koniec';

export interface ObrazPodReka {
  readonly clientHeight: number;
  setPointerCapture(id: number): void;
  getBoundingClientRect(): { readonly left: number; readonly top: number };
}

export interface Wskaznik {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  timeStamp: number;
  type: string;
}

const PROG_RUCHU_PX = 4;

const OKNO_PREDKOSCI_MS = 80;

const NAJKROTSZY_SLAD_MS = 8;

const BEZRUCH_PRZED_PUSZCZENIEM_MS = 50;

const NA_PIKSEL_KOLKA = 0.0022;

const NA_PIKSEL_SZCZYPANIA = 0.012;

const NAJWYZEJ_NARAZ = 0.5;

const WIERSZ_PX = 16;

export class RekaKamery<O extends Okno> {
  private readonly palce = new Map<number, P2>();
  private trzyma: Trzyma | null = null;
  private ruszona = false;
  private slad: (P2 & { t: number })[] = [];
  private readonly ruch: RuchKamery<O>;
  private readonly obraz: () => ObrazPodReka;
  private readonly zmieniono: (co: Zmieniono) => void;
  private readonly jednymPalcem: () => Trzyma;

  constructor(ruch: RuchKamery<O>, obraz: () => ObrazPodReka, zmieniono: (co: Zmieniono) => void, jednymPalcem: () => Trzyma = () => 'obrot') {
    this.ruch = ruch;
    this.obraz = obraz;
    this.zmieniono = zmieniono;
    this.jednymPalcem = jednymPalcem;
  }

  get oburacz(): boolean {
    return this.palce.size > 1;
  }

  get ruszyla(): boolean {
    return this.ruszona;
  }

  trzymaj(co: Trzyma): void {
    this.trzyma = co;
  }

  przyjmie(e: Wskaznik): boolean {
    if (this.palce.has(e.pointerId)) return true;

    return this.palce.size < 2 && !(this.palce.size === 1 && e.pointerType === 'mouse');
  }

  odloz(): void {
    this.palce.clear();
    this.trzyma = null;
    this.ruszona = false;
    this.slad = [];
    this.ruch.pusc();
  }

  poloz(e: Wskaznik, trzyma: Trzyma | null): void {
    this.palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.trzyma = trzyma;

    if (trzyma === null && !this.oburacz) return;

    for (const id of this.palce.keys()) this.obraz().setPointerCapture(id);
    this.ruszona = this.oburacz;
    this.slad = [];

    if (this.oburacz) this.trzyma = this.jednymPalcem();
    this.ruch.chwyc();
    this.zmieniono('chwyt');
  }

  rusz(e: Wskaznik): boolean {
    const stary = this.palce.get(e.pointerId);

    if (!stary) return false;
    const nowy = { x: e.clientX, y: e.clientY };

    if (!this.oburacz && (this.trzyma === null || this.trzyma === 'rzecz')) {
      this.palce.set(e.pointerId, nowy);

      return false;
    }

    if (!this.ruszona && Math.hypot(nowy.x - stary.x, nowy.y - stary.y) <= PROG_RUCHU_PX) return true;
    const przed = { ...this.srodek(), rozstaw: this.rozstaw() };
    this.palce.set(e.pointerId, nowy);

    if (!this.ruszona) {
      this.ruszona = true;

      return true;
    }

    const po = this.srodek();
    this.slad = [...this.slad.filter((p) => e.timeStamp - p.t < OKNO_PREDKOSCI_MS), { ...po, t: e.timeStamp }];

    if (this.obraca()) this.ruch.obroc(po.x - przed.x, po.y - przed.y);
    else {
      this.ruch.przesun(po.x - przed.x, po.y - przed.y);

      if (przed.rozstaw > 0 && this.rozstaw() > 0) this.ruch.przybliz(this.naObrazie(po), Math.log(this.rozstaw() / przed.rozstaw));
    }

    this.zmieniono(this.obraca() ? 'obrot' : 'kadr');

    return true;
  }

  pusc(e: Wskaznik): void {
    if (!this.palce.has(e.pointerId)) return;
    const v = e.type === 'pointerup' ? this.predkosc(e.timeStamp) : undefined;
    const obrot = this.obraca();
    this.palce.delete(e.pointerId);
    this.slad = [];

    if (this.palce.size > 0) return;
    this.trzyma = null;
    this.ruch.pusc(obrot ? v : undefined, obrot ? undefined : v);
    this.zmieniono('koniec');
  }

  podlaczKolko(element: HTMLElement, wolno: () => boolean = () => true): () => void {
    const kolko = (e: WheelEvent) => {
      e.preventDefault();

      if (!wolno()) return;
      const piksele = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WIERSZ_PX : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? this.obraz().clientHeight : 1);
      const ile = -piksele * (e.ctrlKey ? NA_PIKSEL_SZCZYPANIA : NA_PIKSEL_KOLKA);

      if (ile === 0) return;
      this.ruch.kolko(this.naObrazie({ x: e.clientX, y: e.clientY }), Math.min(Math.max(ile, -NAJWYZEJ_NARAZ), NAJWYZEJ_NARAZ));
      this.zmieniono('kadr');
    };

    element.addEventListener('wheel', kolko, { passive: false });

    return () => element.removeEventListener('wheel', kolko);
  }

  private obraca(): boolean {
    return this.trzyma === 'obrot' && !this.oburacz;
  }

  private srodek(): P2 {
    const m = [...this.palce.values()];

    return { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length };
  }

  private rozstaw(): number {
    const [a, b] = [...this.palce.values()];

    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private naObrazie({ x, y }: P2): P2 {
    const r = this.obraz().getBoundingClientRect();

    return { x: x - r.left, y: y - r.top };
  }

  private predkosc(t: number): P2 | undefined {
    const [a, b] = [this.slad[0], this.slad.at(-1)];

    if (!a || !b || b.t - a.t < NAJKROTSZY_SLAD_MS || t - b.t > BEZRUCH_PRZED_PUSZCZENIEM_MS) return undefined;

    return { x: (1000 * (b.x - a.x)) / (b.t - a.t), y: (1000 * (b.y - a.y)) / (b.t - a.t) };
  }
}
