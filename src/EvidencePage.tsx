import { Fragment, type ReactNode, useEffect } from "react";
import { Link } from "wouter";
import type { Fact, MetaResponse } from "../shared/types";
import { useData, useJson } from "./data";
import { type Evidence, num } from "./evidence-types";
import { longDate } from "./format";
import { DoubleCountChart, RankingChart } from "./EvidenceCharts";

function Mark({ pass, children }: { pass: boolean; children?: ReactNode }) {
  return <span className={pass ? "mark-pass" : "mark-fail"}><span aria-hidden="true">{pass ? "✓" : "✕"}</span> {children ?? (pass ? "Pass" : "Fail")}</span>;
}

const filesOf = (x: unknown): string[] =>
  !x || typeof x !== "object" ? [] : "file" in x ? [(x as Fact).file] : Object.values(x).flatMap(filesOf);

/** Links to every results file behind a section's numbers. */
function Sources({ of }: { of: unknown[] }) {
  const files = [...new Set(filesOf(of))].sort();
  return <p className="sources">Numbers from {files.map((f, i) => <Fragment key={f}>{i > 0 && (i === files.length - 1 ? (files.length > 2 ? ", and " : " and ") : ", ")}<a href={`/results/${f}`}>{f}</a></Fragment>)}</p>;
}

const range = (r: { low: Fact; high: Fact }) => `${r.low.v} to ${r.high.v}`;

const DECISIONS = (e: Evidence) => [
  {
    what: "Score ZIP codes, not houses",
    options: "House score, ZIP code score, or both",
    why: <>On the 2025 Los Angeles fires, the house model looked strong at {e.house.all.v}. That score, ROC AUC, measures how well it tells destroyed houses from the rest: 1 is perfect and 0.5 is a coin flip. Inspectors often couldn't identify materials after a house burned, so "unknown" gave the answer away. With complete records only, the score fell to between {e.house.completeLow.v} and {e.house.completeHigh.v}. In a second test, on whole fires held out of training, it fell from {e.house.heldOutAll.v} to {e.house.heldOutComplete.v}.</>,
  },
  {
    what: "Don't set a price",
    options: "Premium multiplier, expected-loss benchmark, or no price",
    why: <>{e.paradise.share.v} of all catastrophe loss in the file comes from one ZIP code, and {e.share2018.v} comes from one year. Six years of losses can't support a rate, and a real rate needs an actuary and a state filing.</>,
  },
  {
    what: "Leave satellite data out of the score",
    options: "Satellite score, FEMA plus satellite, or FEMA alone",
    why: <>Adding detections gave a small gain in one period that could be chance, and a worse ranking in the other. A simpler score is also easier to explain.</>,
  },
  {
    what: "Cut the fire alert, and keep the feed as context",
    options: "Alert, labeled context, or no feed",
    why: <>The replay test caught {e.replay.early.v} of fires in time, against a pass mark of {e.replay.passEarly.v}. The feed still helps a reviewer see what is burning, so the map shows it with a label and no alert.</>,
  },
  {
    what: "Don't let the AI write numbers",
    options: "AI writes freely, AI writes and a checker compares, or the app fills in every number",
    why: <>A checker can miss a wrong figure. Here, the AI writes placeholders, and the app rejects any draft with a digit or a number word on its list. The app also writes the band, the action, and the next step itself. No list is complete, and wrong wording is still possible, so a person reads each memo.</>,
  },
];

function Page({ e }: { e: Evidence }) {
  const { meta } = useData();
  const live = useJson<MetaResponse>("/api/meta");
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  const late = e.ranking[0]!;
  const [fema, insurers, premium, past] = late.rows;
  const all = e.bands[0]!, recent = e.bands[1]!;
  const top = Math.max(...e.bands.flatMap((b) => b.rates.map(num)));
  const r = e.replay;
  const rises = e.bands.every((p) => p.rates.every((x, i) => i === 0 || num(x) > num(p.rates[i - 1]!)));

  return (
    <div className="page evidence">
      <h1>Evidence and decisions</h1>
      <p className="lede">The score ranks past losses about as well as insurers' own fire scores. That test looks back, so it can't show how the score will do on new fires. Two other tests fail, and a fire alert failed badly enough to cut.</p>

      <table className="data checks">
        <thead><tr><th scope="col">Test</th><th scope="col">Pass mark</th><th scope="col">Result</th><th scope="col">Verdict</th></tr></thead>
        <tbody>
          <tr><th scope="row">Ranks past losses, {late.period}</th><td>At least the insurers' {insurers!.gini.v}</td><td>{fema!.gini.v}, ranges overlap</td><td><Mark pass={num(fema!.gini) >= num(insurers!.gini)} /></td></tr>
          <tr><th scope="row">Loaded totals match the state's</th><td>All {e.totals.compared.v} totals</td><td>{e.totals.equal.v} match</td><td><Mark pass={num(e.totals.equal) === num(e.totals.compared)} /></td></tr>
          <tr><th scope="row">Loss rises with each band</th><td>Every step</td><td>{rises ? "It does, in both periods" : "It doesn't in every period"}</td><td><Mark pass={rises} /></td></tr>
          <tr><th scope="row">Order holds without any one large loss</th><td>All {e.leaveOneOut.tested.v} ZIP codes</td><td>Breaks for {e.leaveOneOut.broken.v}</td><td><Mark pass={num(e.leaveOneOut.broken) === 0} /></td></tr>
          <tr><th scope="row">Paradise, the largest loss, is in a high band</th><td>No mark set</td><td>Band {e.paradise.band.v} of 5</td><td><Mark pass={num(e.paradise.band) >= 4}>{num(e.paradise.band) >= 4 ? "Hit" : "Miss"}</Mark></td></tr>
          <tr><th scope="row">Fire alert warns early</th><td>{r.passEarly.v} of fires</td><td>{r.early.v}</td><td><Mark pass={num(r.early) >= num(r.passEarly)} /></td></tr>
        </tbody>
      </table>

      <section id="ranking">
        <h2>The FEMA score ranks past losses about as well as insurers' fire scores</h2>
        <p>The measure is the Gini coefficient. It asks whether the ZIP codes ranked highest had the most loss per dollar insured. Lines show a 90% range.</p>
        <p><strong>This test looks back.</strong> FEMA's file is dated December 2025, after these losses, so it may contain hindsight. The insurers' scores came before them. The <a href="#frozen">frozen scores</a> allow a fairer test on losses that the state hasn't published yet.</p>
        {e.ranking.map((p) => (
          <div key={p.period}>
            <h3>Losses in {p.period}</h3>
            <RankingChart rows={p.rows} period={p.period} />
            <details>
              <summary>Table of values</summary>
              <table className="data"><thead><tr><th scope="col">Score</th><th scope="col">Gini</th><th scope="col">90% range</th></tr></thead>
                <tbody>{p.rows.map((x) => <tr key={x.name}><th scope="row">{x.name}</th><td>{x.gini.v}</td><td>{range(x)}</td></tr>)}</tbody></table>
            </details>
          </div>
        ))}
        <ul>
          <li><strong>It doesn't beat insurers.</strong> Over the longer period, it scored {e.ranking[1]!.rows[0]!.gini.v} against their {e.ranking[1]!.rows[1]!.gini.v}. Premium per dollar insured had the best estimate, at {premium!.gini.v}. Treat this score as a second opinion from public data.</li>
          <li><strong>Recent losses were a poor guide,</strong> at {past!.gini.v}. Below zero is worse than a random order. Many ZIP codes tied at no losses, and the test put those in random order.</li>
        </ul>
        <Sources of={[e.ranking]} />
      </section>

      <section id="bands">
        <h2>Loss rises with each band, but the middle bands are shaky</h2>
        <p>Yearly catastrophe loss for each $1,000 insured:</p>
        <table className="data bands">
          <thead><tr><th scope="col">Band</th><th scope="col">{all.period}</th><th scope="col">{recent.period}</th></tr></thead>
          <tbody>{[0, 1, 2, 3, 4].map((i) => (
            <tr key={i}><th scope="row">{i + 1}</th>{[all, recent].map((b) => (
              <td key={b.period}><span className="bar-cell"><i style={{ width: `${(num(b.rates[i]!) / top) * 100}%`, background: `var(--band-${i + 1})` }} /><span>${b.rates[i]!.v}</span></span></td>
            ))}</tr>
          ))}</tbody>
        </table>
        <h3>Failures in the band test</h3>
        <ul>
          <li><strong>Bands 3 and 4 swap places</strong> when ZIP code <Link href={`/zip/${e.leaveOneOut.zipA.v}`}>{e.leaveOneOut.zipA.v}</Link> or <Link href={`/zip/${e.leaveOneOut.zipB.v}`}>{e.leaveOneOut.zipB.v}</Link> is removed. Without {e.leaveOneOut.rows[0]!.zip}, band 3 is ${e.leaveOneOut.rows[0]!.rates[2]!.v} and band 4 is ${e.leaveOneOut.rows[0]!.rates[3]!.v}.</li>
          <li><strong><Link href="/zip/95969">Paradise</Link> is only band {e.paradise.band.v}.</strong> It holds {e.paradise.share.v} of all catastrophe loss in the file. The app says "Check," not "Refer."</li>
          <li><strong>The ranking rests on a few fires.</strong> One year, 2018, holds {e.share2018.v} of the loss.</li>
        </ul>
        <p>The band cutoffs were set before the build and stayed the same after these results.</p>
        <h3>What the rule costs a reviewer</h3>
        <p>Across California, {e.closerLook.zipShare.v} of ZIP codes need a closer look. They hold {e.closerLook.valueShare.v} of insured value and {e.closerLook.lossShare.v} of catastrophe loss. That is a wide net, so the app sorts the most urgent first.</p>
        <div className="scroll" tabIndex={0} role="region" aria-label="Share of ZIP codes by action">
          <table className="data"><thead><tr><th scope="col">Action</th><th scope="col">ZIP codes</th><th scope="col">Share</th><th scope="col">Insured value</th><th scope="col">Cat. loss</th></tr></thead>
            <tbody>{e.actions.map((a) => <tr key={a.action}><th scope="row">{a.action}</th><td>{a.zips.v}</td><td>{a.zipShare.v}</td><td>{a.valueShare.v}</td><td>{a.lossShare.v}</td></tr>)}</tbody></table>
        </div>
        <p>The {e.counts.cantScore.v} ZIP codes without a score hold {e.cantScoreValue.v} of insured value. The Census maps no area for them.</p>
        <Sources of={[e.totals, e.bands, e.leaveOneOut, e.paradise, e.share2018, e.actions, e.closerLook, e.counts, e.cantScoreValue]} />
      </section>

      <section id="replay">
        <h2>The live-fire alert failed, so it was cut</h2>
        <p>Before building an alert, I replayed NASA's 2018 to 2021 fire outlines as if they were live. I wrote down the alert rule and the pass marks first.</p>
        <div className="scroll" tabIndex={0} role="region" aria-label="Replay test results">
          <table className="data"><thead><tr><th scope="col">Measure</th><th scope="col">Pass mark</th><th scope="col">Result</th><th scope="col">Verdict</th></tr></thead>
            <tbody>
              <tr><th scope="row">Home-destroying fires flagged at least 6 hours before peak growth</th><td>{r.passEarly.v} or more</td><td>{r.early.v}</td><td><Mark pass={num(r.early) >= num(r.passEarly)} /></td></tr>
              <tr><th scope="row">Flagged fires that destroyed no homes</th><td>Under {r.passFalse.v}</td><td>{r.noHomes.v}</td><td><Mark pass={num(r.noHomes) < num(r.passFalse)} /></td></tr>
              <tr><th scope="row">Destroyed homes whose ZIP code was flagged in time</th><td>No mark set</td><td>{r.warned.v}, at most {r.possibly.v}</td><td>Not scored</td></tr>
            </tbody></table>
        </div>
        <p>One fire dominates the home counts. In the 2018 Camp Fire, {Math.round(num(r.campInFirst) * 100)}% of destroyed homes were already inside the first satellite record. Across all the fires, that share was {r.inFirst.v}. Without the Camp Fire, {r.warnedNoCamp.v} of destroyed homes were in a ZIP code flagged in time, and at most {r.possiblyNoCamp.v}.</p>
        <p>Faster processing isn't enough: with a 4-hour delay instead of 7, the first result rises only to {r.early4h.v}.</p>
        <p>The <Link href="/fires">live fire page</Link> uses the same feed as labeled context.</p>
        <Sources of={[r]} />
      </section>

      <section id="v1">
        <h2>Version 1 counted five years of fires twice</h2>
        <p>Version 1 showed {e.v1.shown.v} satellite fire detections. The raw files hold {e.v1.raw.v}. It counted {e.v1.doubled.v} of {e.v1.years.v} years twice, which overstated the total by {e.v1.over.v}.</p>
        <DoubleCountChart rows={e.v1.rows} />
        <details><summary>Table of values</summary>
          <table className="data"><thead><tr><th scope="col">Year</th><th scope="col">Raw files</th><th scope="col">v1 app</th></tr></thead>
            <tbody>{e.v1.rows.map((y) => <tr key={y.year}><th scope="row">{y.year}</th><td>{y.raw.v}</td><td>{y.shown.v}</td></tr>)}</tbody></table></details>
        <p>The double count also moved the peak year to 2021. The real peak was 2020. Version 1 then gave each detection a made-up dollar loss. Version 2 uses losses that insurers reported to the state, and it checks every total against the state's own.</p>
        <Sources of={[e.v1]} />
      </section>

      <section id="decisions">
        <h2>Five decisions</h2>
        <ol className="decisions">{DECISIONS(e).map((d) => (
          <li key={d.what}><h3>{d.what}</h3><p className="options">Options: {d.options}.</p><p>{d.why}</p></li>
        ))}</ol>
        <h3>The satellite test behind decision 3</h3>
        <div className="scroll" tabIndex={0} role="region" aria-label="Satellite test results">
          <table className="data"><thead><tr><th scope="col">Losses</th><th scope="col" className="left">Score</th><th scope="col">Gini</th><th scope="col">Gain over FEMA</th><th scope="col">90% range</th></tr></thead>
            <tbody>{e.satellite.flatMap((p) => p.rows.map((x) => <tr key={p.period + x.name}><td>{p.period}</td><th scope="row">{x.name}</th><td>{x.gini.v}</td><td>{x.gain.v}</td><td>{x.gainLow.v} to {x.gainHigh.v}</td></tr>))}</tbody></table>
        </div>
        <Sources of={[e.house, e.satellite, e.paradise, e.share2018, e.replay]} />
      </section>

      <section id="ai">
        <h2>How AI was used</h2>
        <h3>In this build</h3>
        <p>Claude Code ran the data tests, then wrote the pipeline, the app, and the first drafts of the documents from a written plan. The plan fixed the band rule before the build, and I set the alert's pass marks before that test ran. Automated tests compare the data with the state's totals, and the test results on this page with their results files.</p>
        <p>Inside the app, AI does one job: it drafts the explanation in the referral memo. It never sees a figure, and the app fills in each one.</p>
        <h3>In the May 2026 team project</h3>
        <p>I wrote a playbook of 21 ready-to-use Claude setups and shared it with my teammates. I also coached them on using AI in the work they already owned. In December 2026, I turned that work into four reusable Claude skills. The first two come from the playbook, and the other two come from what I did on the project:</p>
        <ul>
          <li><strong>Sprint toolkit:</strong> a 10-minute planning script, stories, a demo script, and a retrospective.</li>
          <li><strong>Customer feedback loop:</strong> capture feedback, re-rank the backlog, and say what changed.</li>
          <li><strong>Dataset cleaning check:</strong> totals, duplicates, date overlap, and boundaries. The example is version 1's double count.</li>
          <li><strong>Replit feature prompt:</strong> turns a user story into a build prompt with acceptance checks.</li>
        </ul>
        <p className="sources">Sources: the playbook file dated May 7, 2026, and my own account of the sharing and the coaching. The skills are labeled "Rebuilt Dec 2026" in the <code>ai-enablement</code> folder.</p>
      </section>

      <section id="frozen">
        <h2>The scores are frozen, so later losses can prove them wrong</h2>
        <p>The state's next file should add losses from 2024 and 2025. These scores were fixed on {longDate(meta.scoredOn)}, before that release. Anyone can compare the file with its fingerprint. That test is fairer, not perfect: FEMA's file could already reflect some fires from those years.</p>
        <dl className="dates">
          <div><dt>File</dt><dd><a href="/data/scores_v2.json">scores_v2.json</a>, version {meta.version}</dd></div>
          <div><dt>SHA-256</dt><dd>{live.state === "failed" ? "The app couldn't check it. Reload the page to try again." : <code className="hash">{live.state === "ready" ? live.value.sha256 : "Loading…"}</code>}</dd></div>
          <div><dt>Matches the published fingerprint</dt><dd>{live.state === "ready" ? <Mark pass={live.value.hashMatches}>{live.value.hashMatches ? "Yes" : "No"}</Mark> : live.state === "failed" ? "Not checked" : "Checking…"}</dd></div>
        </dl>
      </section>

      <section id="not-tested">
        <h2>Not tested</h2>
        <ul>
          <li>No underwriter has been interviewed, and none has used this app.</li>
          <li>The AI version of the memo is untested, because I had no key for it. The standard template passed {e.memo.passed.v} of {e.memo.tested.v} test memos. <a href={`/results/${e.memo.passed.file}`}>Read them</a>.</li>
          <li>The app doesn't know whether FEMA's inputs include fires from the test years.</li>
          <li>The pass marks are my own proposals, not industry standards.</li>
        </ul>
      </section>
    </div>
  );
}

export default function EvidencePage() {
  const e = useJson<Evidence>("/data/evidence.json");
  if (e.state === "loading") return <div className="page" aria-busy="true"><p className="quiet">Loading the test results…</p></div>;
  if (e.state === "failed") return <div className="page"><h1>The test results didn't load</h1><p>Reload the page to try again.</p></div>;
  return <Page e={e.value} />;
}
