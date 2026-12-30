/** Naprężenie zredukowane: jedno naprężenie rozciągające, tak samo groźne jak σ i τ razem. Dla materiału, który ma jedną wytrzymałość f. */

/** Huber, Mises i Hencky: energia odkształcenia postaciowego. */
export const naprezenieHubera = (sigma: number, tau: number): number => Math.sqrt(sigma * sigma + 3 * tau * tau);
/** Tresca i Guest: największe naprężenie styczne. */
export const naprezenieTreski = (sigma: number, tau: number): number => Math.sqrt(sigma * sigma + 4 * tau * tau);

/** Odkształcenia przy jednym σ i τ, z prawa Hooke'a. Bez jednostki. */
export interface Odksztalcenia {
  /** Wzdłuż pręta i w poprzek. */
  epsX: number;
  epsY: number;
  /** Kąt odkształcenia postaciowego. */
  gamma: number;
}

/** @param E MPa */
export const odksztalcenia = (sigma: number, tau: number, E: number, nu: number): Odksztalcenia =>
  ({ epsX: sigma / E, epsY: (-nu * sigma) / E || 0, gamma: (2 * (1 + nu) * tau) / E });
