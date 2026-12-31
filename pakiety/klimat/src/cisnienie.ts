/** Ciśnienie szczytowe wiatru wg PN-EN 1991-1-4 z załącznikiem krajowym NA. */
import type { KrokRachunku } from '@strzemie/silnik';
import type { TerenWiatru } from '@strzemie/uklady';
import type { DaneHali } from './dane.ts';
import { OPIS_TERENU_WIATRU } from './tereny.ts';
import { tex } from './zapis.ts';

const NORMA = 'PN-EN 1991-1-4';

interface Teren {
  /** Tablica NA.3: c_r = r·(z/10)^nr i c_e = e·(z/10)^ne. */
  r: number;
  nr: number;
  e: number;
  ne: number;
  /** m. Niżej wiatr liczy się jak na tej wysokości. */
  zMin: number;
  /** Wymiar chropowatości, m, tablica 4.1. */
  z0: number;
}

export const TERENY: Record<TerenWiatru, Teren> = {
  0: { r: 1.3, nr: 0.11, e: 3, ne: 0.17, zMin: 1, z0: 0.003 },
  I: { r: 1.2, nr: 0.13, e: 2.8, ne: 0.19, zMin: 1, z0: 0.01 },
  II: { r: 1, nr: 0.17, e: 2.3, ne: 0.24, zMin: 2, z0: 0.05 },
  III: { r: 0.8, nr: 0.19, e: 1.9, ne: 0.26, zMin: 5, z0: 0.3 },
  IV: { r: 0.6, nr: 0.24, e: 1.5, ne: 0.29, zMin: 10, z0: 1 },
};

type Wiatr = Pick<DaneHali['wiatr'], 'strefa' | 'teren' | 'cisnienie' | 'kierunkowy' | 'wlasneQp'>;

/** v_b,0 w m/s i gęstość powietrza w kg/m³, tablica NA.1. */
export function predkoscPodstawowa(strefa: Wiatr['strefa'], A: number): { vb0: number; gestosc: number } {
  if (strefa === 2) return { vb0: 26, gestosc: 1.25 };
  const wysoko = A > 300;

  return {
    vb0: wysoko ? 22 * (1 + 0.0006 * (A - 300)) : 22,
    // W górach powietrze jest rzadsze. Załącznik liczy to tylko w strefie 3 i dopiero powyżej 300 m.
    gestosc: wysoko && strefa === 3 ? (1.25 * (20_000 - A)) / (20_000 + A) : 1.25,
  };
}

/** q_p na wysokości `ze`, kN/m². */
export function cisnienieSzczytowe({ strefa, teren, cisnienie = 'tablica', kierunkowy = 1, wlasneQp }: Wiatr, A: number, ze: number, slad?: KrokRachunku[]): number {
  if (wlasneQp !== undefined) {
    slad?.push({ symbol: 'q_p(z_e)', nazwa: 'Szczytowe ciśnienie prędkości', opis: 'Wartość własna, wpisana zamiast rachunku z załącznika.', wzor: 'q_p', podstawienie: tex(wlasneQp, 3), wynik: wlasneQp, jednostka: 'kN/m²', punkt: `${NORMA}, 4.5(1)` });

    return wlasneQp;
  }

  const { vb0, gestosc } = predkoscPodstawowa(strefa, A);
  const t = TERENY[teren];
  const vb = kierunkowy * vb0;
  const qb = (0.5 * gestosc * vb ** 2) / 1000;
  const z = Math.max(ze, t.zMin);
  const wzrost = vb0 > 22 && strefa !== 2;
  const rzadsze = gestosc !== 1.25;
  slad?.push({
    symbol: 'v_{b,0}', nazwa: 'Wiatr w tej strefie', wynik: vb0, jednostka: 'm/s', punkt: `${NORMA}, tabl. NA.1`,
    opis: `Strefa ${strefa}. ${strefa === 2 ? 'Wysokość nad poziomem morza nic tu nie zmienia.' : 'Powyżej 300 m n.p.m. wieje mocniej.'}`,
    wzor: wzrost ? String.raw`v_{b,0} = 22 \cdot [1 + 0{,}0006 \cdot (A - 300)]` : 'v_{b,0}', podstawienie: wzrost ? String.raw`22 \cdot [1 + 0{,}0006 \cdot (${tex(A, 1)} - 300)]` : tex(vb0),
  }, {
    symbol: 'v_b', nazwa: 'Bazowa prędkość wiatru', wynik: vb, jednostka: 'm/s', punkt: `${NORMA}, 4.2(2) (4.1)`,
    opis: `${kierunkowy === 1 ? 'Współczynnik kierunkowy 1, bo nie wiadomo, jak hala stoi względem stron świata.' : 'Współczynnik kierunkowy podany w danych, tabl. NA.2.'} Współczynnik sezonowy to 1.`,
    wzor: String.raw`v_b = c_{dir} \cdot c_{season} \cdot v_{b,0}`, podstawienie: String.raw`${tex(kierunkowy)} \cdot 1 \cdot ${tex(vb0)}`,
  });

  if (rzadsze) {
    slad?.push({
      symbol: String.raw`\rho`, nazwa: 'Gęstość powietrza', wynik: gestosc, jednostka: 'kg/m³', punkt: `${NORMA}, tabl. NA.1`, opis: 'W górach powietrze jest rzadsze, więc słabiej naciska.',
      wzor: String.raw`\rho = 1{,}25 \cdot \frac{20000 - A}{20000 + A}`, podstawienie: String.raw`1{,}25 \cdot \frac{20000 - ${tex(A, 1)}}{20000 + ${tex(A, 1)}}`,
    });
  }

  slad?.push({
    symbol: 'q_b', nazwa: 'Bazowe ciśnienie prędkości', wynik: qb, jednostka: 'kN/m²', punkt: `${NORMA}, 4.5(1) (4.10)`,
    opis: `Napór powietrza${rzadsze ? '' : ' o gęstości 1,25 kg/m³'}, który zatrzymał się na ścianie.`,
    wzor: String.raw`q_b = \frac{\rho \cdot v_b^2}{2 \cdot 1000}`, podstawienie: String.raw`\frac{${tex(gestosc, 3)} \cdot ${tex(vb)}^2}{2000}`,
  });
  const nisko = z > ze ? ` Niżej niż ${tex(t.zMin)} m liczy się jak na ${tex(t.zMin)} m.` : '';

  if (cisnienie === 'tablica') {
    const ce = t.e * (z / 10) ** t.ne;
    slad?.push({
      symbol: 'c_e(z_e)', nazwa: 'Współczynnik ekspozycji', wynik: ce, jednostka: '', punkt: `${NORMA}, 4.5(1), tabl. NA.3`, opis: `Teren ${teren}. ${OPIS_TERENU_WIATRU[teren]}${nisko}`,
      wzor: String.raw`c_e = ${tex(t.e)} \cdot \left(\frac{z}{10}\right)^{${tex(t.ne)}}`, podstawienie: String.raw`${tex(t.e)} \cdot \left(\frac{${tex(z)}}{10}\right)^{${tex(t.ne)}}`,
    }, {
      symbol: 'q_p(z_e)', nazwa: 'Szczytowe ciśnienie prędkości', wynik: ce * qb, jednostka: 'kN/m²', punkt: `${NORMA}, 4.5(1) (4.9)`, opis: 'Najmocniejszy poryw na wysokości odniesienia.',
      wzor: String.raw`q_p = c_e \cdot q_b`, podstawienie: String.raw`${tex(ce, 3)} \cdot ${tex(qb, 3)}`,
    });

    return ce * qb;
  }

  const cr = t.r * (z / 10) ** t.nr;
  const vm = cr * vb;
  const Iv = 1 / Math.log(z / t.z0);
  const qp = ((1 + 7 * Iv) * 0.5 * gestosc * vm ** 2) / 1000;
  slad?.push({
    symbol: 'c_r(z_e)', nazwa: 'Współczynnik chropowatości', wynik: cr, jednostka: '', punkt: `${NORMA}, 4.3.2(1), tabl. NA.3`, opis: `Teren ${teren}. ${OPIS_TERENU_WIATRU[teren]}${nisko}`,
    wzor: String.raw`c_r = ${tex(t.r)} \cdot \left(\frac{z}{10}\right)^{${tex(t.nr)}}`, podstawienie: String.raw`${tex(t.r)} \cdot \left(\frac{${tex(z)}}{10}\right)^{${tex(t.nr)}}`,
  }, {
    symbol: 'v_m(z_e)', nazwa: 'Średnia prędkość wiatru', wynik: vm, jednostka: 'm/s', punkt: `${NORMA}, 4.3.1(1) (4.3)`, opis: 'Teren bez wzgórz i skarp, więc współczynnik rzeźby terenu to 1.',
    wzor: String.raw`v_m = c_r \cdot c_o \cdot v_b`, podstawienie: String.raw`${tex(cr, 3)} \cdot 1 \cdot ${tex(vb)}`,
  }, {
    symbol: 'I_v(z_e)', nazwa: 'Intensywność turbulencji', wynik: Iv, jednostka: '', punkt: `${NORMA}, 4.4(1) (4.7)`, opis: 'Jak bardzo wiatr jest porywisty.',
    wzor: String.raw`I_v = \frac{1}{\ln(z / z_0)}`, podstawienie: String.raw`\frac{1}{\ln(${tex(z)} / ${tex(t.z0, 3)})}`,
  }, {
    symbol: 'q_p(z_e)', nazwa: 'Szczytowe ciśnienie prędkości', wynik: qp, jednostka: 'kN/m²', punkt: `${NORMA}, 4.5(1) (4.8)`, opis: 'Najmocniejszy poryw na wysokości odniesienia.',
    wzor: String.raw`q_p = [1 + 7 \cdot I_v] \cdot \frac{\rho \cdot v_m^2}{2 \cdot 1000}`, podstawienie: String.raw`[1 + 7 \cdot ${tex(Iv, 3)}] \cdot \frac{${tex(gestosc, 3)} \cdot ${tex(vm)}^2}{2000}`,
  });

  return qp;
}
