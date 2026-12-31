export const title = 'Dokładasz ciężar, program pyta, gdzie pęknie, i pokazuje dlaczego';

const NIC = 'NIC';

const liczy = (v) => v.liczone !== NIC;

const cudza = (v) => (v.pokaz !== NIC && v.pokaz.belka !== v.belka) || (v.pekniecie !== NIC && v.pekniecie.belka !== v.belka);

const zapewnia = (v) => v.mnoznik === 'mocna' && v.belka !== 'mocna';

function zPekaniem(v) {
  if (v.pytanie) return v.pokaz === NIC ? 'Pytanie: gdzie pęknie?' : 'Pytanie obok kawałków, które zdradzają odpowiedź';

  if (cudza(v)) return liczy(v) ? 'Nowa belka się liczy, a leżą kawałki poprzedniej' : 'Na stałe kawałki poprzedniej belki';

  if (v.pokaz !== NIC) return v.pokaz.koniec ? 'Leży pęknięta, obok zdanie, dlaczego' : 'Film: belka pęka';

  return v.pekniecie === NIC ? null : 'Pęka, ale za cienka, żeby pokazać jak';
}

function bezPekania(v) {
  if (zapewnia(v)) return 'Belka pęka, a na ekranie „choć by nie pękła”';

  if (v.czekaNaRuch !== 'nie') return liczy(v) ? 'Czekasz na film' : 'Film nie przyjdzie, pytanie zostało bez odpowiedzi';

  return 'Belka cała';
}

const nazwa = (v) => (v.gest ? 'Ciągniesz obciążenie, belka cała' : zPekaniem(v) ?? bezPekania(v));

const PEKANIE = new Set(['Pytanie: gdzie pęknie?', 'Czekasz na film', 'Film: belka pęka', 'Leży pęknięta, obok zdanie, dlaczego', 'Pęka, ale za cienka, żeby pokazać jak']);

export const state = (v) => (PEKANIE.has(nazwa(v)) ? ['Belka pęka', nazwa(v)] : [nazwa(v)]);

export function group(v) {
  if (v.gest) return 'ruch ręki';

  if (v.pytanie) return 'pytanie';

  return PEKANIE.has(nazwa(v)) ? 'pęknięcie' : 'belka';
}

export const colors = { belka: 'tan', 'ruch ręki': 'blue', pytanie: 'yellow', pęknięcie: 'purple' };

const KROK = {
  Zmien: 'zmieniasz belkę', Otworz: 'otwierasz inną belkę', WrocDoTamtej: 'otwierasz inną belkę', Ciagnij: 'ciągniesz', Pusc: 'puszczasz',
  Wskaz: 'odpowiadasz', PokazOdRazu: 'odpowiadasz', Zgadnij: 'klikasz „Zgadnij, gdzie”', FilmDobiegaKonca: 'film się kończy', OgladaOdNowa: 'oglądasz jeszcze raz',
  Przejdz: 'przechodzisz do innego widoku', PrzychodziProba: 'przychodzi wynik', PrzychodziRuch: 'przychodzi film', RuchPrzerwany: 'mija 5 s bez filmu',
  AwariaObliczen: 'obliczenia się wykładają', PrzychodziNosnosc: 'przychodzi wynik',
};

export const step = (akcja) => KROK[akcja] ?? akcja;
