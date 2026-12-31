import type { Czynnik, MiejsceObciazenia, TabelaObciazen, WierszObciazenia } from '@strzemie/strop';
import { zapis, zJednostka } from '../format.ts';
import { Kawalki } from '../notka/Strony.tsx';
import notka from '../notka/notka.module.css';
import { kategoria, nazwaZrodla, skadSila, type OpisStropu, type PozycjaOpisu } from './tresc.ts';

const najwyzej = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const calkowity = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });

const zapisCzynnika = ({ wartosc, jednostka }: Czynnik): string => {
  const liczba = jednostka === 'm' || jednostka === 'm²' ? najwyzej.format(wartosc) : jednostka === 'kN/m³' ? calkowity.format(wartosc) : zapis(wartosc, 2);
  return `${liczba}\u202f${jednostka}`;
};
const zapisDzialania = ({ czynniki }: WierszObciazenia): string => czynniki.map(zapisCzynnika).join(' · ');
const zapisGammy = (g: number): string => zapis(g, Math.abs(g * 100 - Math.round(g * 100)) < 1e-6 ? 2 : 4);

const miejsce = (m: MiejsceObciazenia): string => {
  switch (m.rodzaj) {
    case 'calosc': return 'Na całej długości';
    case 'odcinek': return `Od ${zapis(m.od, 2)} do ${zJednostka(m.do, 'polozenie')}`;
    case 'punkty': return `Siła w x = ${m.x.map((x) => zapis(x, 2)).join(' i ')}\u202fm`;
    case 'podstawaSlupa': return 'W podstawie słupa';
    case 'spodStopy': return 'W spodzie stopy';
    default: return m satisfies never;
  }
};

export function ZebranieObciazen({ o, p }: { o: OpisStropu; p: PozycjaOpisu }) {
  const { tabele } = p.zebrane;
  if (tabele.length === 0) return <Kawalki><p>Tego elementu nic nie obciąża.</p></Kawalki>;
  return <Kawalki>{tabele.map((t, i) => <Tabela key={i} o={o} p={p} t={t} sama={tabele.length === 1} pierwszaZbiera={i === tabele.findIndex((q) => q.wiersze.some((w) => w.zbieranie !== null))} />)}</Kawalki>;
}

function Tabela({ o, p, t, sama, pierwszaZbiera }: { o: OpisStropu; p: PozycjaOpisu; t: TabelaObciazen; sama: boolean; pierwszaZbiera: boolean }) {
  const { razem } = t;
  const obie = razem.stale !== 0 && razem.zmienne !== 0;
  const obliczeniowe = (stale: boolean) => t.wiersze.filter((w) => (w.dzialanie === 'G') === stale).reduce((s, w) => s + w.obliczeniowe, 0);
  return (
    <div>
      {sama && t.miejsce.rodzaj === 'calosc' ? null : <h3>{miejsce(t.miejsce)}</h3>}
      <table className={notka.tabela} data-obciazenia="">
        <thead>
          <tr><th scope="col">Lp.</th><th scope="col" className={notka.doLewej}>Obciążenie</th><th scope="col">Działanie</th><th scope="col">Charakterystyczne, {t.jednostka}</th><th scope="col">γ</th><th scope="col">Obliczeniowe, {t.jednostka}</th></tr>
        </thead>
        <tbody>
          {t.wiersze.map((w, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <th scope="row" className={notka.doLewej}>{w.zPozycji ? `${nazwaZrodla(o, w.zPozycji)}, ${kategoria(w.dzialanie)}` : w.nazwa}{w.zPozycji ? <small>{skadSila(o, w.zPozycji)}</small> : null}</th>
              <td>{zapisDzialania(w)}</td><td>{zapis(w.charakterystyczne, 2)}</td><td>{zapisGammy(w.gamma)}</td><td>{zapis(w.obliczeniowe, 2)}</td>
            </tr>
          ))}
          {obie ? (['stale', 'zmienne'] as const).map((k) => (
            <tr key={k}><td /><th scope="row" className={notka.doLewej} colSpan={2}>{k === 'stale' ? 'Razem stałe' : 'Razem zmienne'}</th><td>{zapis(razem[k], 2)}</td><td /><td>{zapis(obliczeniowe(k === 'stale'), 2)}</td></tr>
          )) : null}
          <tr><td /><th scope="row" className={notka.doLewej} colSpan={2}><b>Razem</b></th><td><b>{zapis(razem.charakterystyczne, 2)}</b></td><td /><td><b>{zapis(razem.obliczeniowe, 2)}</b></td></tr>
        </tbody>
      </table>
      <p className={notka.dopisek}>{[pierwszaZbiera ? zdanieZbierania(o, p, t) : '', zdanieKombinacji(t)].filter(Boolean).join(' ')}</p>
    </div>
  );
}

function zdanieZbierania(o: OpisStropu, p: PozycjaOpisu, { wiersze }: TabelaObciazen): string {
  const zbierane = wiersze.filter((w) => w.zbieranie !== null);
  const [pierwszy] = zbierane;
  if (!pierwszy) return '';
  const { zReakcji, zPolowPrzesel } = pierwszy.zbieranie!;
  const co = pierwszy.czynniki[0]!.jednostka === 'kN/m²' ? 'pasma płyty' : 'belki';
  const polowy = `${najwyzej.format(zPolowPrzesel)}\u202fm`;
  if (zbierane.every((w) => Math.abs(w.zbieranie!.zReakcji - zPolowPrzesel) < 5e-4)) return `Na podporę idzie ${polowy} ${co}: po połowie przęsła z każdej strony.`;
  const zmienne = zbierane.find((w) => w.dzialanie !== 'G');
  const skad = `reakcja w poz. ${o.pozycje.find((q) => q.element.id === pierwszy.zPozycji!.element)!.nr} podzielona przez jej obciążenie`;
  return `Długość w działaniu to ${skad}. ${p.nazwa} podpiera ${najwyzej.format(zReakcji)}\u202fm ${co}${zmienne ? `, a przy najgorszym ustawieniu obciążenia zmiennego ${najwyzej.format(zmienne.zbieranie!.zReakcji)}\u202fm` : ''}. Z połowy przęsła z każdej strony wyszłoby ${polowy}.`;
}

function zdanieKombinacji({ kombinacje: k, jednostka, razem }: TabelaObciazen): string {
  if (!k || razem.zmienne === 0) return '';
  const wieksza = k['6.10a'] >= k['6.10b'] ? '(6.10a)' : '(6.10b)';
  return `Ze wzoru (6.10a) wychodzi ${zapis(k['6.10a'], 2)}, a z (6.10b) ${zapis(k['6.10b'], 2)}\u202f${jednostka}. W tabeli stoi większa, ${wieksza}.`;
}
