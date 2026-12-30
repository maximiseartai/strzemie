/** Skąd wziąć sztywność podpory: ze słupa połączonego z belką albo z belki, na której nasza leży. Wzory i przykłady: research/19, część 5. */

export interface Slup {
  /** Wymiar wzdłuż naszej belki, mm. To on hamuje obrót. */
  wzdluz: number;
  /** Wymiar w poprzek belki, mm. */
  wPoprzek: number;
  /** Wysokość słupa, m. */
  wysokosc: number;
  drugiKoniec: 'utwierdzony' | 'przegubowy';
  /** Ile takich słupów schodzi się w węźle: sam pod belką albo także nad nią. */
  ile: 1 | 2;
}

export interface Podciag {
  /** Szerokość i wysokość przekroju, mm. */
  b: number;
  h: number;
  /** Odległość między jego podporami, m. */
  rozpietosc: number;
  /** Jak daleko od jego podpory leży nasza belka, m. */
  miejsce: number;
}

/** Ta sama podpora z całego betonu i po zarysowaniu. Prawda leży między nimi, więc belkę sprawdza się przy obu. */
export interface DwieSztywnosci {
  cala: number;
  zarysowana: number;
}

/** Część sztywności, która zostaje po zarysowaniu. Przyjęcie własne, rząd wielkości z ACI 318. */
const PO_ZARYSOWANIU = { slup: 0.5, podciag: 0.4 } as const;

const momentBezwladnosci = (b: number, h: number): number => ((b / 1000) * (h / 1000) ** 3) / 12;

/** c = Σ α·E·I/h, kNm/rad. `Ecm` w MPa, jak w `Beton`. */
export function sztywnoscSlupa({ wzdluz, wPoprzek, wysokosc, drugiKoniec, ile }: Slup, Ecm: number): DwieSztywnosci {
  const alfa = drugiKoniec === 'utwierdzony' ? 4 : 3;
  const cala = (ile * alfa * Ecm * 1e3 * momentBezwladnosci(wPoprzek, wzdluz)) / wysokosc;
  return { cala, zarysowana: PO_ZARYSOWANIU.slup * cala };
}

/** k = 3·E·I·L/(a²·b²), kN/m. W środku podciągu to 48·E·I/L³. */
export function sztywnoscPodciagu({ b, h, rozpietosc: L, miejsce: a }: Podciag, Ecm: number): DwieSztywnosci {
  const cala = (3 * Ecm * 1e3 * momentBezwladnosci(b, h) * L) / (a ** 2 * (L - a) ** 2);
  return { cala, zarysowana: PO_ZARYSOWANIU.podciag * cala };
}
