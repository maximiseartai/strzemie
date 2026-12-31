export const title = 'Otwieram belkę ze stropu, zmieniam ją, wracam i cofam';

const SZKODY = {
  'kilka naraz': 'Strop bez obu zmian belki naraz',
  'bez ponowienia': 'Strop, cofniętej zmiany nie da się ponowić',
};

const naStropie = ({ dok, wzor }) => {
  if (!dok.przed[1]) return dok.po[1] ? 'Strop bez pracy w belce, można ponowić' : 'Strop bez zmian';
  return Object.values(wzor.przed).some(({ ile }) => ile > 1) ? 'Strop, dwie zmiany belki jako jeden krok' : 'Strop, zmiana belki jako jeden krok';
};

const wBelce = ({ el }) => {
  const zmiany = Object.keys(el.przed).length;
  if (zmiany === 0) return el.po[1] ? 'Belka otwarta, wszystko cofnięte' : 'Belka otwarta, bez zmian';
  return zmiany === 1 ? (el.po[1] ? 'Belka, jedna z dwóch zmian cofnięta' : 'Belka, jedna zmiana') : 'Belka, dwie zmiany';
};

export const state = (v) => SZKODY[v.szkoda.co] ?? (v.el.jest ? wBelce(v) : naStropie(v));

export const group = ({ el, szkoda }) => (SZKODY[szkoda.co] ? 'Strata' : el.jest ? 'Belka' : 'Strop');

export const colors = { Belka: 'teal', Strop: 'blue', Strata: 'orange' };

const SLOWA = {
  Zmieniasz: 'zmieniasz',
  OtwieraszElement: 'otwierasz belkę',
  WracaszZElementu: 'wracasz',
  Cofasz: 'cofasz',
  Ponawiasz: 'ponawiasz',
};

export const step = (akcja) => SLOWA[akcja];
