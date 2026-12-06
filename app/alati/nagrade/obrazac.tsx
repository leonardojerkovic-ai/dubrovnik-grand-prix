"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ListObrasca, OdjeljakObrasca } from "@/lib/nagrade/isplata";

/**
 * Isplatni obrazac za ispis na A4 — izgled prati obrazac koji Klub već
 * koristi na Open Dubrovniku.
 *
 * Na zaslonu se ne vidi. Iscrtava se izravno u <body> (portal), a dok traje
 * ispis, klasa `ispis-obrasca` na <html> sakriva sve ostalo — vidi
 * app/globals.css. Tako „Spremi kao PDF" u pregledniku daje samo obrazac,
 * bez zaglavlja stranice i alata, a običan ispis stranice ostaje kakav je.
 */

export interface PodaciObrasca {
  naslovHr: string;
  naslovEn: string;
  /** Kako se piše na obrascu, npr. „7.2.2026." */
  datum: string;
  mjesto: string;
  /** Isplatitelj, svaki redak adrese u svom retku. */
  isplatitelj: string;
}

const KLASA_ISPISA = "ispis-obrasca";

export function ispisiObrazac() {
  const html = document.documentElement;
  html.classList.add(KLASA_ISPISA);
  const makni = () => {
    html.classList.remove(KLASA_ISPISA);
    window.removeEventListener("afterprint", makni);
  };
  window.addEventListener("afterprint", makni);
  window.print();
}

function eur(iznos: number): string {
  return `${new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 }).format(iznos)} €`;
}

const rub = "border border-black px-1.5 py-1";

function Tablica({ odjeljak }: { odjeljak: OdjeljakObrasca }) {
  return (
    <table className="w-full border-collapse text-[10.5pt]">
      <colgroup>
        <col style={{ width: "6%" }} />
        <col style={{ width: "7%" }} />
        <col style={{ width: "27%" }} />
        <col style={{ width: "7%" }} />
        <col style={{ width: "6%" }} />
        <col style={{ width: "10%" }} />
        <col style={{ width: "11%" }} />
        <col />
      </colgroup>
      <thead>
        <tr className="text-center leading-tight">
          <th className={`${rub} font-normal`}>/</th>
          <th className={`${rub} font-normal`}>Rank</th>
          <th className={`${rub} font-normal`}>
            Prezime, Ime /<br />
            Surname, Name
          </th>
          <th className={`${rub} font-normal`}>FED</th>
          <th className={`${rub} font-normal`}>Pts.</th>
          <th className={`${rub} font-normal`}>(€)</th>
          <th className={`${rub} font-normal`}>
            *Plaćanje /<br />
            Payment
          </th>
          <th className={`${rub} font-normal`}>Potpis / Signature</th>
        </tr>
      </thead>
      <tbody>
        {odjeljak.redci.map((r) => (
          <tr key={`${r.redniBroj}-${r.mjesto}`} className="h-[8.5mm] text-center">
            <td className={rub}>{r.redniBroj}</td>
            <td className={rub}>{r.mjesto}</td>
            <td className={`${rub} text-left`}>{r.ime}</td>
            <td className={rub}>{r.federacija}</td>
            <td className={rub}>{r.bodovi}</td>
            <td className={`${rub} font-bold`}>{eur(r.iznos)}</td>
            <td className={`${rub} font-bold`}>{r.nacin}</td>
            <td className={rub} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function List({ list, podaci, prvi }: { list: ListObrasca; podaci: PodaciObrasca; prvi: boolean }) {
  return (
    <section className={prvi ? "" : "[break-before:page]"}>
      <header className="text-center text-[9.5pt] font-bold leading-snug">
        <p>
          {podaci.naslovHr}
          {podaci.datum ? `, ${podaci.datum}` : ""}
        </p>
        {podaci.naslovEn && (
          <p>
            {podaci.naslovEn}
            {podaci.datum ? `, ${podaci.datum}` : ""}
          </p>
        )}
      </header>

      <h2 className="mb-2 mt-3 text-center text-[15pt] italic">{list.naslov}</h2>

      <div className="grid gap-3">
        {list.odjeljci.map((o) => (
          <div key={o.naslov || "glavne"} className="[break-inside:avoid]">
            {o.naslov && (
              <h3 className="mb-1 text-center text-[12pt] font-bold italic">{o.naslov}</h3>
            )}
            <Tablica odjeljak={o} />
          </div>
        ))}
      </div>

      <div className="[break-inside:avoid]">
        <table className="ml-[13%] mt-0 w-[54%] border-collapse text-[10.5pt]">
          <colgroup>
            <col />
            <col style={{ width: "37%" }} />
          </colgroup>
          <tbody>
            {(
              [
                ["TOTAL:", list.ukupno],
                ["TOTAL (B):", list.ukupnoB],
                ["TOTAL (C):", list.ukupnoC],
              ] as const
            ).map(([oznaka, iznos]) => (
              <tr key={oznaka}>
                <td className={`${rub} text-right font-bold`}>{oznaka}</td>
                <td className={`${rub} text-center font-bold`}>{eur(iznos)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 text-[9pt] italic leading-snug">
          <p>
            *U stupcu &ldquo;Plaćanje / Payment&rdquo; navodi se &ldquo;B&rdquo; za
            bankovni transfer ili &ldquo;C&rdquo; za gotovinu (cash).
          </p>
          <p>
            *In the &ldquo;Plaćanje / Payment&rdquo; column, &ldquo;B&rdquo; is used
            for bank transfer and &ldquo;C&rdquo; for cash.
          </p>
        </div>

        <div className="mt-3 grid gap-2 text-justify text-[9pt] leading-snug">
          <p>
            <strong>IZJAVA:</strong> Potpisom potvrđujem iznos nagrade naveden u ovom
            obrascu i način isplate označen u stupcu &ldquo;Plaćanje / Payment&rdquo;.
            <br />
            <strong>
              Ako je u stupcu &ldquo;Plaćanje / Payment&rdquo; navedeno{" "}
              <u>B – bankovni transfer</u>
            </strong>
            , Organizator se obvezuje uplatiti navedeni iznos na bankovni račun naveden
            u isplatnom obrascu u roku od 5 (pet) radnih dana od dana potpisivanja
            isplatnog obrasca; po isplati u cijelosti nemam daljnjih potraživanja prema
            Organizatoru.
            <br />
            <strong>
              Ako je u stupcu &ldquo;Plaćanje / Payment&rdquo; navedeno{" "}
              <u>C – gotovina</u>
            </strong>
            , potpisom ujedno potvrđujem da mi je nagrada isplaćena u cijelosti u
            gotovini na dan potpisivanja ovog obrasca te da nemam daljnjih potraživanja
            prema Organizatoru.
          </p>
          <p>
            <strong>DECLARATION:</strong> By signing, I confirm the prize amount stated
            in this form and the payment method marked in the &ldquo;Plaćanje /
            Payment&rdquo; column.
            <br />
            <strong>
              If code <u>B – bank transfer</u> is indicated in the &ldquo;Plaćanje /
              Payment&rdquo; column
            </strong>
            , the Organizer undertakes to pay the stated amount to the bank account
            provided in the Prize Payout Form within 5 (five) business days from the
            date of signing the Prize Payout Form; upon full payment, I have no further
            claims against the Organizer.
            <br />
            <strong>
              If code <u>C – cash</u> is indicated in the &ldquo;Plaćanje /
              Payment&rdquo; column
            </strong>
            , by signing I also confirm that the prize has been paid to me in full in
            cash on the date of signing this form and that I have no further claims
            against the Organizer.
          </p>
        </div>

        <footer className="mt-8 grid grid-cols-3 items-start text-[10pt]">
          <p className="whitespace-pre-line">{podaci.isplatitelj}</p>
          <p className="text-center text-[9pt]">
            {podaci.mjesto}
            {podaci.mjesto && podaci.datum ? "," : ""}
            <br />
            {podaci.datum}
          </p>
          <div className="text-center">
            <p>Isplatio / Paid by:</p>
            <div className="mt-7 border-b border-black" />
          </div>
        </footer>
      </div>
    </section>
  );
}

export function IsplatniObrazac({
  listovi,
  podaci,
}: {
  listovi: ListObrasca[];
  podaci: PodaciObrasca;
}) {
  // Portal tek nakon montiranja: document na poslužitelju ne postoji.
  const [cilj, setCilj] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCilj(document.body), []);
  if (!cilj || listovi.length === 0) return null;

  return createPortal(<ObrazacSadrzaj listovi={listovi} podaci={podaci} />, cilj);
}

/** Sam obrazac, bez portala — izdvojen da se može iscrtati i izvan stranice. */
export function ObrazacSadrzaj({
  listovi,
  podaci,
}: {
  listovi: ListObrasca[];
  podaci: PodaciObrasca;
}) {
  return (
    <div className="isplatni-obrazac hidden bg-white font-['Times_New_Roman',Times,serif] text-black">
      {listovi.map((list, i) => (
        <List key={list.naslov} list={list} podaci={podaci} prvi={i === 0} />
      ))}
    </div>
  );
}
