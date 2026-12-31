import { Tekst } from '../obliczenia/Tekst.tsx';
import { dlaCzytelnika } from './dla-czytelnika.ts';

export const TekstNaKartce = ({ children }: { children: string }) => <Tekst>{dlaCzytelnika(children)}</Tekst>;
