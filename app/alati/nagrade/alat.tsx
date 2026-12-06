"use client";

import { useEffect, useMemo, useState } from "react";
import { toCsv } from "@/lib/csv";
import {
  granicePoOznaci,
  PONUDENE_KATEGORIJE,
  PRAZNE_GRANICE,
} from "@/lib/nagrade/dob";
import {
  dodijeliNagrade,
  redoslijedDodjele,
  ukupanFond,
  ukupnoIsplaceno,
  ZADANO_PRAVILO,
  type NovcanaNagrada,
  type PravilaJednakosti,
} from "@/lib/nagrade/dodjela";
import { opisUvjeta } from "@/lib/nagrade/opis";
import {
  kljucDodjele,
  slozObrazac,
  zadaniNacin,
  type NacinIsplate,
} from "@/lib/nagrade/isplata";
import { IsplatniObrazac, ispisiObrazac } from "./obrazac";
import { procitajTablicu } from "@/lib/nagrade/unos";
import {
  obrisiPredlozak,
  spremiPredlozak,
  ucitajPredloske,
  type Predlosci,
} from "@/lib/nagrade/predlosci";

/** "" = bez dobnog uvjeta, "VLASTITO" = raspon se upisuje ručno. */
type DobnaKategorija = "" | "VLASTITO" | (typeof PONUDENE_KATEGORIJE)[number];

type Redak = {
  id: string;
  naziv: string;
  iznos: string;
  posebna: boolean;
  spol: "" | "M" | "F";
  dob: DobnaKategorija;
  /** Vrijede samo uz dob === "VLASTITO". */
  godisteOd: string;
  godisteDo: string;
  rejtingOd: string;
  rejtingDo: string;
  rejtingDoUkljucivo: boolean;
  /** Jedna ili više titula, odvojene zarezom. Prazno = bez uvjeta. */
  titule: string;
  /** Troslovne oznake federacija, odvojene zarezom. Prazno = bez uvjeta. */
  federacije: string;
  /** Traži li nagrada da igrač NIJE ni u jednoj od navedenih federacija. */
  federacijeOsim: boolean;
  /** Skupine iz stupca „Vrsta", odvojene zarezom. Prazno = bez uvjeta. */
  skupine: string;
  samoClanovi: boolean;
  broj: string;
};

let brojac = 0;
function noviRedak(dio: Partial<Redak> = {}): Redak {
  brojac += 1;
  return {
    id: `n${brojac}`,
    naziv: "",
    iznos: "",
    posebna: true,
    spol: "",
    dob: "",
    godisteOd: "",
    godisteDo: "",
    rejtingOd: "",
    rejtingDo: "",
    rejtingDoUkljucivo: false,
    titule: "",
    federacije: "",
    federacijeOsim: false,
    skupine: "",
    samoClanovi: false,
    broj: "1",
    ...dio,
  };
}

const POCETNI: Redak[] = [
  noviRedak({ naziv: "1. mjesto", posebna: false }),
  noviRedak({ naziv: "2. mjesto", posebna: false }),
  noviRedak({ naziv: "3. mjesto", posebna: false }),
];

const PRIMJER = [
  "Ime\tGodište\tSpol\tRejting\tČlan",
  "Končarević Dominik\t2008\tM\t1449\tDA",
  "Jančić Ana\t2011\tŽ\t1302\tDA",
].join("\n");

function eur(iznos: number): string {
  return new Intl.NumberFormat("hr-HR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(iznos);
}

export function NovcaneNagradeAlat() {
  const [tekst, setTekst] = useState("");
  const [domaciKlub, setDomaciKlub] = useState("ŠK Dubrovnik");
  const [godinaSezone, setGodinaSezone] = useState(String(new Date().getFullYear()));
  const [redci, setRedci] = useState<Redak[]>(POCETNI);
  const [pravilo, setPravilo] = useState<PravilaJednakosti>(ZADANO_PRAVILO);

  // Isplatni obrazac. Način isplate po pravilu (EU → B, ostali → C) može se
  // za pojedini redak promijeniti; promjena se pamti po nagradi i primjerku.
  const [naslovHr, setNaslovHr] = useState("");
  const [naslovEn, setNaslovEn] = useState("");
  const [datumTurnira, setDatumTurnira] = useState("");
  const [mjestoIsplate, setMjestoIsplate] = useState("Dubrovnik");
  const [isplatitelj, setIsplatitelj] = useState(
    "ŠK Dubrovnik\nLiechtensteinov put 10\n20000 Dubrovnik"
  );
  const [nacini, setNacini] = useState<Map<string, NacinIsplate>>(new Map());

  // Predlošci žive u pregledniku, pa se čitaju tek nakon prvog iscrtavanja —
  // na poslužitelju localStorage ne postoji.
  const [predlosci, setPredlosci] = useState<Predlosci<Redak>>({});
  const [odabrani, setOdabrani] = useState("");
  // localStorage ne postoji na poslužitelju, pa se predlošci čitaju tek nakon
  // montiranja. Čitanje pri prvom iscrtavanju dalo bi hydration neslaganje.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setPredlosci(ucitajPredloske<Redak>()), []);

  const naziviPredlozaka = Object.keys(predlosci).sort((a, b) =>
    a.localeCompare(b, "hr")
  );

  function ucitaj(naziv: string) {
    const predlozak = predlosci[naziv];
    if (!predlozak) return;
    setGodinaSezone(predlozak.godinaSezone);
    if (predlozak.pravilo) setPravilo(predlozak.pravilo);
    // Kroz noviRedak, da stariji predlošci dobiju polja koja tada nisu
    // postojala — npr. raspon rejtinga.
    setRedci(predlozak.redci.map((r) => noviRedak(r)));
  }

  function spremi() {
    const predlozeno = odabrani || "";
    const naziv = window.prompt("Naziv predloška:", predlozeno)?.trim();
    if (!naziv) return;
    if (predlosci[naziv] && !window.confirm(`Prebrisati predložak „${naziv}"?`)) return;
    setPredlosci(spremiPredlozak(naziv, { godinaSezone, redci, pravilo }));
    setOdabrani(naziv);
  }

  function obrisi() {
    if (!odabrani) return;
    if (!window.confirm(`Obrisati predložak „${odabrani}"?`)) return;
    setPredlosci(obrisiPredlozak<Redak>(odabrani));
    setOdabrani("");
  }

  const { natjecatelji, greske } = useMemo(
    () => procitajTablicu(tekst, { domaciKlub }),
    [tekst, domaciKlub]
  );
  const brojClanova = natjecatelji.filter((n) => n.clan).length;
  const imaStupacKluba = natjecatelji.some((n) => n.klub);

  const nagrade = useMemo<NovcanaNagrada[]>(() => {
    const G = Number(godinaSezone) || new Date().getFullYear();

    return redci
      .filter((r) => r.naziv.trim() !== "" && Number(r.iznos) > 0)
      .map((r, index) => {
        const granice =
          r.dob === "VLASTITO"
            ? {
                birthYearMin: r.godisteOd.trim() === "" ? null : Number(r.godisteOd),
                birthYearMax: r.godisteDo.trim() === "" ? null : Number(r.godisteDo),
              }
            : (granicePoOznaci(r.dob, G) ?? PRAZNE_GRANICE);

        return {
          id: r.id,
          naziv: r.naziv.trim(),
          iznos: Number(r.iznos),
          posebna: r.posebna,
          // Objavljeni redoslijed = redoslijed redaka u obrascu.
          redoslijed: index,
          broj: Math.max(1, Number(r.broj) || 1),
          oznaka: r.dob === "VLASTITO" || r.dob === "" ? null : r.dob,
          gender: r.spol === "" ? null : r.spol,
          birthYearMin: granice.birthYearMin,
          birthYearMax: granice.birthYearMax,
          ratingMin: r.rejtingOd.trim() === "" ? null : Number(r.rejtingOd),
          ratingMax: r.rejtingDo.trim() === "" ? null : Number(r.rejtingDo),
          rejtingDoUkljucivo: r.rejtingDoUkljucivo,
          titule: r.titule
            .split(/[\s,;]+/)
            .map((t) => t.trim())
            .filter((t) => t !== ""),
          federacije: r.federacije
            .split(/[\s,;]+/)
            .map((f) => f.trim().toUpperCase())
            .filter((f) => f !== ""),
          federacijeOsim: r.federacijeOsim,
          // Skupine se dijele samo zarezom i točkom-zarezom, ne razmakom:
          // naziv skupine zna imati razmak („Škola šaha").
          skupine: r.skupine
            .split(/[,;]+/)
            .map((g) => g.trim())
            .filter((g) => g !== ""),
          clubMembersOnly: r.samoClanovi,
        };
      });
  }, [redci, godinaSezone]);

  const dodjele = useMemo(
    () =>
      natjecatelji.length > 0 ? dodijeliNagrade(natjecatelji, nagrade, pravilo) : [],
    [natjecatelji, nagrade, pravilo]
  );

  const isplaceno = ukupnoIsplaceno(dodjele);
  const fond = ukupanFond(nagrade);
  const nedodijeljeno = dodjele.filter((d) => !d.ime);
  // Dvije vrste nedodijeljenog, i samo prva traži zahvat u raspis.
  const bezKandidata = nedodijeljeno.filter((d) => d.razlog === "NEMA_KANDIDATA");
  const sviNagradeni = nedodijeljeno.filter((d) => d.razlog === "SVI_NAGRADENI");
  // Redoslijed obrade — isti poziv koji dodjeljuje, pa se ispis i dodjela
  // ne mogu razići.
  const poredakObrade = useMemo(
    () => redoslijedDodjele(nagrade, pravilo),
    [nagrade, pravilo]
  );
  const uvjetiPoId = useMemo(
    () => new Map(nagrade.map((n) => [n.id, opisUvjeta(n)])),
    [nagrade]
  );

  const fedPoMjestu = useMemo(
    () => new Map(natjecatelji.map((n) => [n.mjesto, n.federacija])),
    [natjecatelji]
  );
  const listoviObrasca = useMemo(
    () => slozObrazac(dodjele, nagrade, natjecatelji, nacini),
    [dodjele, nagrade, natjecatelji, nacini]
  );

  function promijeniNacin(kljuc: string, nacin: NacinIsplate) {
    setNacini((prev) => new Map(prev).set(kljuc, nacin));
  }

  function promijeni(id: string, dio: Partial<Redak>) {
    setRedci((prev) => prev.map((r) => (r.id === id ? { ...r, ...dio } : r)));
  }

  function preuzmiCsv() {
    const csv = toCsv(
      [
        "Redoslijed obrade",
        "Nagrada",
        "Primjerak",
        "Iznos (EUR)",
        "Uvjeti",
        "Dobitnik",
        "Mjesto",
        "Prenesena",
        "Zašto nije dodijeljena",
      ],
      dodjele.map((d) => [
        poredakObrade.findIndex((n) => n.id === d.nagradaId) + 1,
        d.naziv,
        d.primjerak,
        d.iznos,
        uvjetiPoId.get(d.nagradaId) ?? "",
        d.ime ?? "",
        d.mjesto ?? "",
        d.prenesena ? "da" : "",
        d.razlog === "NEMA_KANDIDATA"
          ? "nitko ne zadovoljava uvjete"
          : d.razlog === "SVI_NAGRADENI"
            ? "svi koji je zadovoljavaju već su nagrađeni"
            : "",
      ])
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "novcane-nagrade.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display font-bold text-navy">1. Konačni poredak</h3>
          <button
            type="button"
            onClick={() => setTekst(PRIMJER)}
            className="text-xs text-muted underline hover:text-crimson"
          >
            umetni primjer
          </button>
        </div>
        <p className="text-xs text-muted">
          Označi stupce u Excelu, kopiraj i zalijepi ovdje. Poredak određuje
          redoslijed redaka. Prepoznaju se zaglavlja Ime, Godište, Kategorija
          (ili Vrsta), Spol, Rejting i Član; ostali se stupci preskaču. Bez
          zaglavlja se očekuje redoslijed Ime, Godište, Spol, Rejting, Član.
          Konačni poredak iz Swiss-Managera može se zalijepiti onakav kakav
          jest, na hrvatskom ili engleskom — naslov iznad zaglavlja se
          preskače, suvišni stupci se zanemaruju, dob se čita iz stupca
          Vrsta odnosno Typ, žene iz oznake w, članstvo iz naziva kluba, a
          titula iz stupca bez naziva lijevo od imena. Izričit stupac Član
          ima prednost pred nazivom kluba. Ispis bez stupca s klubom ne daje
          članstvo — tada ga dodaj kao stupac Član u Excelu.
        </p>
        <textarea
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          rows={8}
          spellCheck={false}
          placeholder="Ime&#9;Godište&#9;Spol&#9;Rejting&#9;Član"
          className="input font-mono text-xs"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
          <span>
            Pročitano igrača:{" "}
            <strong className="text-navy">{natjecatelji.length}</strong>
          </span>
          <label className="flex items-center gap-2">
            Domaći klub
            <input
              value={domaciKlub}
              onChange={(e) => setDomaciKlub(e.target.value)}
              className="input w-44 text-xs"
            />
          </label>
          {imaStupacKluba && (
            <span>
              Prepoznato članova:{" "}
              <strong className="text-navy">{brojClanova}</strong>
            </span>
          )}
        </div>
        {greske.length > 0 && (
          <div role="alert" className="rounded-md border border-crimson/30 bg-crimson/5 px-3 py-2 text-xs">
            <p className="font-semibold text-crimson">
              Ovi se redci nisu mogli pročitati i nisu ušli u izračun:
            </p>
            <ul className="mt-1 list-disc pl-5 text-subtle">
              {greske.map((g) => (
                <li key={g.redak}>Redak {g.redak}: {g.poruka}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-navy">2. Objavljene nagrade</h3>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
              value={odabrani}
              onChange={(e) => {
                setOdabrani(e.target.value);
                if (e.target.value) ucitaj(e.target.value);
              }}
              className="input w-48"
              aria-label="Spremljeni predlošci"
            >
              <option value="">
                {naziviPredlozaka.length === 0
                  ? "— nema predložaka —"
                  : "— odaberi predložak —"}
              </option>
              {naziviPredlozaka.map((naziv) => (
                <option key={naziv} value={naziv}>
                  {naziv}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={spremi}
              className="btn-secondary btn-sm"
            >
              Spremi kao predložak
            </button>
            {odabrani && (
              <button
                type="button"
                onClick={obrisi}
                className="text-xs text-muted hover:text-crimson"
              >
                obriši
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted">
          Predložak pamti nagrade i godinu sezone, ali ne i poredak. Spremljen
          je u ovom pregledniku, pa ga na drugom računalu nema.
        </p>
        <label className="flex items-center gap-2 text-sm text-ink">
          Godina početka sezone
          <input
            type="number"
            value={godinaSezone}
            onChange={(e) => setGodinaSezone(e.target.value)}
            className="input w-28"
          />
          <span className="text-xs text-muted">
            po njoj se računaju dobne kategorije (čl. 22)
          </span>
        </label>

        <fieldset className="rounded-md border border-navy/10 bg-paper/60 px-3 py-2.5">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Kad su iznosi jednaki
          </legend>
          <div className="grid gap-1 text-sm text-ink">
            {(
              [
                ["OPCE_PRIJE", "Opće mjesto je iznad posebnih nagrada"],
                ["POSEBNA_PRIJE", "Igrač uzima posebnu nagradu, opće mjesto pada dalje"],
              ] as const
            ).map(([vrijednost, opis]) => (
              <label key={vrijednost} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="pravilo-jednakosti"
                  checked={pravilo === vrijednost}
                  onChange={() => setPravilo(vrijednost)}
                  className="h-4 w-4 border-navy/30"
                />
                {opis}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Rečenica iz raspisa podnosi oba čitanja, pa odluka pripada raspisu,
            a ne programu. Na nagrade različitih iznosa ovo ne utječe.
          </p>
        </fieldset>

        <datalist id="titule-izbor">
          {["GM", "IM", "FM", "CM", "WGM", "WIM", "WFM", "WCM", "MK"].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="pb-1 pr-2 font-medium">Naziv</th>
                <th className="pb-1 pr-2 font-medium">Iznos €</th>
                <th className="pb-1 pr-2 font-medium">Vrsta</th>
                <th className="pb-1 pr-2 font-medium">Spol</th>
                <th className="pb-1 pr-2 font-medium">Dob</th>
                <th className="pb-1 pr-2 font-medium">Titula</th>
                <th className="pb-1 pr-2 font-medium">Rejting</th>
                <th className="pb-1 pr-2 font-medium">Član</th>
                <th className="pb-1 pr-2 font-medium">Broj</th>
                <th className="pb-1" />
              </tr>
            </thead>
            <tbody>
              {redci.map((r) => (
                <tr key={r.id} className="border-t border-navy/10">
                  <td className="py-1.5 pr-2">
                    <input
                      value={r.naziv}
                      onChange={(e) => promijeni(r.id, { naziv: e.target.value })}
                      placeholder="npr. Najbolja igračica"
                      className="input w-full min-w-[12rem]"
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={r.iznos}
                      onChange={(e) => promijeni(r.id, { iznos: e.target.value })}
                      className="input w-24"
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <select
                      value={r.posebna ? "posebna" : "opca"}
                      onChange={(e) => promijeni(r.id, { posebna: e.target.value === "posebna" })}
                      className="input w-32"
                    >
                      <option value="opca">opće mjesto</option>
                      <option value="posebna">posebna</option>
                    </select>
                  </td>
                  <td className="py-1.5 pr-2">
                    <select
                      value={r.spol}
                      onChange={(e) => promijeni(r.id, { spol: e.target.value as Redak["spol"] })}
                      className="input w-20"
                    >
                      <option value="">—</option>
                      <option value="M">M</option>
                      <option value="F">Ž</option>
                    </select>
                  </td>
                  <td className="py-1.5 pr-2">
                    <select
                      value={r.dob}
                      onChange={(e) => promijeni(r.id, { dob: e.target.value as DobnaKategorija })}
                      className="input w-28"
                    >
                      <option value="">—</option>
                      {PONUDENE_KATEGORIJE.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                      <option value="VLASTITO">godište…</option>
                    </select>
                    {r.dob === "VLASTITO" && (
                      <div className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <input
                          type="number"
                          value={r.godisteOd}
                          onChange={(e) => promijeni(r.id, { godisteOd: e.target.value })}
                          placeholder="od"
                          className="input w-20"
                          aria-label={`Najranije godište — ${r.naziv || "nova nagrada"}`}
                        />
                        <span>–</span>
                        <input
                          type="number"
                          value={r.godisteDo}
                          onChange={(e) => promijeni(r.id, { godisteDo: e.target.value })}
                          placeholder="do"
                          className="input w-20"
                          aria-label={`Najkasnije godište — ${r.naziv || "nova nagrada"}`}
                        />
                      </div>
                    )}
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      value={r.titule}
                      onChange={(e) => promijeni(r.id, { titule: e.target.value })}
                      placeholder="—"
                      list="titule-izbor"
                      className="input w-24"
                      aria-label={`Titula — ${r.naziv || "nova nagrada"}`}
                      title="Npr. IM. Više titula odvoji zarezom."
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step={50}
                        value={r.rejtingOd}
                        onChange={(e) => promijeni(r.id, { rejtingOd: e.target.value })}
                        placeholder="od"
                        className="input w-20"
                        aria-label={`Rejting od (uključivo) — ${r.naziv || "nova nagrada"}`}
                      />
                      <select
                        value={r.rejtingDoUkljucivo ? "le" : "lt"}
                        onChange={(e) =>
                          promijeni(r.id, { rejtingDoUkljucivo: e.target.value === "le" })
                        }
                        className="input w-14 px-1 text-center"
                        aria-label={`Gornja granica rejtinga — ${r.naziv || "nova nagrada"}`}
                        title="Kako se tumači gornja granica"
                      >
                        <option value="lt">&lt;</option>
                        <option value="le">≤</option>
                      </select>
                      <input
                        type="number"
                        step={50}
                        value={r.rejtingDo}
                        onChange={(e) => promijeni(r.id, { rejtingDo: e.target.value })}
                        placeholder="do"
                        className="input w-20"
                        aria-label={`Rejting do — ${r.naziv || "nova nagrada"}`}
                      />
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex items-center gap-1">
                      <select
                        value={r.federacijeOsim ? "osim" : "samo"}
                        onChange={(e) =>
                          promijeni(r.id, { federacijeOsim: e.target.value === "osim" })
                        }
                        className="input w-[4.5rem] px-1"
                        aria-label={`Federacija, uključivo ili osim — ${r.naziv || "nova nagrada"}`}
                        title="„osim CRO” je najbolji strani igrač"
                      >
                        <option value="samo">samo</option>
                        <option value="osim">osim</option>
                      </select>
                      <input
                        value={r.federacije}
                        onChange={(e) => promijeni(r.id, { federacije: e.target.value })}
                        placeholder="—"
                        className="input w-20 uppercase"
                        aria-label={`Federacije — ${r.naziv || "nova nagrada"}`}
                        title="Troslovno, npr. CRO. Više njih odvoji zarezom."
                      />
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      value={r.skupine}
                      onChange={(e) => promijeni(r.id, { skupine: e.target.value })}
                      placeholder="—"
                      className="input w-28"
                      aria-label={`Skupina — ${r.naziv || "nova nagrada"}`}
                      title="Iz stupca „Vrsta” u izvozu. Više njih odvoji zarezom."
                    />
                  </td>
                  <td className="py-1.5 pr-2 text-center">
                    <input
                      type="checkbox"
                      checked={r.samoClanovi}
                      onChange={(e) => promijeni(r.id, { samoClanovi: e.target.checked })}
                      className="h-4 w-4 rounded border-navy/30"
                      aria-label={`Samo članovi Kluba — ${r.naziv || "nova nagrada"}`}
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      type="number"
                      min={1}
                      value={r.broj}
                      onChange={(e) => promijeni(r.id, { broj: e.target.value })}
                      className="input w-16"
                    />
                  </td>
                  <td className="py-1.5">
                    <button
                      type="button"
                      onClick={() => setRedci((prev) => prev.filter((x) => x.id !== r.id))}
                      className="text-xs text-muted hover:text-crimson"
                    >
                      ukloni
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => setRedci((prev) => [...prev, noviRedak()])}
            className="btn-secondary btn-sm"
          >
            + Dodaj nagradu
          </button>
          <span className="text-muted">
            Objavljeni redoslijed posebnih nagrada je redoslijed redaka u ovoj
            tablici; odlučuje samo kad su iznosi jednaki. Za dob koju gotove
            oznake ne pokrivaju odaberi &bdquo;godište…&rdquo; i upiši raspon — prazno
            polje znači da s te strane nema granice. Titula se upisuje
            doslovno — WIM nije IM; više titula odvoji zarezom.{" "}
            <strong>Federacija</strong> se čita iz stupca FED u izvozu:
            &bdquo;samo BIH&rdquo; je nagrada za igrača te federacije, a
            &bdquo;osim CRO&rdquo; je najbolji strani igrač. Igrač bez
            zapisane federacije ne zadovoljava ni jedno ni drugo.{" "}
            <strong>Skupina</strong> se čita iz stupca &bdquo;Vrsta&rdquo;,
            gdje je u Swiss-Manageru možeš namjestiti u prikazu — upiši je
            isto kako je tamo piše, velika slova i kvačice nisu bitni.
          </span>
        </div>
      </section>

      <section className="grid gap-3">
        <h3 className="font-display font-bold text-navy">3. Raspodjela</h3>

        {natjecatelji.length === 0 || nagrade.length === 0 ? (
          <p className="text-sm text-muted">
            Za izračun trebaju i poredak i barem jedna nagrada s imenom i
            iznosom većim od nule.
          </p>
        ) : (
          <>
            {/* Redoslijed obrade objašnjava svaku dodjelu koja slijedi:
                nagrada se daje najbolje plasiranom igraču koji je
                zadovoljava i još ništa nije dobio, pa tko je prvi na redu,
                prvi i bira. */}
            <details className="rounded-lg border border-navy/10 bg-paper/60 px-3 py-2 text-sm">
              <summary className="cursor-pointer text-navy">
                Redoslijed dodjele ({poredakObrade.length})
              </summary>
              <p className="mt-2 text-xs text-muted">
                Po iznosu, veći prije manjeg; pri jednakom iznosu odlučuje
                odabrano pravilo, pa objavljeni redoslijed. Svaka nagrada
                pripada najbolje plasiranom igraču koji je zadovoljava i još
                ništa nije dobio.
              </p>
              <ol className="mt-2 grid gap-0.5">
                {poredakObrade.map((n, i) => (
                  <li key={n.id} className="tabular-nums">
                    <span className="text-muted">{i + 1}.</span> {n.naziv}{" "}
                    <span className="text-subtle">{eur(n.iznos)}</span>
                    {uvjetiPoId.get(n.id) && (
                      <span className="text-muted"> — {uvjetiPoId.get(n.id)}</span>
                    )}
                  </li>
                ))}
              </ol>
            </details>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="pb-1 pr-3 font-medium">Nagrada</th>
                    <th className="pb-1 pr-3 font-medium">Iznos</th>
                    <th className="pb-1 pr-3 font-medium">Dobitnik</th>
                    <th className="pb-1 pr-3 font-medium">Mjesto</th>
                    <th className="pb-1 font-medium" title="B — bankovni prijenos, C — gotovina">
                      Isplata
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dodjele.map((d) => (
                    <tr key={`${d.nagradaId}-${d.primjerak}`} className="border-t border-navy/10">
                      <td className="py-1.5 pr-3 text-navy">
                        {d.naziv}
                        {d.primjerak > 1 && (
                          <span className="text-muted"> ({d.primjerak}.)</span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums">{eur(d.iznos)}</td>
                      <td className="py-1.5 pr-3">
                        {d.ime ? (
                          <>
                            <span className="font-medium text-ink">{d.ime}</span>
                            {d.prenesena && (
                              <span
                                className="ml-2 rounded-full bg-gold/20 px-2 py-0.5 text-xs text-navy"
                                title="Igrač koji bi je inače dobio uzeo je veću nagradu."
                              >
                                prenesena
                              </span>
                            )}
                          </>
                        ) : d.razlog === "SVI_NAGRADENI" ? (
                          <span
                            className="text-muted"
                            title="Novac je otišao kroz veće nagrade. U raspisu nema što mijenjati."
                          >
                            svi koji je zadovoljavaju već su nagrađeni
                          </span>
                        ) : (
                          <span className="text-crimson">
                            nitko ne zadovoljava uvjete
                            {uvjetiPoId.get(d.nagradaId)
                              ? ` (${uvjetiPoId.get(d.nagradaId)})`
                              : ""}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums text-subtle">{d.mjesto ?? "—"}</td>
                      <td className="py-1.5">
                        {d.ime && d.mjesto != null ? (
                          <select
                            value={
                              nacini.get(kljucDodjele(d)) ??
                              zadaniNacin(fedPoMjestu.get(d.mjesto))
                            }
                            onChange={(e) =>
                              promijeniNacin(kljucDodjele(d), e.target.value as NacinIsplate)
                            }
                            className="input w-16 px-1 text-center"
                            aria-label={`Način isplate — ${d.naziv}, ${d.ime}`}
                          >
                            <option value="B">B</option>
                            <option value="C">C</option>
                          </select>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-navy/10 pt-3 text-sm">
              <span>
                Za isplatu: <strong className="text-navy">{eur(isplaceno)}</strong>
              </span>
              <span className="text-muted">Objavljeni fond: {eur(fond)}</span>
              {nedodijeljeno.length > 0 && (
                <span className="text-subtle">
                  Nedodijeljeno: {eur(fond - isplaceno)}
                </span>
              )}
              {bezKandidata.length > 0 && (
                <span className="text-crimson">
                  Bez ijednog kandidata: {bezKandidata.length}{" "}
                  {bezKandidata.length === 1 ? "nagrada" : "nagrade/a"}
                </span>
              )}
              {sviNagradeni.length > 0 && (
                <span className="text-muted">
                  Već nagrađeni: {sviNagradeni.length}
                </span>
              )}
              <button
                type="button"
                onClick={preuzmiCsv}
                className="btn-secondary btn-sm"
              >
                Preuzmi CSV
              </button>
            </div>
          </>
        )}
      </section>

      {listoviObrasca.length > 0 && (
        <section className="grid gap-3">
          <h3 className="font-display font-bold text-navy">4. Isplatni obrazac</h3>
          <p className="text-xs text-muted">
            Obrazac za potpis na A4: glavne nagrade na jednom listu, posebne na
            drugom, svaka u svojoj tablici. Igračima iz EU isplata je B
            (bankovni prijenos), ostalima C (gotovina) — za pojedinog igrača
            promijeni u stupcu &bdquo;Isplata&ldquo; iznad. Naziv posebne nagrade
            ide na obrazac onako kako je upisan, pa ga možeš upisati dvojezično
            (&bdquo;Najuspješnija igračica / Best female player&ldquo;). Bodovi se
            čitaju iz stupca Bod. odnosno Pts. u izvozu.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm text-ink">
              Naziv turnira
              <input
                value={naslovHr}
                onChange={(e) => setNaslovHr(e.target.value)}
                placeholder='16. MEĐUNARODNI ŠAHOVSKI TURNIR "OPEN DUBROVNIK 2026."'
                className="input"
              />
            </label>
            <label className="grid gap-1 text-sm text-ink">
              Naziv na engleskom
              <input
                value={naslovEn}
                onChange={(e) => setNaslovEn(e.target.value)}
                placeholder='16. INTERNATIONAL CHESS TOURNAMENT "OPEN DUBROVNIK 2026."'
                className="input"
              />
            </label>
            <label className="grid gap-1 text-sm text-ink">
              Datum
              <input
                value={datumTurnira}
                onChange={(e) => setDatumTurnira(e.target.value)}
                placeholder="7.2.2026."
                className="input w-40"
              />
            </label>
            <label className="grid gap-1 text-sm text-ink">
              Mjesto isplate
              <input
                value={mjestoIsplate}
                onChange={(e) => setMjestoIsplate(e.target.value)}
                className="input w-48"
              />
            </label>
            <label className="grid gap-1 text-sm text-ink sm:col-span-2">
              Isplatitelj
              <textarea
                value={isplatitelj}
                onChange={(e) => setIsplatitelj(e.target.value)}
                rows={3}
                className="input w-72"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button type="button" onClick={ispisiObrazac} className="btn-primary btn-sm">
              Ispiši obrazac (A4 / PDF)
            </button>
            <span className="text-xs text-muted">
              Za PDF u prozoru za ispis odaberi &bdquo;Spremi kao PDF&ldquo;, papir
              A4, bez zaglavlja i podnožja preglednika.
            </span>
          </div>
          <IsplatniObrazac
            listovi={listoviObrasca}
            podaci={{
              naslovHr: naslovHr.trim(),
              naslovEn: naslovEn.trim(),
              datum: datumTurnira.trim(),
              mjesto: mjestoIsplate.trim(),
              isplatitelj: isplatitelj.trim(),
            }}
          />
        </section>
      )}
    </div>
  );
}
