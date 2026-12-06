/**
 * Isplatni obrazac — od raspodjele do listova koje igrači potpisuju.
 *
 * Obrazac prati onaj koji Klub već koristi na Open Dubrovniku: glavne
 * nagrade u jednoj tablici, svaka posebna nagrada u svojoj, a uz svaki
 * redak način isplate. Ovdje su samo podaci i pravila; izgled je u
 * app/alati/nagrade/obrazac.tsx.
 */

import type { Dodjela, Natjecatelj, NovcanaNagrada } from "./dodjela";

export type NacinIsplate = "B" | "C";

/**
 * Države članice EU, troslovnim FIDE oznakama — onako kako ih piše
 * stupac FED u izvozu. FIDE-ove oznake nisu ISO: Njemačka je GER,
 * Nizozemska NED, Slovenija SLO, Portugal POR.
 */
export const FEDERACIJE_EU: ReadonlySet<string> = new Set([
  "AUT", "BEL", "BUL", "CRO", "CYP", "CZE", "DEN", "EST", "FIN",
  "FRA", "GER", "GRE", "HUN", "IRL", "ITA", "LAT", "LTU", "LUX",
  "MLT", "NED", "POL", "POR", "ROU", "SVK", "SLO", "ESP", "SWE",
]);

/**
 * Igračima iz EU nagrada se isplaćuje bankovnim prijenosom (B), ostalima
 * u gotovini (C).
 *
 * Igrač bez zapisane federacije dobiva C: za bankovni prijenos treba
 * podatak koji ne znamo, a gotovinu se uvijek može isplatiti. Organizator
 * to u alatu može promijeniti za svaki redak.
 */
export function zadaniNacin(federacija: string | undefined): NacinIsplate {
  const fed = federacija?.trim().toUpperCase();
  return fed && FEDERACIJE_EU.has(fed) ? "B" : "C";
}

/** „Šarić, Kristina" → „Šarić Kristina", kako stoji na obrascu. */
export function imeZaObrazac(ime: string): string {
  return ime.replace(/\s*,\s*/, " ").replace(/\s+/g, " ").trim();
}

/** „7,5" → „7½", „6,0" → „6", „0,5" → „½". Ostalo ostaje kako jest. */
export function bodoviZaObrazac(bodovi: string | undefined): string {
  if (!bodovi) return "";
  const v = bodovi.trim();
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(v);
  if (!m) return v;
  const cijeli = m[1]!;
  const decimale = m[2] ?? "";
  if (/^0*$/.test(decimale)) return cijeli;
  if (/^50*$/.test(decimale)) return cijeli === "0" ? "½" : `${cijeli}½`;
  return v;
}

export interface RedakObrasca {
  /** Redni broj unutar svoje tablice: 1, 2, 3… */
  redniBroj: number;
  /** Mjesto u konačnom poretku. */
  mjesto: number;
  ime: string;
  federacija: string;
  bodovi: string;
  iznos: number;
  nacin: NacinIsplate;
}

export interface OdjeljakObrasca {
  /** Naslov tablice; za glavne nagrade prazan, jer ih nosi naslov lista. */
  naslov: string;
  redci: RedakObrasca[];
}

export interface ListObrasca {
  naslov: string;
  odjeljci: OdjeljakObrasca[];
  ukupno: number;
  ukupnoB: number;
  ukupnoC: number;
}

export const NASLOV_GLAVNE = "GLAVNE NAGRADE / MAIN PRIZES";
export const NASLOV_POSEBNE = "POSEBNE NAGRADE / SPECIAL PRIZES";

/** Ključ retka raspodjele — po njemu se pamti ručno promijenjen način. */
export function kljucDodjele(d: Pick<Dodjela, "nagradaId" | "primjerak">): string {
  return `${d.nagradaId}#${d.primjerak}`;
}

/**
 * Složi listove obrasca: prvi s glavnim nagradama, drugi s posebnima.
 *
 * - Na obrazac idu samo dodijeljene nagrade; nedodijeljena se ne potpisuje.
 * - Posebne nagrade idu redom kojim su objavljene (redoslijed redaka u
 *   tablici nagrada), a ne redom obrade — tako ih čita i raspis.
 * - Glavne nagrade idu po mjestu u poretku.
 * - List bez ijedne dodijeljene nagrade se izostavlja.
 */
export function slozObrazac(
  dodjele: Dodjela[],
  nagrade: NovcanaNagrada[],
  natjecatelji: Natjecatelj[],
  nacini: ReadonlyMap<string, NacinIsplate> = new Map()
): ListObrasca[] {
  const poMjestu = new Map(natjecatelji.map((n) => [n.mjesto, n]));
  const nagradaPoId = new Map(nagrade.map((n) => [n.id, n]));

  const uRedak = (d: Dodjela, redniBroj: number): RedakObrasca => {
    const igrac = d.mjesto != null ? poMjestu.get(d.mjesto) : undefined;
    return {
      redniBroj,
      mjesto: d.mjesto ?? 0,
      ime: imeZaObrazac(d.ime ?? ""),
      federacija: igrac?.federacija ?? "",
      bodovi: bodoviZaObrazac(igrac?.bodovi),
      iznos: d.iznos,
      nacin: nacini.get(kljucDodjele(d)) ?? zadaniNacin(igrac?.federacija),
    };
  };

  const dodijeljene = dodjele.filter((d) => d.ime && d.mjesto != null);

  const glavne = dodijeljene
    .filter((d) => nagradaPoId.get(d.nagradaId)?.posebna === false)
    .sort((a, b) => a.mjesto! - b.mjesto!)
    .map((d, i) => uRedak(d, i + 1));

  const posebneNagrade = nagrade
    .filter((n) => n.posebna)
    .sort((a, b) => a.redoslijed - b.redoslijed);
  const posebniOdjeljci: OdjeljakObrasca[] = posebneNagrade
    .map((n) => ({
      naslov: n.naziv.toUpperCase(),
      redci: dodijeljene
        .filter((d) => d.nagradaId === n.id)
        .sort((a, b) => a.primjerak - b.primjerak)
        .map((d, i) => uRedak(d, i + 1)),
    }))
    .filter((o) => o.redci.length > 0);

  const list = (naslov: string, odjeljci: OdjeljakObrasca[]): ListObrasca => {
    const svi = odjeljci.flatMap((o) => o.redci);
    const zbroj = (nacin?: NacinIsplate) =>
      svi.filter((r) => !nacin || r.nacin === nacin).reduce((s, r) => s + r.iznos, 0);
    return { naslov, odjeljci, ukupno: zbroj(), ukupnoB: zbroj("B"), ukupnoC: zbroj("C") };
  };

  const listovi: ListObrasca[] = [];
  if (glavne.length > 0) listovi.push(list(NASLOV_GLAVNE, [{ naslov: "", redci: glavne }]));
  if (posebniOdjeljci.length > 0) listovi.push(list(NASLOV_POSEBNE, posebniOdjeljci));
  return listovi;
}
