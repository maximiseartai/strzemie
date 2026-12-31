export const SPOCZYNEK_MS = 150;

const KLATEK_BEZ_RUCHU = 2;

export interface Zegar {
  teraz(): number;
  wNastepnejKlatce(zrob: () => void): () => void;
}

export interface ZegarSpoczynku {
  ruszyl(): void;
  stoi(): boolean;
  gdyStanie(zrob: () => void): () => void;
  zwolnij(): void;
}

const ZEGAR_EKRANU: Zegar = {
  teraz: () => performance.now(),
  wNastepnejKlatce(zrob) {
    const klatka = requestAnimationFrame(zrob);

    return () => cancelAnimationFrame(klatka);
  },
};

export function zegarSpoczynku(zegar: Zegar = ZEGAR_EKRANU): ZegarSpoczynku {
  const czekaja = new Set<() => void>();
  let ostatniRuch = Number.NEGATIVE_INFINITY;
  let klatekBezRuchu = 0;
  let stoi = true;
  let odwolajKlatke: (() => void) | null = null;

  function klatka(): void {
    klatekBezRuchu += 1;
    stoi = klatekBezRuchu >= KLATEK_BEZ_RUCHU && zegar.teraz() - ostatniRuch >= SPOCZYNEK_MS;
    odwolajKlatke = stoi ? null : zegar.wNastepnejKlatce(klatka);

    if (stoi) for (const zrob of czekaja) zrob();
  }

  return {
    ruszyl() {
      ostatniRuch = zegar.teraz();
      klatekBezRuchu = 0;
      stoi = false;
      odwolajKlatke ??= zegar.wNastepnejKlatce(klatka);
    },
    stoi: () => stoi,
    gdyStanie(zrob) {
      czekaja.add(zrob);

      return () => void czekaja.delete(zrob);
    },
    zwolnij() {
      odwolajKlatke?.();
      odwolajKlatke = null;
      czekaja.clear();
    },
  };
}
