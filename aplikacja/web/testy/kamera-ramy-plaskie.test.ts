import { ramaZWykresem, ramyZGrupy } from './kamera-ramy.ts';
import { sprawdzWlasnosci } from './kamera-wlasnosci.ts';

sprawdzWlasnosci({ ...ramyZGrupy('inne ramy płaskie'), ...ramaZWykresem });
