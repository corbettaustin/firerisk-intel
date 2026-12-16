import { Link } from "wouter";
import type { ZipRow } from "../shared/types";
import { useData } from "./data";
import { countyName } from "./format";
import { LossChart } from "./LossChart";
import { MemoPanel } from "./MemoPanel";
import { ActionTag, BandRuler, BandTag } from "./ui";

const ACTION_TEXT = {
  Refer: "Send this ZIP code for a full review. Bands 4 and 5 always get this action.",
  Check: "Look at where the policies sit before you decide. Band 3 gets this action, and so does any ZIP code with parts in band 4 or 5.",
  Standard: "Follow the normal review process.",
  "Can't score, refer": "There isn't enough data for a band, so a person needs to review it. No score doesn't mean low risk.",
};

function NotInFile({ zip }: { zip: string }) {
  const valid = /^\d{5}$/.test(zip);
  return (
    <div className="page">
      <p className="crumb"><Link href="/">Portfolio check</Link></p>
      <h1>{valid ? zip : "That isn't a ZIP code"}</h1>
      {valid ? (
        <>
          <p className="verdict"><BandTag band={null} large /><ActionTag action="Can't score, refer" /></p>
          <p>This ZIP code isn't in the state's file of insured California ZIP codes. It may be outside California, or no insurer in the file covers homes there. {ACTION_TEXT["Can't score, refer"]}</p>
        </>
      ) : <p>A ZIP code has five digits. Use the search box at the top of the page.</p>}
    </div>
  );
}

function mixText(z: ZipRow): string {
  const range = z.bandLow === z.bandHigh ? `sits in band ${z.bandLow} neighborhoods` : `is spread over neighborhoods from band ${z.bandLow} to band ${z.bandHigh}`;
  const outside = z.band! < z.bandLow! || z.band! > z.bandHigh!;
  return `The middle 80% of its building value ${range}.${outside ? ` The ZIP code as a whole averages out to band ${z.band}.` : ""}`;
}

export function ZipPage({ zip }: { zip: string }) {
  const { byZip, meta } = useData();
  const z = byZip.get(zip);
  if (!z) return <NotInFile zip={zip} />;
  const scored = z.status === "scored";
  const { sources } = meta;
  const dates = [
    ["Band and expected loss", sources.rate],
    ["Losses, premium, and insured value", sources.catLoss],
    ["Insurers' average fire score", sources.insurerFireScore],
    ["Band cutoffs and actions", sources.action],
  ] as const;

  return (
    <div className="page">
      <p className="crumb"><Link href="/">Portfolio check</Link></p>
      <h1>{z.zip}<span className="place">{countyName(z.county)}</span></h1>
      <p className="verdict"><BandTag band={z.band} large /><ActionTag action={z.action} /></p>
      <p className="lede">{ACTION_TEXT[z.action]}</p>

      <div className="columns">
        <div>
          <section>
            <h2>Why this action</h2>
            <ul className="reasons">{z.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {scored && <>
              <BandRuler percentile={z.percentile!} low={z.bandLow!} high={z.bandHigh!} band={z.band!} />
              <p>{mixText(z)} This range describes neighborhoods. It isn't a margin of error.</p>
              <p>FEMA expects {z.rate! > 0 && z.rate! < 0.01 ? "less than $0.01" : `$${z.rate!.toFixed(2)}`} of wildfire building loss a year for each $1,000 of building value.</p>
            </>}
          </section>
          <section>
            <h2>Yearly losses and premium</h2>
            <p><strong>These two bars don't measure the same risk.</strong> Premium covers every peril, such as water and theft. Loss covers catastrophe fire and smoke only, so don't subtract one from the other.</p>
            <LossChart row={z} />
          </section>
        </div>
        <div>
          <MemoPanel zip={z.zip} />
          <section>
            <h2>Insurers' own score</h2>
            {z.insurerFireScore === null ? <p>Insurers reported no fire score here for 2020.</p>
              : <p><strong className="figure">{z.insurerFireScore.toFixed(1)}</strong> out of 4 in 2020, averaged across their policies. Zero is negligible and 4 is extreme.</p>}
          </section>
          <section>
            <h2>Data dates</h2>
            <dl className="dates">{dates.map(([what, s]) => <div key={what}><dt>{what}</dt><dd>{s!.name}. {s!.date}.</dd></div>)}</dl>
          </section>
          <section>
            <h2>Limits</h2>
            <ul>
              <li>The band describes a whole ZIP code. It says nothing about one house.</li>
              <li>It isn't a price, a rate, or a forecast of the next fire.</li>
              <li>FEMA's file is newer than the loss years used to test it, so the test may flatter the score.</li>
              <li>Losses for 2023 were still developing when the state published them.</li>
            </ul>
            <p><Link href="/evidence">Read the test results</Link></p>
          </section>
        </div>
      </div>
    </div>
  );
}
