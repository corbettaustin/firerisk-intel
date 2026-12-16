import { useMemo, useState } from "react";
import { Link } from "wouter";
import { bounds, boxGapKm, centroid, distanceKm, inCalifornia, nearestZip } from "../shared/geo";
import type { Band, FireResponse, ShapesFile } from "../shared/types";
import { useData, useJson } from "./data";
import { FireMap } from "./FireMap";
import { acres, clock, countyName, passLabel } from "./format";
import { BandTag } from "./ui";

const NEAR_KM = 10;

function Status({ feed }: { feed: FireResponse }) {
  if (feed.state === "unavailable") {
    return (
      <div className="status problem" role="status">
        <p><strong>NASA feed unavailable.</strong> The last call failed and the app has no saved result. The bands and actions don't use this feed, so nothing else changes. Try again in a few minutes.</p>
      </div>
    );
  }
  return (
    <div className={feed.state === "saved" ? "status problem" : "status"} role="status">
      {feed.state === "saved" && <p><strong>NASA's feed isn't responding.</strong> This is the last saved result, from {clock(feed.fetchedAt!)}.</p>}
      <p>
        {feed.lastPass && <><strong>Last satellite update:</strong> {passLabel(feed.lastPass)}. </>}
        {feed.state === "live" && <>The app got this from NASA on {clock(feed.fetchedAt!)}, and it checks again after 30 minutes.</>}
      </p>
    </div>
  );
}

function Fires({ feed, shapes }: { feed: FireResponse; shapes: ShapesFile["features"] }) {
  const { portfolio, byZip } = useData();
  const [selectedId, setSelected] = useState<string | null>(null);

  const bands = useMemo(() => new Map<string, Band | null>(portfolio.rows.map((r) => [r.zip, r.band])), [portfolio.rows]);
  const mine = useMemo(() => shapes.filter((s) => bands.has(s.properties.zip)).map((s) => ({ zip: s.properties.zip, area: s.geometry, box: bounds(s.geometry) })), [shapes, bands]);
  const noShape = portfolio.rows.length - mine.length;

  const inside = useMemo(() => feed.fires.filter((f) => inCalifornia(centroid(f.geometry))), [feed.fires]);
  const outside = feed.fires.length - inside.length;
  const list = useMemo(() => inside.map((fire) => {
    const box = bounds(fire.geometry);
    const near = mine.filter((z) => boxGapKm(box, z.box) <= NEAR_KM)
      .map((z) => ({ zip: z.zip, km: distanceKm(fire.geometry, z.area) })).filter((z) => z.km <= NEAR_KM).sort((a, b) => a.km - b.km);
    return { fire, near, place: nearestZip(fire.geometry, shapes) };
  }), [inside, mine, shapes]);
  const nearZips = useMemo(() => new Set(list.flatMap((f) => f.near.map((n) => n.zip))), [list]);
  const selected = inside.find((f) => f.id === selectedId) ?? null;
  const when = feed.state === "saved" ? "in the 7 days before that" : "in the last 7 days";
  const whose = portfolio.isSample ? "sample portfolio" : "portfolio";

  return (
    <>
      <Status feed={feed} />
      {feed.state !== "unavailable" && (
        <p className="answer">
          {inside.length === 0 ? <><strong>No tracked fires in California {when}.</strong> That is normal outside fire season.</>
            : <><strong>{inside.length === 1 ? "1 fire" : `${inside.length} fires`} tracked in California {when}.</strong>{" "}
              {nearZips.size === 0 ? `None is within 10 km of a ${whose} ZIP code.` : `${nearZips.size === 1 ? "1 ZIP code" : `${nearZips.size} ZIP codes`} in the ${whose} ${nearZips.size === 1 ? "is" : "are"} within 10 km.`}</>}
        </p>
      )}
      <div className="fires">
        <div className="map-wrap">
          <FireMap shapes={shapes} known={feed.state !== "unavailable"} fires={inside} portfolio={bands} near={nearZips} selected={selected} onSelect={setSelected} />
          {selected && <button type="button" className="map-back" onClick={() => setSelected(null)}>Show all of California</button>}
          <ul className="legend">
            <li><i style={{ background: "var(--accent)" }} />Fire</li>
            {([1, 2, 3, 4, 5] as Band[]).map((b) => <li key={b}><BandTag band={b} /></li>)}
            <li>Bands of {whose} ZIP codes</li>
          </ul>
        </div>
        <div>
          {list.length > 0 && (
            <ul className="fire-list">
              {list.map(({ fire, near, place }) => (
                <li key={fire.id} className={fire.id === selectedId ? "on" : undefined}>
                  <h2>{place ? <>Near {place.zip}, {countyName(byZip.get(place.zip)?.county ?? null)}</> : `Fire ${fire.id}`}</h2>
                  <p>{acres(fire.areaSqKm).toLocaleString("en-US")} acres. Last seen {passLabel(fire.pass)}.</p>
                  {near.length > 0 && <p>Within 10 km: {near.map((n, i) => <span key={n.zip}>{i > 0 && ", "}<Link href={`/zip/${n.zip}`}>{n.zip}</Link> ({n.km < 1 ? "under 1" : Math.round(n.km)} km)</span>)}</p>}
                  <button type="button" aria-label={`${fire.id === selectedId ? "Zoom out" : "Zoom to this fire"} near ${place?.zip ?? fire.id}, ${acres(fire.areaSqKm)} acres, last seen ${passLabel(fire.pass)}`} aria-pressed={fire.id === selectedId} onClick={() => setSelected(fire.id === selectedId ? null : fire.id)}>{fire.id === selectedId ? "Zoom out" : "Zoom to this fire"}</button>
                </li>
              ))}
            </ul>
          )}
          <p className="quiet">
            NASA tracks larger fires from satellite heat detections, about twice a day, and gives them numbers instead of names.
            Small fires are missing, and outlines can be off by several hundred meters.
            {outside > 0 && ` The search box also caught ${outside === 1 ? "1 fire" : `${outside} fires`} outside California, which the map leaves out.`}
            {feed.unreadable > 0 && ` ${feed.unreadable} of NASA's records couldn't be read, so a fire may be missing or its outline may be old.`}
            {noShape > 0 && ` ${noShape === 1 ? "1 ZIP code in the portfolio has" : `${noShape} ZIP codes in the portfolio have`} no mapped area, so the app can't check distance there.`}
          </p>
        </div>
      </div>
    </>
  );
}

export default function FiresPage() {
  const feed = useJson<FireResponse>("/api/fires");
  const shapes = useJson<ShapesFile>("/data/zip_shapes.json");
  return (
    <div className="page">
      <h1>Live fires in California</h1>
      <p className="context"><strong>Context, not an alert.</strong> I tested this feed as an early warning, and it failed. <Link href="/evidence#replay">See the test</Link></p>
      {shapes.state === "failed" ? <p className="problem">The map data didn't load. Reload the page to try again.</p>
        : feed.state === "loading" || shapes.state === "loading" ? <p className="quiet" aria-busy="true">Asking NASA for the latest fires…</p>
          : <Fires shapes={shapes.value.features} feed={feed.state === "ready" ? feed.value : { state: "unavailable", fetchedAt: null, lastPass: null, unreadable: 0, fires: [] }} />}
    </div>
  );
}
