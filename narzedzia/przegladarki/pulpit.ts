import { zajmijPrzegladarki } from './zamek.ts';

export default function tylkoZamek(): () => void {
  return zajmijPrzegladarki();
}
