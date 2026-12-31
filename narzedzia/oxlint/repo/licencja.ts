const WIERSZ_LICENCJI =
  /^\s*Licencja (?:MIT|ISC|BSD-[23]-Clause|Apache-2\.0|CC0-1\.0|CC-BY-4\.0), © \d{4}(?:-\d{4})? [^,\n]{1,60}, https:\/\/\S+\s*$/u;

export function jestWierszemLicencji(tresc: string): boolean {
  return WIERSZ_LICENCJI.test(tresc);
}
