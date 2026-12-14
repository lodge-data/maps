import React from "react";
import { Search, TrainFront, ArrowLeft, Info, Crosshair } from "lucide-react";
import { railColor, lines, clock, gap } from "./service.js";
export function Trains({
  info,
  setInfo,
  active,
  select,
  selected,
  at,
  follow,
  setFollow,
  map,
  all,
  late,
  setLate,
  group,
  setGroup,
  query,
  setQuery,
  shown,
  setSketch,
}) {
  return (
    <aside>
      <header>
        <TrainFront size={19} />
        <strong>Boston rail</strong>
        <button aria-expanded={info} onClick={() => setInfo(!info)}>
          Dec 9, 2026 <Info size={13} />
        </button>
      </header>
      {info && (
        <section className="source">
          Morning service · Eastern time. Data provided by MassDOT via{" "}
          <a href="https://performancedata.mbta.com/">MBTA LAMP</a>. Positions
          between stations are estimated along published tracks. Delay compares
          the last arrival with its schedule. Only matched intervals are shown.
          Bars show the number of trains at least three minutes late across the
          network each minute.
        </section>
      )}
      {active ? (
        <>
          <button className="back" onClick={() => select(null)}>
            <ArrowLeft size={15} /> All trains
          </button>
          {selected ? (
            <Details
              train={selected}
              at={at}
              follow={follow}
              track={() => {
                if (!follow && map)
                  map.jumpTo({
                    zoom: Math.max(14, map.getZoom()),
                    center: selected.position,
                  });
                setFollow(!follow);
              }}
            />
          ) : (
            <section>
              No recorded segment for this train at {clock(at)}. Scrub back or
              choose another train.
            </section>
          )}
        </>
      ) : (
        <>
          <section className="filter">
            <div className="summary">
              <b>{all.length} trains</b>
              <button aria-pressed={late} onClick={() => setLate(!late)}>
                {all.filter((r) => r.delay >= 180).length} late ≥ 3 min
              </button>
            </div>
            <div className="lines">
              {Object.entries(lines).map(([name, color]) => (
                <button
                  key={name}
                  style={{ "--lineColor": "rgb(" + color + ")" }}
                  aria-pressed={group === name}
                  onClick={() => setGroup(group === name ? null : name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <label className="search">
              <Search size={15} />
              <input
                type="search"
                placeholder="Train, station or destination"
                aria-label="Find train or station"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </section>
          <div className="caption">
            <span>{shown.length} shown</span>
            <span>Last arrival</span>
          </div>
          <div className="list">
            {shown.map((r) => (
              <button key={r.id} className="train" onClick={() => select(r)}>
                <i style={{ background: "rgb(" + railColor(r) + ")" }} />
                <span>
                  <strong>{r.label}</strong> · {r.destination}
                  <small>
                    {r.stopped ? "At " : "To "}
                    {r.stopped ? r.stop : r.next}
                  </small>
                </span>
                <em className={r.delay >= 180 ? "late" : ""}>{gap(r.delay)}</em>
              </button>
            ))}
            {!shown.length && (
              <section>
                No matching trains.{" "}
                <button
                  onClick={() => {
                    setGroup(null);
                    setLate(false);
                    setQuery("");
                    setSketch(null);
                  }}
                >
                  Clear filters
                </button>
              </section>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
function Details({ train: t, at, follow, track }) {
  const s = t.segment;
  return (
    <section className="details">
      <strong style={{ borderLeft: "4px solid rgb(" + railColor(t) + ")" }}>
        {t.line} · {t.label}
      </strong>
      <h2>{t.destination}</h2>
      <button className="follow" aria-pressed={follow} onClick={track}>
        <Crosshair size={16} />
        {follow ? "Following train" : "Follow train"}
      </button>
      <p>{t.stopped ? "At " + t.stop : "Estimated position to " + t.next}</p>
      <dl>
        <dt>Last stop</dt>
        <dd>{t.stop}</dd>
        <dt>Scheduled</dt>
        <dd>{clock(s.scheduled)}</dd>
        <dt>Arrived</dt>
        <dd>{clock(s.at)}</dd>
        <dt>Difference</dt>
        <dd className={t.delay >= 180 ? "late" : ""}>{gap(t.delay)}</dd>
        <dt>{at < s.leave ? "Departs" : "Departed"}</dt>
        <dd>{clock(s.leave)}</dd>
        <dt>Next stop</dt>
        <dd>{t.next}</dd>
        <dt>Arrives</dt>
        <dd>{clock(s.arrive)}</dd>
      </dl>
    </section>
  );
}
