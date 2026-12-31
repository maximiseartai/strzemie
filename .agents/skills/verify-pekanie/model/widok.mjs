export const title = 'Dokładasz ciężar, program pyta, gdzie pęknie, i pokazuje dlaczego';

const CALA = 'Belka cała, program ją bada albo zbadał';

const PEKANIE = {
  pytanie: 'Pytanie: gdzie pęknie?',
  czekaNaFilm: 'Stoi „Belka pęka”, film się liczy',
  bezFilmu: 'Zdanie, gdzie i dlaczego, bez filmu',
};

const nazwa = ({ zapis: z }) => (z.stan === 'film' ? (z.film.koniec ? 'Leży pęknięta, obok zdanie, dlaczego' : 'Film: belka pęka') : PEKANIE[z.stan]);

export const state = (v) => (v.gest ? ['Ciągniesz obciążenie, belka cała'] : nazwa(v) ? ['Belka pęka', nazwa(v)] : [CALA]);

export function group(v) {
  if (v.gest) return 'ruch ręki';

  if (v.zapis.stan === 'pytanie') return 'pytanie';

  return nazwa(v) ? 'pęknięcie' : 'belka';
}

export const colors = { belka: 'tan', 'ruch ręki': 'blue', pytanie: 'yellow', pęknięcie: 'purple' };

const KROK = {
  Zmien: 'zmieniasz belkę', Otworz: 'otwierasz inną belkę', WrocDoTamtej: 'otwierasz inną belkę', Ciagnij: 'ciągniesz', Pusc: 'puszczasz',
  Wskaz: 'odpowiadasz', PokazOdRazu: 'odpowiadasz', Zgadnij: 'klikasz „Zgadnij, gdzie”', FilmDobiegaKonca: 'film się kończy', OgladaOdNowa: 'oglądasz jeszcze raz',
  Przejdz: 'przechodzisz do innego widoku', PrzychodziProba: 'przychodzi wynik', PrzychodziRuch: 'przychodzi film', RuchPrzerwany: 'mija 5 s bez filmu',
  AwariaObliczen: 'obliczenia się wykładają', PrzychodziNosnosc: 'przychodzi wynik',
};

export const step = (akcja) => KROK[akcja] ?? akcja;
