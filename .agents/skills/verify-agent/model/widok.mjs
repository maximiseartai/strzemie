const OKNA_NIE_MA = 'Okna już nie ma. Nic nie zmieniono';

const znaRysunek = ({ rozmowa, ekran }) => rozmowa.wersja === ekran.wersja;

const oczamiAgenta = ({ rozmowa: { slyszy, co }, okno: { skutek } }) => {
  if (co === 'usun') {
    if (slyszy === 'zrobiono') return skutek > 0 ? 'Projekt usunięty, agent to wie' : 'Projekt dalej jest na liście, a agent słyszy, że usunięto';
    if (slyszy === 'niePotwierdzono') return skutek > 0 ? 'Projekt usunięty, a agent słyszy: nic nie zrobiono' : 'Projekt został, agent słyszy: nic nie zrobiono';

    if (slyszy === 'nieWiadomo') return 'Agent nie wie, czy usunięto, więc pyta o stan';
  }

  if (slyszy === 'zrobiono') return 'Zmiana agenta jest na ekranie i agent to wie';

  if (slyszy === 'nieWiadomo') return 'Agent nie wie, czy zmiana weszła, więc pyta o stan';

  return ['konflikt', 'zajete', 'nieUsunieto'].includes(slyszy) ? 'Nic nie zmieniono. Agent wie i czyta rysunek jeszcze raz' : OKNA_NIE_MA;
};

const WOKNIE = {
  wDrodze: 'Polecenie agenta idzie do okna', czekaNaGest: 'Trzymasz element, agent czeka',
  szukaNaLiscie: 'Polecenie agenta idzie do okna', pyta: 'Okno pyta: agent chce usunąć projekt', usuwa: 'Kliknięte Usuń, trwa usuwanie',
};

export const state = (v) => {
  const { rozmowa, okno, ekran } = v;

  if (rozmowa.stan === 'mysli') return okno.polaczenie === 'jest' ? (ekran.gest ? 'Agent przeczytał rysunek, a Ty trzymasz element' : znaRysunek(v) ? 'Agent przeczytał rysunek i myśli' : 'Agent myśli o rysunku sprzed Twojej zmiany') : OKNA_NIE_MA;

  if (rozmowa.stan === 'wie') {
    if (okno.krok === 'pyta') return 'Agent nie wie, czy usunięto, a uśpione okno jeszcze pyta';
    if (okno.krok === 'usuwa') return 'Agent nie wie, czy usunięto, a usuwanie trwa';

    return oczamiAgenta(v);
  }

  if (okno.krok === 'odpowiada' || okno.krok === 'brak' || rozmowa.stan !== 'czeka') return okno.skutek > 0 ? (rozmowa.co === 'usun' ? 'Projekt usunięty, odpowiedź idzie do agenta' : 'Zmiana agenta jest na ekranie, odpowiedź idzie do niego') : 'Nic się nie zmieniło, odpowiedź idzie do agenta';

  return WOKNIE[okno.krok];
};

const NA_CZAS = 'okno nie odpowiada na czas albo je zamykasz';

const INNY = 'zmieniasz rysunek albo otwierasz inny';

const RUCHY = {
  AgentZleca: (z) => (z.okno.polaczenie === 'jest' ? 'agent wysyła polecenie' : 'agent wysyła polecenie, okna nie ma'),
  PolecenieDochodzi: (z, d) => (d.okno.krok === 'czekaNaGest' ? 'okno widzi, że coś trzymasz' : d.okno.skutek > z.okno.skutek ? 'okno wykonuje polecenie' : d.okno.krok === 'szukaNaLiscie' ? 'okno szuka projektu' : 'okno odmawia, bo rysunek jest inny'),
  GestTrwaZaDlugo: () => 'trzymasz dłużej niż 2 s albo rysunek jest już inny',
  Puszczasz: (z, d) => (d.okno.skutek > z.okno.skutek ? 'puszczasz, zmiana wchodzi' : z.okno.krok === 'czekaNaGest' ? 'trzymasz dłużej niż 2 s albo rysunek jest już inny' : 'puszczasz'),
  OdpowiedzDochodzi: () => 'odpowiedź dochodzi', AgentDoczytuje: () => 'odpowiedź dochodzi', OdczytDochodzi: () => 'odpowiedź dochodzi', OdpowiedzGinie: () => 'odpowiedź ginie',
  SerwerMaDosc: (z) => (z.rozmowa.co === 'usun' ? 'mija 45 s' : NA_CZAS), ZamykaszAlboOdswiezasz: (z) => (z.rozmowa.stan === 'mysli' ? 'zamykasz okno' : z.rozmowa.co === 'usun' ? 'okno albo program znika' : NA_CZAS),
  ProgramPada: () => 'okno albo program znika', PolaczenieSieZrywa: () => 'okno albo program znika', OknoLaczySieOdNowa: () => 'okno łączy się od nowa',
  ZmieniaszCos: () => INNY, InnySieOtwiera: () => INNY, OtwieraszInny: () => INNY, Przesuwasz: () => 'przesuwasz element', Chwytasz: () => 'chwytasz element albo otwierasz pole', ZmieniaszPole: () => 'przechodzisz do następnego pola',
  ListaPrzyszla: () => 'projekt jest na liście', KlikaszUsun: (z) => (z.okno.minelo ? 'klikasz Usuń za późno, nic się nie dzieje' : 'klikasz Usuń na czas'), PytanieZnika: () => 'zamykasz pytanie albo mija czas',
  ProjektUsuniety: () => 'serwer usuwa', ProjektNieUsuniety: () => 'serwer nie przyjmuje usunięcia', Koniec: () => 'nic więcej się nie dzieje',
};

export const step = (akcja, z, d) => RUCHY[akcja]?.(z, d) ?? akcja;

export const group = ({ rozmowa, okno }) => (rozmowa.stan === 'mysli' && okno.polaczenie === 'jest' ? 'Agent myśli' : rozmowa.stan === 'mysli' ? 'Agent dostał odpowiedź' : rozmowa.stan === 'wie' ? 'Agent dostał odpowiedź' : 'Polecenie w drodze');

export const colors = { 'Agent myśli': 'blue', 'Polecenie w drodze': 'yellow', 'Agent dostał odpowiedź': 'teal' };

export const title = 'Agent pracuje na Twoim rysunku, a Ty w tym czasie też coś robisz';
