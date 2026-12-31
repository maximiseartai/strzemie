/** Przykładowe belki. Plik tworzy narzedzia/przyklady.mjs z pakiety/silnik/testy/dane/belki-przykladowe.json, nie edytuj go ręcznie. */
import type { Projekt } from '../schemat.ts';

export interface Przyklad {
  id: string;
  opis: string;
  /** Czego uczy ten przykład. */
  pokazuje: string;
  uwagi: string[];
  projekt: Projekt;
}

export const PRZYKLADY: readonly Przyklad[] = [
  {
    "id": "B1",
    "opis": "Belka wolnopodparta w budynku mieszkalnym, podpiera płytę jednokierunkową z pasma 5,0 m.",
    "pokazuje": "Podstawowe zginanie i ścinanie, różnica między 6.10 a parą 6.10a/6.10b (decyduje 6.10a).",
    "uwagi": [],
    "projekt": {
      "wersja": 1,
      "nazwa": "Podciąg stropu mieszkalnego",
      "belka": {
        "dlugosc": 6,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 300,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 6,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 300,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "prostokat",
        "b": 300,
        "h": 550
      },
      "materialy": {
        "beton": "C25/30",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 30,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 5,
            "srednica": 20,
            "odX": 0,
            "doX": 6
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 12,
            "odX": 0,
            "doX": 6
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.5,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 150
          },
          {
            "id": "s-2",
            "odX": 1.5,
            "doX": 4.5,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 300
          },
          {
            "id": "s-3",
            "odX": 4.5,
            "doX": 6,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 150
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Strop i warstwy",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 6,
          "q1": 28.94,
          "q2": 28.94,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria A i ścianki przestawne",
          "dzialanie": "A",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 6,
          "q1": 14,
          "q2": 14,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B2",
    "opis": "Nadproże nad otworem 1,50 m w ścianie 250 mm, mur nad otworem jako obciążenie trójkątne.",
    "pokazuje": "Obciążenie trójkątne i mała belka, w której decyduje zbrojenie minimalne i konstrukcyjne.",
    "uwagi": [
      "Nad otworem nie może być innych otworów ani sił skupionych."
    ],
    "projekt": {
      "wersja": 1,
      "nazwa": "Nadproże okienne",
      "belka": {
        "dlugosc": 1.7,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 200,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 1.7,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 200,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "prostokat",
        "b": 250,
        "h": 250
      },
      "materialy": {
        "beton": "C20/25",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 25,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 3,
            "srednica": 12,
            "odX": 0,
            "doX": 1.7
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 10,
            "odX": 0,
            "doX": 1.7
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.7,
            "srednica": 6,
            "ramiona": 2,
            "rozstaw": 150
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Strop",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 1.7,
          "q1": 12.505,
          "q2": 12.505,
          "mimosrod": 0
        },
        {
          "id": "G2-1",
          "nazwa": "Mur nad otworem (trójkąt)",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 0.85,
          "q1": 0,
          "q2": 5.807,
          "mimosrod": 0
        },
        {
          "id": "G2-2",
          "nazwa": "Mur nad otworem (trójkąt)",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0.85,
          "x2": 1.7,
          "q1": 5.807,
          "q2": 0,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria A",
          "dzialanie": "A",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 1.7,
          "q1": 4.5,
          "q2": 4.5,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B3",
    "opis": "Belka krawędziowa z jednostronnym wspornikiem płyty balkonu 1,5 m. Płyta nie jest zakotwiona w stropie, więc całe skręcanie przejmuje belka.",
    "pokazuje": "Skręcanie równowagi (EC2 6.3.1(1)P): T największe przy podporach, zero w środku. Strzemiona zamknięte i pręty przy bokach.",
    "uwagi": [
      "Gdy płyta balkonu przechodzi w strop, skręcanie belki jest dużo mniejsze."
    ],
    "projekt": {
      "wersja": 1,
      "nazwa": "Belka balkonowa skręcana",
      "belka": {
        "dlugosc": 4.2,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "zablokowany"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 300,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 4.2,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "zablokowany"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 300,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "prostokat",
        "b": 300,
        "h": 500
      },
      "materialy": {
        "beton": "C30/37",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC4",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 40,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 3,
            "srednica": 16,
            "odX": 0,
            "doX": 4.2
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 3,
            "srednica": 16,
            "odX": 0,
            "doX": 4.2
          },
          {
            "id": "bok-1",
            "polozenie": "bok",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 12,
            "odX": 0,
            "doX": 4.2
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.2,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 120
          },
          {
            "id": "s-2",
            "odX": 1.2,
            "doX": 3,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 150
          },
          {
            "id": "s-3",
            "odX": 3,
            "doX": 4.2,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 120
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Ściana na belce",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 4.2,
          "q1": 10.652,
          "q2": 10.652,
          "mimosrod": 0
        },
        {
          "id": "G2-1",
          "nazwa": "Płyta balkonu, warstwy, balustrada",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 4.2,
          "q1": 8.602,
          "q2": 8.602,
          "mimosrod": 952
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe balkonu",
          "dzialanie": "A",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 4.2,
          "q1": 3.75,
          "q2": 3.75,
          "mimosrod": 900
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B4",
    "opis": "Wspornik utwierdzony w słupie, podpiera płytę galerii w budynku publicznym (pasmo 4,0 m), balustrada murowana na końcu.",
    "pokazuje": "Zbrojenie główne u góry, maksimum M i V w jednym przekroju, siła skupiona na końcu.",
    "uwagi": [],
    "projekt": {
      "wersja": 1,
      "nazwa": "Wspornik galerii",
      "belka": {
        "dlugosc": 2.2,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "zablokowany"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "prostokat",
        "b": 300,
        "h": 500
      },
      "materialy": {
        "beton": "C30/37",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 30,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 16,
            "odX": 0,
            "doX": 2.2
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 4,
            "srednica": 20,
            "odX": 0,
            "doX": 2.2
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.2,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 120
          },
          {
            "id": "s-2",
            "odX": 1.2,
            "doX": 2.2,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 200
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Płyta i podłoga",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 2.2,
          "q1": 21.032,
          "q2": 21.032,
          "mimosrod": 0
        },
        {
          "id": "G2-1",
          "nazwa": "Balustrada",
          "dzialanie": "G",
          "rodzaj": "sila",
          "x": 2.2,
          "P": 3.2,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria C3",
          "dzialanie": "C",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 2.2,
          "q1": 20,
          "q2": 20,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B5",
    "opis": "Trójprzęsłowa belka garażu podziemnego 3 x 7,5 m, pasmo 5,0 m, samochody do 30 kN.",
    "pokazuje": "Obwiednia i szachownica: maksimum w przęśle i nad podporą pochodzą z różnych ułożeń obciążenia zmiennego.",
    "uwagi": [
      "Szerokość współpracującą płyty przyjęto jak dla przęsła środkowego, czyli mniejszą."
    ],
    "projekt": {
      "wersja": 1,
      "nazwa": "Belka ciągła garażu",
      "belka": {
        "dlugosc": 22.5,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 7.5,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          },
          {
            "id": "C",
            "x": 15,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          },
          {
            "id": "D",
            "x": 22.5,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "teowy",
        "bw": 400,
        "h": 650,
        "bf": 2370,
        "hf": 200,
        "polka": "gora"
      },
      "materialy": {
        "beton": "C30/37",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XD1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 45,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 3,
            "srednica": 20,
            "odX": 0,
            "doX": 22.5
          },
          {
            "id": "dol-2",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 20,
            "odX": 0,
            "doX": 6.8
          },
          {
            "id": "dol-3",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 20,
            "odX": 15.7,
            "doX": 22.5
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 20,
            "odX": 0,
            "doX": 22.5
          },
          {
            "id": "gora-2",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 5,
            "srednica": 20,
            "odX": 5.3,
            "doX": 9.7
          },
          {
            "id": "gora-3",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 5,
            "srednica": 20,
            "odX": 12.8,
            "doX": 17.2
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 2,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 175
          },
          {
            "id": "s-2",
            "odX": 2,
            "doX": 5,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 300
          },
          {
            "id": "s-3",
            "odX": 5,
            "doX": 10,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 150
          },
          {
            "id": "s-4",
            "odX": 10,
            "doX": 12.5,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 300
          },
          {
            "id": "s-5",
            "odX": 12.5,
            "doX": 17.5,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 150
          },
          {
            "id": "s-6",
            "odX": 17.5,
            "doX": 20.5,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 300
          },
          {
            "id": "s-7",
            "odX": 20.5,
            "doX": 22.5,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 175
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Płyta i warstwy",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 22.5,
          "q1": 15.775,
          "q2": 15.775,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria F",
          "dzialanie": "F",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 22.5,
          "q1": 12.5,
          "q2": 12.5,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B6",
    "opis": "Wolnopodparta belka podsuwnicowa 6,0 m, suwnica pomostowa o udźwigu 100 kN, dwa koła na belce w rozstawie 3,0 m.",
    "pokazuje": "Suwnica jeździ po belce, więc w każdym miejscu liczy się jej najgorsze ustawienie. Hamujący wózek pcha szynę w bok, a szyna leży nad belką, więc siła belkę zgina i skręca.",
    "uwagi": [
      "Naciski kół i siły w bok są założone. Wpisz wartości z karty suwnicy.",
      "Program nie liczy zmęczenia."
    ],
    "projekt": {
      "wersja": 1,
      "nazwa": "Belka pod suwnicę 10 t",
      "belka": {
        "dlugosc": 6,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 6,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 400,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "teowy",
        "bw": 300,
        "h": 700,
        "bf": 600,
        "hf": 150,
        "polka": "gora"
      },
      "materialy": {
        "beton": "C35/45",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 30,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 4,
            "srednica": 20,
            "odX": 0,
            "doX": 6
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 4,
            "srednica": 12,
            "odX": 0,
            "doX": 6
          },
          {
            "id": "bok-1",
            "polozenie": "bok",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 12,
            "odX": 0,
            "doX": 6
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 6,
            "srednica": 10,
            "ramiona": 2,
            "rozstaw": 150
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Szyna i mocowania (założenie)",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 6,
          "q1": 0.6,
          "q2": 0.6,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Suwnica, naciski kół z dynamiką",
          "dzialanie": "suwnica",
          "rodzaj": "pojazd",
          "x": 0.5,
          "osie": [
            {
              "dx": 0,
              "P": 74.3
            },
            {
              "dx": 3,
              "P": 74.3
            }
          ],
          "przejazd": true,
          "poziome": {
            "H": 3,
            "ramie": 85
          }
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.35,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B7",
    "opis": "Żebro monolityczne co 2,5 m współpracujące z płytą 150 mm, biuro z lekkimi ściankami.",
    "pokazuje": "Przekrój teowy: oś obojętna w półce, małe x, duży wpływ zarysowania na ugięcie.",
    "uwagi": [],
    "projekt": {
      "wersja": 1,
      "nazwa": "Belka teowa stropu biurowego",
      "belka": {
        "dlugosc": 7.2,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 250,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 7.2,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 250,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "teowy",
        "bw": 250,
        "h": 500,
        "bf": 2140,
        "hf": 150,
        "polka": "gora"
      },
      "materialy": {
        "beton": "C30/37",
        "stalPodluzna": "B500SP",
        "stalStrzemion": "B500SP",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 30,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 4,
            "srednica": 20,
            "odX": 0,
            "doX": 7.2
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 12,
            "odX": 0,
            "doX": 7.2
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.8,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 200
          },
          {
            "id": "s-2",
            "odX": 1.8,
            "doX": 5.4,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 300
          },
          {
            "id": "s-3",
            "odX": 5.4,
            "doX": 7.2,
            "srednica": 8,
            "ramiona": 2,
            "rozstaw": 200
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Płyta, podłoga, sufit",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 7.2,
          "q1": 5.996,
          "q2": 5.996,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria B i ścianki",
          "dzialanie": "B",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 7.2,
          "q1": 9.5,
          "q2": 9.5,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  },
  {
    "id": "B8",
    "opis": "Podciąg z lat 70. pod stropem DZ-3, beton odpowiadający C12/15, stal 34GS, strzemiona St0S. Sprawdzenie według Eurokodu przy obecnym użytkowaniu mieszkalnym.",
    "pokazuje": "Przykład celowo przekroczony na zginanie. Ta sama belka mieści się w dawnych normach, a przy qk=1,5 kN/m2 także w Eurokodzie. Wybór qk zmienia wynik.",
    "uwagi": [
      "Wytrzymałość betonu i stali istniejącej belki trzeba potwierdzić badaniem.",
      "W starych belkach część prętów bywa odgięta przy podporach. Program tego nie liczy."
    ],
    "projekt": {
      "wersja": 1,
      "nazwa": "Belka istniejąca, stal 34GS",
      "belka": {
        "dlugosc": 5.4,
        "podpory": [
          {
            "id": "A",
            "x": 0,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "zablokowany",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 250,
            "osiadanie": 0
          },
          {
            "id": "B",
            "x": 5.4,
            "wiezy": {
              "pion": "zablokowany",
              "wzdluz": "wolny",
              "obrot": "wolny"
            },
            "blokujeSkrecanie": true,
            "szerokosc": 250,
            "osiadanie": 0
          }
        ]
      },
      "przekroj": {
        "ksztalt": "prostokat",
        "b": 250,
        "h": 500
      },
      "materialy": {
        "beton": "C12/15",
        "stalPodluzna": "34GS",
        "stalStrzemion": "St0S-b",
        "kruszywo": 16,
        "ciezar": 25
      },
      "srodowisko": {
        "ekspozycja": "XC1",
        "wilgotnosc": 50,
        "wiekObciazenia": 28
      },
      "zbrojenie": {
        "otulina": 20,
        "prety": [
          {
            "id": "dol-1",
            "polozenie": "dol",
            "warstwa": 1,
            "liczba": 5,
            "srednica": 16,
            "odX": 0,
            "doX": 5.4
          },
          {
            "id": "gora-1",
            "polozenie": "gora",
            "warstwa": 1,
            "liczba": 2,
            "srednica": 10,
            "odX": 0,
            "doX": 5.4
          }
        ],
        "strzemiona": [
          {
            "id": "s-1",
            "odX": 0,
            "doX": 1.4,
            "srednica": 6,
            "ramiona": 2,
            "rozstaw": 100
          },
          {
            "id": "s-2",
            "odX": 1.4,
            "doX": 4,
            "srednica": 6,
            "ramiona": 2,
            "rozstaw": 250
          },
          {
            "id": "s-3",
            "odX": 4,
            "doX": 5.4,
            "srednica": 6,
            "ramiona": 2,
            "rozstaw": 100
          }
        ],
        "polki": null
      },
      "ciezarWlasny": true,
      "obciazenia": [
        {
          "id": "G1-1",
          "nazwa": "Strop DZ-3 i podłoga",
          "dzialanie": "G",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 5.4,
          "q1": 19.127,
          "q2": 19.127,
          "mimosrod": 0
        },
        {
          "id": "Q1-1",
          "nazwa": "Użytkowe kategoria A",
          "dzialanie": "A",
          "rodzaj": "liniowe",
          "x1": 0,
          "x2": 5.4,
          "q1": 9.2,
          "q2": 9.2,
          "mimosrod": 0
        }
      ],
      "parametry": {
        "gammaC": 1.4,
        "gammaS": 1.15,
        "alfaCC": 1,
        "alfaCT": 1,
        "cotThetaMin": 1,
        "cotThetaMax": 2,
        "cotTheta": null,
        "kombinacja": "6.10ab",
        "gammaGsup": 1.35,
        "gammaGinf": 1,
        "gammaQ": 1.5,
        "ksi": 0.85,
        "szachownica": true,
        "wMax": 0.3,
        "ugiecieGraniczne": 250
      }
    }
  }
];
