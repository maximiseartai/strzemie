/**
 * Wartości, które użytkownik podał sam, a które wychodzą poza normę albo załącznik krajowy. Program liczy z nimi dalej, bo decyzja należy do
 * niego, ale mówi o każdej jednym zdaniem.
 */
import { TABELA_ODDZIALYWAN } from './dane/oddzialywania.ts';
import { wZalaczniku } from './dane/parametry-krajowe.ts';
import { GAMMA_C_Z_BADAN, PARAMETRY_PL } from './domyslne.ts';
import { NAJMOCNIEJSZY_BETON, zmierzoneFck } from './materialy.ts';
import type { Projekt } from './schemat.ts';
import { pl } from './sgn/wspolne.ts';
import type { Uwaga } from './wyniki.ts';

/** Od tej średnicy norma ma dodatkowe zasady, 8.8(1), mm. */
const GRUBY_PRET = 32;
/** Współczynnik częściowy suwnic, EN 1991-3, zał. A. Mniejszy niż dla innych obciążeń zmiennych. */
const GAMMA_SUWNICY = 1.35;

export function uwagiPozaNorma({ parametry: p, materialy, zbrojenie, obciazenia }: Projekt): Uwaga[] {
  const uwagi: Uwaga[] = [];
  const dodaj = (pole: string, tresc: string) => uwagi.push({ poziom: 'ostrzezenie', pole, tresc });
  const N = PARAMETRY_PL;

  if (materialy.betonZBadan) {
    const fck = zmierzoneFck(materialy.betonZBadan);
    if (fck > NAJMOCNIEJSZY_BETON) {
      dodaj('materialy.betonZBadan', `Podany beton ma f_ck = ${pl(fck)} MPa, a wzory normy kończą się na C90/105, czyli 90 MPa (3.1.2(2)P). Program liczy z 90 MPa. Sprawdź, czy wpisana liczba jest w megapaskalach.`);
    }
  }

  const [cotMin, cotMax] = [N.cotThetaMin, N.cotThetaMax];
  const granice = `${pl(cotMin, 1)} do ${pl(cotMax, 1)} z załącznika krajowego (${wZalaczniku('6.2.3(2)')})`;
  if (p.cotTheta !== null) {
    if (p.cotTheta < cotMin || p.cotTheta > cotMax) dodaj('parametry.cotTheta', `Narzucony cot θ = ${pl(p.cotTheta, 2)} leży poza granicami ${granice}, więc nośności na ścinanie i skręcanie nie są zgodne z normą.`);
    else if (p.cotTheta < p.cotThetaMin || p.cotTheta > p.cotThetaMax) dodaj('parametry.cotTheta', `Narzucony cot θ = ${pl(p.cotTheta, 2)} leży poza granicami ${pl(p.cotThetaMin, 2)} do ${pl(p.cotThetaMax, 2)} podanymi w założeniach, a program liczy z narzuconym.`);
  } else if (p.cotThetaMin > p.cotThetaMax) {
    dodaj('parametry.cotThetaMin', `Najmniejszy cot θ = ${pl(p.cotThetaMin, 2)} jest większy od największego, więc program bierze największy: ${pl(p.cotThetaMax, 2)}.`);
  }
  if (p.cotTheta === null && p.cotThetaMax > cotMax) dodaj('parametry.cotThetaMax', `Największy cot θ = ${pl(p.cotThetaMax, 2)} przekracza ${pl(cotMax, 1)} z załącznika krajowego (${wZalaczniku('6.2.3(2)')}), więc strzemiona mogą wyjść za słabe.`);
  if (p.cotTheta === null && p.cotThetaMin < cotMin) dodaj('parametry.cotThetaMin', `Najmniejszy cot θ = ${pl(p.cotThetaMin, 2)} jest mniejszy od ${pl(cotMin, 1)} z załącznika krajowego (${wZalaczniku('6.2.3(2)')}), więc beton przy ścinaniu może wyjść za mocny.`);

  // Dla betonu ocenionego w gotowej belce załącznik A pozwala na mniejszy współczynnik.
  const gammaC = materialy.betonZBadan ? Math.max(GAMMA_C_Z_BADAN.najmniej, GAMMA_C_Z_BADAN.mnoznik * N.gammaC) : N.gammaC;
  if (p.gammaC < gammaC - 1e-9) dodaj('parametry.gammaC', `γC = ${pl(p.gammaC, 2)} jest mniejsze niż ${pl(gammaC, 2)}, na które pozwala załącznik krajowy (2.4.2.4, tablica NA.2${materialy.betonZBadan ? ', A.2.3' : ''}), więc beton wychodzi mocniejszy, niż wolno przyjąć.`);
  if (p.gammaS < N.gammaS - 1e-9) dodaj('parametry.gammaS', `γS = ${pl(p.gammaS, 2)} jest mniejsze niż ${pl(N.gammaS, 2)} z załącznika krajowego (2.4.2.4, tablica NA.2), więc stal wychodzi mocniejsza, niż wolno przyjąć.`);
  if (p.alfaCC > N.alfaCC + 1e-9) dodaj('parametry.alfaCC', `αcc = ${pl(p.alfaCC, 2)} jest większe niż 1,0 (3.1.6(1)P), więc beton wychodzi mocniejszy, niż wolno przyjąć.`);
  if (p.alfaCT > N.alfaCT + 1e-9) dodaj('parametry.alfaCT', `αct = ${pl(p.alfaCT, 2)} jest większe niż 1,0 (3.1.6(2)P), więc przyczepność i wytrzymałość na rozciąganie wychodzą za duże.`);

  const zmienne = obciazenia.filter((o) => !['stale', 'wyjatkowe'].includes(TABELA_ODDZIALYWAN[o.dzialanie].grupa));
  const gammaQ = zmienne.length > 0 && zmienne.every((o) => TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'suwnica') ? GAMMA_SUWNICY : N.gammaQ;
  if (zmienne.length > 0 && p.gammaQ === 0) dodaj('parametry.gammaQ', 'γQ = 0, więc obciążenia zmienne w ogóle nie liczą się do nośności (EN 1990, tablica A1.2(B)).');
  else if (zmienne.length > 0 && p.gammaQ < gammaQ - 1e-9) dodaj('parametry.gammaQ', `γQ = ${pl(p.gammaQ, 2)} jest mniejsze niż ${pl(gammaQ, 2)} (EN 1990, tablica A1.2(B)), więc obciążenia zmienne liczą się za słabo.`);
  if (p.gammaGsup < N.gammaGsup - 1e-9) dodaj('parametry.gammaGsup', `Współczynnik niekorzystnych obciążeń stałych ${pl(p.gammaGsup, 2)} jest mniejszy niż ${pl(N.gammaGsup, 2)} (EN 1990, tablica A1.2(B)), więc liczą się za słabo.`);

  zbrojenie.prety.forEach((g, k) => {
    // Każda średnica raz, przy pierwszej grupie, która ją ma.
    if (g.srednica <= GRUBY_PRET || zbrojenie.prety.findIndex((q) => q.srednica === g.srednica) !== k) return;
    dodaj(`zbrojenie.prety.${k}`, `Pręty fi ${pl(g.srednica)} są grubsze niż ${GRUBY_PRET} mm, a dla takich norma wymaga dodatkowego zbrojenia przy powierzchni i w miejscach zakotwienia (8.8), czego program nie sprawdza.`);
  });
  return uwagi;
}
