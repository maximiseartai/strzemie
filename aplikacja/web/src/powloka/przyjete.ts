/**
 * Wartości, które program przyjął sam, bo projekt ich nie podaje. Przy wyniku trzeba o nich powiedzieć, bo inna odpowiedź
 * na to samo pytanie zmieniłaby ocenę belki.
 */
import { DOMYSLNE, type Podpora, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import type { CelPola } from '../dane/cel.ts';
import { dlugoscZaLicem } from '../dane/opisy.ts';
import { zJednostka } from '../format.ts';
import { analizaProjektu } from '../stan/analiza.ts';

export interface Przyjete extends CelPola {
  tekst: string;
  /** Etykieta przycisku, który prowadzi do tego pola. */
  etykieta: string;
  /** Czy przy innej wartości przekroczony warunek mógłby być spełniony. */
  zdecydowalo: (s: Sprawdzenie, p: Projekt) => boolean;
}

export const podporaW = (p: Projekt, x: number | null): Podpora | undefined =>
  (x === null ? undefined : p.belka.podpory.find((q) => Math.abs(q.x - x) < 1e-5));

const zawsze = () => true;
const belka = (pole: string): CelPola => ({ grupa: 'belka', element: null, pole });
const wPodporze = (id: string, pole: string): CelPola => ({ grupa: 'belka', element: { rodzaj: 'podpora', id }, pole });

/** Sprawdzenia, w których liczy się wytrzymałość betonu z dnia obciążenia. */
const OD_WIEKU = /^(zginanie|scinanie|skrecanie|scinanieISkrecanie|polkaISrodnik|docisk|zakotwienie\w+|sgu-.*)$/;

/** Wszystko, co program założył w tym sprawdzeniu. Pusta lista, gdy projekt podaje każdą wartość. */
export function przyjete(s: Sprawdzenie, p: Projekt): Przyjete[] {
  const wynik: Przyjete[] = [];
  const { belka: b, srodowisko, materialy, zbrojenie, przekroj } = p;
  const podpora = podporaW(p, s.x);

  if (/^zakotwienie(WUtwierdzeniu|NaPodporze)$/.test(s.id) && podpora && podpora.zakotwienie === undefined) {
    wynik.push({
      ...wPodporze(podpora.id, 'podpora.zakotwienie'), etykieta: 'Podaj zakotwienie prętów', zdecydowalo: zawsze,
      tekst: `Długość w podporze ${podpora.id}, ${zJednostka(dlugoscZaLicem(podpora, zbrojenie.otulina), 'wymiar')}, program przyjął z jej szerokości.`,
    });
  }
  if (s.id === 'odrywanie' && podpora && podpora.kotwa === undefined) {
    wynik.push({
      ...wPodporze(podpora.id, 'podpora.kotwa'), etykieta: `Zakotwij podporę ${podpora.id}`, zdecydowalo: zawsze,
      tekst: 'Program przyjął, że podpora tylko podpiera belkę.',
    });
  }
  const katowa = przekroj.ksztalt === 'katowy';
  if ((s.id === 'smukloscBoczna' || s.id === 'statecznoscBoczna' || (s.id === 'zginanie' && katowa)) && b.stezonaZBoku === undefined && !(katowa && przekroj.usztywniony)) {
    wynik.push({ ...belka('belka.stezonaZBoku'), etykieta: 'Podaj stężenie z boku', zdecydowalo: zeStezeniem, tekst: 'Program przyjął, że nic nie trzyma belki z boku.' });
  }
  if (s.przyjete === 'belka.przyrostGraniczny') {
    wynik.push({
      ...belka('belka.przyrostGraniczny'), etykieta: 'Podaj, czy będą ścianki', zdecydowalo: zawsze,
      tekst: `Program przyjął, że na belce staną ścianki, dla których norma podaje granicę L/${DOMYSLNE.przyrostGraniczny}.`,
    });
  }
  if (s.id === 'otulina') {
    if (zbrojenie.odchylkaOtuliny === undefined) {
      wynik.push({
        grupa: 'zbrojenie', element: null, pole: 'zbrojenie.odchylkaOtuliny', etykieta: 'Zmień odchyłkę otuliny',
        zdecydowalo: ({ wartosc, granica }) => wartosc >= granica - DOMYSLNE.odchylkaOtuliny,
        tekst: `Program przyjął, że na budowie otulina może wyjść o ${zJednostka(DOMYSLNE.odchylkaOtuliny, 'wymiar')} mniejsza.`,
      });
    }
    if (srodowisko.okresUzytkowania === undefined) {
      // Dłuższy okres tylko zaostrza warunek, więc przyjęte 50 lat nigdy nie jest powodem przekroczenia.
      wynik.push({
        grupa: 'materialy', element: null, pole: 'srodowisko.okresUzytkowania', etykieta: 'Podaj okres użytkowania', zdecydowalo: () => false,
        tekst: `Program przyjął, że belka ma służyć ${DOMYSLNE.okresUzytkowania} lat.`,
      });
    }
  }
  if (materialy.cement === undefined && srodowisko.wiekObciazenia < 28 && OD_WIEKU.test(s.id)) {
    wynik.push({
      grupa: 'materialy', element: null, pole: 'materialy.cement', etykieta: 'Podaj rodzaj cementu', zdecydowalo: zSzybkimCementem,
      tekst: 'Program przyjął zwykły cement (N). Od niego zależy wytrzymałość młodego betonu.',
    });
  }
  return wynik;
}

/** Trzymana z boku belka nie przewraca się i nie ucieka w bok, ale za słaba w pionie zostaje za słaba. */
function zeStezeniem({ id }: Sprawdzenie, p: Projekt): boolean {
  const wynik = analizaProjektu({ ...p, belka: { ...p.belka, stezonaZBoku: true } });
  return wynik.ok && !wynik.analiza.sprawdzenia.some((s) => s.id === id && s.status === 'przekroczone');
}

function zSzybkimCementem({ id }: Sprawdzenie, p: Projekt): boolean {
  const wynik = analizaProjektu({ ...p, materialy: { ...p.materialy, cement: 'R' } });
  return wynik.ok && wynik.analiza.sprawdzenia.some((s) => s.id === id && s.status !== 'przekroczone');
}

/** Przyjęta wartość, od której zależy przekroczenie. null = winna jest sama belka. */
export const przyjeteZdecydowalo = (s: Sprawdzenie, p: Projekt): Przyjete | null =>
  (s.status === 'przekroczone' ? przyjete(s, p).find((q) => q.zdecydowalo(s, p)) ?? null : null);
