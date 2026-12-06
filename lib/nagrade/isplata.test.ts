import { describe, expect, it } from "vitest";
import { dodijeliNagrade, type Natjecatelj, type NovcanaNagrada } from "./dodjela";
import {
  bodoviZaObrazac,
  imeZaObrazac,
  kljucDodjele,
  NASLOV_GLAVNE,
  NASLOV_POSEBNE,
  slozObrazac,
  zadaniNacin,
} from "./isplata";

function igrac(mjesto: number, ime: string, extra: Partial<Natjecatelj> = {}): Natjecatelj {
  return { mjesto, ime, godiste: 1990, spol: "M", rejting: 2000, clan: false, ...extra };
}

function nagrada(n: Partial<NovcanaNagrada> & { id: string; iznos: number }): NovcanaNagrada {
  return { naziv: n.id, posebna: false, redoslijed: 0, broj: 1, ...n };
}

describe("zadaniNacin", () => {
  it("igrači iz EU — bankovni prijenos", () => {
    for (const fed of ["CRO", "SLO", "GER", "NED", "POR", "AUT"]) {
      expect(zadaniNacin(fed)).toBe("B");
    }
  });

  it("igrači izvan EU — gotovina", () => {
    for (const fed of ["BIH", "MNE", "SRB", "UKR", "SUI", "ENG"]) {
      expect(zadaniNacin(fed)).toBe("C");
    }
  });

  it("bez zapisane federacije — gotovina", () => {
    expect(zadaniNacin(undefined)).toBe("C");
    expect(zadaniNacin("")).toBe("C");
  });

  it("velika i mala slova nisu bitna", () => {
    expect(zadaniNacin(" cro ")).toBe("B");
  });
});

describe("oblik za obrazac", () => {
  it("ime bez zareza", () => {
    expect(imeZaObrazac("Šarić, Kristina")).toBe("Šarić Kristina");
    expect(imeZaObrazac("Mihaljević, Karlo V")).toBe("Mihaljević Karlo V");
    expect(imeZaObrazac("Bez Zareza")).toBe("Bez Zareza");
  });

  it("pola boda kao ½", () => {
    expect(bodoviZaObrazac("7,5")).toBe("7½");
    expect(bodoviZaObrazac("7.5")).toBe("7½");
    expect(bodoviZaObrazac("0,5")).toBe("½");
    expect(bodoviZaObrazac("6")).toBe("6");
    expect(bodoviZaObrazac("6,0")).toBe("6");
    expect(bodoviZaObrazac(undefined)).toBe("");
  });
});

describe("slozObrazac", () => {
  const poredak = [
    igrac(1, "Mušović, Armin", { federacija: "MNE", bodovi: "7,5" }),
    igrac(2, "Grgantov, Marin", { federacija: "CRO", bodovi: "7,5" }),
    igrac(3, "Perak, Ana", { federacija: "CRO", bodovi: "4", spol: "F" }),
    igrac(4, "Račević, Matea", { federacija: "CRO", bodovi: "3,5", spol: "F" }),
    igrac(5, "Omerović, Damir", { federacija: "BIH", bodovi: "5,5" }),
  ];
  const nagrade = [
    nagrada({ id: "1", naziv: "1. mjesto", iznos: 300 }),
    nagrada({ id: "2", naziv: "2. mjesto", iznos: 250 }),
    nagrada({ id: "u16", naziv: "Najuspješniji igrač U16 / Best U16 player", iznos: 60, posebna: true, redoslijed: 5 }),
    nagrada({ id: "z", naziv: "Najuspješnija igračica / Best female player", iznos: 60, posebna: true, redoslijed: 2, broj: 2, gender: "F" }),
    nagrada({ id: "prazna", naziv: "Nitko", iznos: 10, posebna: true, redoslijed: 9, federacije: ["UKR"] }),
  ];
  const dodjele = dodijeliNagrade(poredak, nagrade);

  it("glavne nagrade na prvom listu, posebne na drugom", () => {
    const listovi = slozObrazac(dodjele, nagrade, poredak);
    expect(listovi.map((l) => l.naslov)).toEqual([NASLOV_GLAVNE, NASLOV_POSEBNE]);
    expect(listovi[0]!.odjeljci[0]!.redci.map((r) => r.ime)).toEqual([
      "Mušović Armin",
      "Grgantov Marin",
    ]);
  });

  it("posebne nagrade idu objavljenim redom, svaka u svojoj tablici", () => {
    const posebne = slozObrazac(dodjele, nagrade, poredak)[1]!;
    expect(posebne.odjeljci.map((o) => o.naslov)).toEqual([
      "NAJUSPJEŠNIJA IGRAČICA / BEST FEMALE PLAYER",
      "NAJUSPJEŠNIJI IGRAČ U16 / BEST U16 PLAYER",
    ]);
    expect(posebne.odjeljci[0]!.redci.map((r) => [r.redniBroj, r.ime])).toEqual([
      [1, "Perak Ana"],
      [2, "Račević Matea"],
    ]);
  });

  it("nedodijeljena nagrada ne ide na obrazac", () => {
    const naslovi = slozObrazac(dodjele, nagrade, poredak).flatMap((l) =>
      l.odjeljci.map((o) => o.naslov)
    );
    expect(naslovi).not.toContain("NITKO");
  });

  it("redak nosi FED, bodove i način isplate po pravilu EU", () => {
    const [glavne, posebne] = slozObrazac(dodjele, nagrade, poredak);
    expect(glavne!.odjeljci[0]!.redci[0]).toMatchObject({
      mjesto: 1,
      federacija: "MNE",
      bodovi: "7½",
      iznos: 300,
      nacin: "C",
    });
    expect(glavne!.odjeljci[0]!.redci[1]!.nacin).toBe("B");
    expect(posebne!.odjeljci[1]!.redci[0]!.nacin).toBe("C"); // BIH
  });

  it("zbrojevi po načinu isplate", () => {
    const [glavne, posebne] = slozObrazac(dodjele, nagrade, poredak);
    expect(glavne).toMatchObject({ ukupno: 550, ukupnoB: 250, ukupnoC: 300 });
    expect(posebne).toMatchObject({ ukupno: 180, ukupnoB: 120, ukupnoC: 60 });
  });

  it("ručno promijenjen način ima prednost pred pravilom", () => {
    const prva = dodjele.find((d) => d.nagradaId === "1")!;
    const [glavne] = slozObrazac(
      dodjele,
      nagrade,
      poredak,
      new Map([[kljucDodjele(prva), "B" as const]])
    );
    expect(glavne!.odjeljci[0]!.redci[0]!.nacin).toBe("B");
    expect(glavne).toMatchObject({ ukupnoB: 550, ukupnoC: 0 });
  });

  it("bez dodijeljenih nagrada nema ni listova", () => {
    expect(slozObrazac([], nagrade, poredak)).toEqual([]);
  });
});
