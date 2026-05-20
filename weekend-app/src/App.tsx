import { useEffect, useRef, useState } from "react";

type Parts = {
  isWeekend: boolean;
  weekday: string;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  millis: number;
};

const TZ = "America/Los_Angeles";
// Weekend = Saturday 00:00 → Monday 00:00 (PT). The moment Friday ends.
const WEEKEND_START_DAY = 6; // Saturday
const WEEKEND_START_HOUR = 0; // midnight

const WEEKDAY_TO_NUM: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

type PtParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
  dayOfWeek: number;
};

function getPacificParts(d: Date): PtParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    weekday: "long",
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  // Intl returns "24" instead of "00" for midnight in en-US hour12=false.
  const rawHour = parts.hour;
  const hour = rawHour === "24" ? 0 : Number(rawHour);
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: parts.weekday,
    dayOfWeek: WEEKDAY_TO_NUM[parts.weekday] ?? 0,
  };
}

// Given a wall-clock date/time in Pacific, return the equivalent UTC ms.
// Uses two iterations to handle DST cleanly (offset stable on either side).
function pacificWallToUTCMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): number {
  const desired = Date.UTC(year, month - 1, day, hour, minute, second);
  let utcMs = desired;
  for (let i = 0; i < 3; i++) {
    const pt = getPacificParts(new Date(utcMs));
    const ptAsUtc = Date.UTC(
      pt.year,
      pt.month - 1,
      pt.day,
      pt.hour,
      pt.minute,
      pt.second,
    );
    const diff = desired - ptAsUtc;
    if (diff === 0) break;
    utcMs += diff;
  }
  return utcMs;
}

function addDaysInPacific(pt: PtParts, days: number): PtParts {
  // Move forward `days` calendar days in PT by jumping ~24h at a time then
  // re-reading PT parts (handles DST spring-forward/fall-back safely).
  let probeMs = Date.UTC(pt.year, pt.month - 1, pt.day, 12, 0, 0);
  probeMs += days * 86_400_000;
  return getPacificParts(new Date(probeMs));
}

function nextFridayFivePMPacificMs(nowMs: number): number {
  const pt = getPacificParts(new Date(nowMs));
  let delta = (WEEKEND_START_DAY - pt.dayOfWeek + 7) % 7;
  if (delta === 0 && pt.hour >= WEEKEND_START_HOUR) delta = 7;
  const target = addDaysInPacific(pt, delta);
  return pacificWallToUTCMs(target.year, target.month, target.day, WEEKEND_START_HOUR, 0, 0);
}

function nextMondayMidnightPacificMs(nowMs: number): number {
  const pt = getPacificParts(new Date(nowMs));
  let delta = (1 - pt.dayOfWeek + 7) % 7;
  if (delta === 0) delta = 7;
  const target = addDaysInPacific(pt, delta);
  return pacificWallToUTCMs(target.year, target.month, target.day, 0, 0, 0);
}

function isWeekendInPacific(pt: PtParts): boolean {
  // Weekend in PT = Saturday or Sunday.
  return pt.dayOfWeek === 6 || pt.dayOfWeek === 0;
}

function computeParts(now: Date): Parts {
  const nowMs = now.getTime();
  const pt = getPacificParts(now);
  const weekend = isWeekendInPacific(pt);
  const targetMs = weekend
    ? nextMondayMidnightPacificMs(nowMs)
    : nextFridayFivePMPacificMs(nowMs);
  const ms = Math.max(0, targetMs - nowMs);
  return {
    isWeekend: weekend,
    weekday: pt.weekday,
    days: Math.floor(ms / 86_400_000),
    hours: Math.floor((ms % 86_400_000) / 3_600_000),
    minutes: Math.floor((ms % 3_600_000) / 60_000),
    seconds: Math.floor((ms % 60_000) / 1_000),
    millis: ms % 1000,
  };
}

function padded(n: number, width = 3): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, "0");
}

function NumberCell({ value, width = 3 }: { value: number; width?: number }) {
  const text = padded(value, width);
  let stillLeading = true;
  return (
    <span className="num">
      {Array.from(text).map((ch, i) => {
        const isFaded = stillLeading && ch === "0" && i < text.length - 1;
        if (!isFaded) stillLeading = false;
        return (
          <span key={i} className={isFaded ? "digit dim" : "digit"}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

export default function App() {
  const [parts, setParts] = useState<Parts>(() => computeParts(new Date()));
  const [paused, setPaused] = useState(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    let mounted = true;
    const loop = () => {
      if (!mounted) return;
      setParts(computeParts(new Date()));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      mounted = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [paused]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  };

  return (
    <div className="page">
      <video
        className="bg-video"
        src="/bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <div className="bg-overlay" aria-hidden="true" />

      {/* Title + countdown, all right-aligned in the column above the burner. */}
      <div className="abovestack">
        <h1 className="title" aria-label="Weekend">
          Weekend
        </h1>

        <section className="block" aria-live="polite">
          <div className="day-line">{parts.weekday}</div>

          <div className="rows">
            {parts.isWeekend ? (
              <>
                <div className="row">
                  <NumberCell value={parts.hours} />
                  <span className="label">hours</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.minutes} />
                  <span className="label">minutes</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.seconds} />
                  <span className="label">seconds</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.millis} />
                  <span className="label">millisec</span>
                </div>
                <div className="row note">
                  <span className="label small">until Monday</span>
                </div>
              </>
            ) : (
              <>
                <div className="row">
                  <NumberCell value={parts.days} />
                  <span className="label">days</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.hours} />
                  <span className="label">hours</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.minutes} />
                  <span className="label">minutes</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.seconds} />
                  <span className="label">seconds</span>
                </div>
                <div className="row">
                  <NumberCell value={parts.millis} />
                  <span className="label">millisec</span>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <footer className="foot">
        <button
          className="ctrl"
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume countdown" : "Pause countdown"}
          title={paused ? "play" : "pause"}
        >
          {paused ? "▶" : "■"}
        </button>
        <button
          className="ctrl"
          type="button"
          onClick={toggleFullscreen}
          aria-label="Enter fullscreen"
          title="fullscreen"
        >
          ⛶
        </button>
        <span className="link credit">Designed by Severus Nigel</span>
      </footer>
    </div>
  );
}
