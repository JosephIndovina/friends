import { useEffect, useRef, useState } from "react";
import { AppWindow, Download, MonitorUp, Plus, Radio, Square, X } from "lucide-react";
import { api } from "../../lib/api";
import { STREAM_MODES, useCast, type StreamMode } from "../../lib/cast";

/** Desktops the Friends Live app runs on. Everyone else streams from the browser. */
const APP_OS: "windows" | "linux" | null =
  typeof navigator === "undefined" || /Android|CrOS/i.test(navigator.userAgent) ? null
  : /Windows/i.test(navigator.userAgent) ? "windows"
  : /Linux/i.test(navigator.userAgent) ? "linux"
  : null;

type AppLinks = { linux: string | null; arch?: string | null; windows: string | null };

/** The installers for this computer's system. Browsers can't tell Linux distributions apart, so Linux gets both
 * packages, each named for the systems it installs on. */
function installers(links: AppLinks): Array<{ href: string; label: string }> {
  const all =
    APP_OS === "windows" ? [{ href: links.windows, label: "Download Friends Live" }]
    : APP_OS === "linux" ? [
        { href: links.linux, label: "Download for Ubuntu (.deb)" },
        { href: links.arch ?? null, label: "Download for Arch, CachyOS (.pkg.tar.zst)" },
      ]
    : [];
  return all.filter((d): d is { href: string; label: string } => Boolean(d.href));
}
type Launch = "idle" | "opening" | "opened" | "missing" | "error";

/** Opens friends:// without leaving the page. A hidden frame fails quietly when nothing handles the link. */
function openLink(url: string) {
  const f = document.createElement("iframe");
  f.style.display = "none";
  f.src = url;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 3000);
}

/** Hands a fresh one-time code to Friends Live (running in the tray or not); the app then asks what to stream, or,
 * if already live, switches to the new choice. Returns the code, to watch for the app picking it up. */
export async function launchFriendsLive(): Promise<string | null> {
  try {
    const { code } = await api<{ code: string }>("POST", "/api/cast/launch");
    openLink(`friends://live?code=${encodeURIComponent(code)}&server=${encodeURIComponent(location.origin)}`);
    return code;
  } catch {
    return null;
  }
}

/** Browsers can't ask whether an app is installed, so this browser remembers once Friends Live has answered. */
const INSTALLED_KEY = "friendsLiveInstalled";
function knownInstalled(): boolean {
  try {
    return localStorage.getItem(INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}
function rememberInstalled(on: boolean) {
  try {
    if (on) localStorage.setItem(INSTALLED_KEY, "1");
    else localStorage.removeItem(INSTALLED_KEY);
  } catch {
    /* this visit only */
  }
}

/** The Go live panel's app section: Start streaming hands a one-time code to Friends Live (running in the tray or
 * not), which then asks what to stream; Download gets the app. */
function AppLaunch({ links, onDone }: { links: AppLinks; onDone: () => void }) {
  const [state, setState] = useState<Launch>("idle");
  // Installed once Friends Live has answered a Start streaming from this browser (kept in this browser only).
  const [installed, setInstalled] = useState(knownInstalled);
  const timer = useRef<number | null>(null);

  useEffect(() => () => void (timer.current && clearInterval(timer.current)), []);

  const launch = async () => {
    if (timer.current) clearInterval(timer.current);
    setState("opening");
    const code = await launchFriendsLive();
    if (!code) {
      setState("error");
      return;
    }
    const started = Date.now();
    timer.current = window.setInterval(async () => {
      const r = await api<{ opened: boolean }>("GET", `/api/cast/launch/${encodeURIComponent(code)}`).catch(() => null);
      if (r?.opened) {
        clearInterval(timer.current!);
        setState("opened");
        rememberInstalled(true);
        setInstalled(true);
        setTimeout(onDone, 2500);
      } else if (Date.now() - started > 6000) {
        clearInterval(timer.current!);
        setState("missing");
        rememberInstalled(false);
        setInstalled(false);
      }
    }, 750);
  };

  // Only the installers for this computer's system: buttons until the app is known to be installed, then
  // small links for reinstalling.
  const downloads = installers(links);

  return (
    <div className="app-launch">
      <button className="btn btn-primary" disabled={state === "opening" || state === "opened"} onClick={launch}>
        <MonitorUp aria-hidden />{state === "opening" ? "Starting…" : "Start streaming"}
      </button>
      {state === "opened" && <p className="block-note" role="status">Choose a window in Friends Live.</p>}
      {state === "error" && <p className="field-error" role="alert">Couldn't start. Try again.</p>}
      {state === "missing" && <p className="field-error" role="alert">Friends Live didn't open. Install it, then try again.</p>}
      {downloads.map((d) => installed ? (
        <a key={d.href} className="app-redownload" href={d.href} download>{d.label}</a>
      ) : (
        <a key={d.href} className="btn btn-quiet" href={d.href} download>
          <Download aria-hidden />{d.label}
        </a>
      ))}
    </div>
  );
}

type CastState = ReturnType<typeof useCast>;

/** Your live streams, at the top of the Go live panel: Change window (Friends Live streams) and Stop for each, and
 * Add a stream, which opens the ways to start another below. */
function MyStreams({ cast, adding, setAdding }: { cast: CastState; adding: boolean; setAdding: (on: boolean) => void }) {
  const mine = cast.streams.filter((s) => s.mine && s.kind === "screen");
  const [asked, setAsked] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const changeWindow = async () => {
    setAsked(Boolean(await launchFriendsLive()));
  };
  const stop = async (id: string) => {
    setStopping(id);
    await cast.stop(id);
    setStopping(null);
  };
  return (
    <div className="my-streams">
      <div className="my-streams-head">
        <h2>Your streams</h2>
        <button className="icon-btn" aria-expanded={adding} aria-label={adding ? "Hide add a stream" : "Add a stream"}
          data-tip={adding ? undefined : "Add a stream"} onClick={() => setAdding(!adding)}>
          {adding ? <X aria-hidden /> : <Plus aria-hidden />}
        </button>
      </div>
      <ul>
        {mine.map((s, i) => {
          const name = mine.length > 1 ? `Your screen ${i + 1}` : "Your screen";
          return (
            <li key={s.id} className="my-stream">
              <span className="my-stream-text">
                <span className="my-stream-label"><span className="live-dot" aria-hidden />{name}</span>
                <span className="quiet">{[s.fromApp ? "Friends Live" : "This browser", s.mode, !s.audio && "No sound"].filter(Boolean).join(" · ")}</span>
              </span>
              {s.fromApp && (
                <button className="icon-btn" aria-label={`Change window for ${name}`} data-tip="Change window" onClick={changeWindow}>
                  <AppWindow aria-hidden />
                </button>
              )}
              <button className="icon-btn my-stream-stop" aria-label={`Stop ${name}`} data-tip="Stop streaming"
                disabled={stopping === s.id} onClick={() => stop(s.id)}>
                <Square aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {asked && <p className="block-note" role="status">Choose a window in Friends Live.</p>}
    </div>
  );
}

function readMode(): StreamMode {
  try {
    const saved = JSON.parse(localStorage.getItem("streamMode") ?? "null") as StreamMode | null;
    if (saved && saved.width && saved.fps && saved.kbps) return saved;
  } catch {
    /* default */
  }
  return STREAM_MODES[0]!;
}

const RES = [
  { label: "720p", width: 1280, height: 720 },
  { label: "1080p", width: 1920, height: 1080 },
  { label: "1440p", width: 2560, height: 1440 },
] as const;

/** Go live with a chosen quality mode. Each extra click adds another screen. */
export function GoLive({ icon }: { icon?: boolean } = {}) {
  const cast = useCast();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<StreamMode>(readMode);
  const [custom, setCustom] = useState(() => ({ res: 1, fps: 60, mbps: 6 }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inBrowser, setInBrowser] = useState(APP_OS === null);
  // The app is offered only where this server has an installer for this OS; everywhere else Go live is the browser's.
  const [links, setLinks] = useState<AppLinks | null>(null);
  const appReady = Boolean(links && installers(links).length);
  // Known before the click, so the button can say what it'll do.
  useEffect(() => {
    if (!APP_OS || !cast.canStream) return;
    api<AppLinks>("GET", "/api/cast/app").then(setLinks, () => setLinks({ linux: null, windows: null }));
  }, [cast.canStream]);

  const root = useRef<HTMLDivElement>(null);
  // Your streams, from this browser or Friends Live: the panel lists them with Change window and Stop.
  const mine = cast.streams.filter((s) => s.mine && s.kind === "screen").length;
  // Friends Live streams one window at a time, so Add a stream only offers it while it isn't live (Change window
  // covers the rest).
  const appLive = cast.streams.some((s) => s.mine && s.fromApp);
  // While live, the ways to start another stream stay hidden until Add a stream. Closing the panel hides them again.
  const [adding, setAdding] = useState(false);
  const showStart = mine === 0 || adding;
  // The browser's quality modes need the room; otherwise the panel stays narrow.
  const showModes = showStart && (inBrowser || !appReady);
  useEffect(() => {
    if (!open) setAdding(false);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!cast.canStream) return null;
  if (!cast.supported) return icon ? null : <span className="quiet go-live-note">Going live works from a desktop browser.</span>;

  const customMode = (): StreamMode => {
    const r = RES[custom.res]!;
    return { id: "custom", label: "Custom", detail: `${r.label} · ${custom.fps} fps · ${custom.mbps} Mbps`, width: r.width, height: r.height, fps: custom.fps, kbps: custom.mbps * 1000, hint: custom.fps <= 15 ? "detail" : "motion" };
  };

  const start = async () => {
    const m = mode.id === "custom" ? customMode() : mode;
    try {
      localStorage.setItem("streamMode", JSON.stringify(m));
    } catch {
      /* this visit only */
    }
    setBusy(true);
    setError(null);
    const err = await cast.goLive(m);
    setBusy(false);
    if (err) setError(err);
    else setOpen(false);
  };

  // Go live always opens the panel, the one place for streaming: while live, your streams (Change window, Stop,
  // Add a stream); otherwise Start streaming (the app), Download Friends Live, or stream from this browser.
  const label = mine ? "Streaming" : "Go live";
  const toggle = () => setOpen(!open);

  return (
    <div className="sources go-live" ref={root}>
      {icon ? (
        <button className={`icon-btn${mine ? " is-live" : ""}`} aria-expanded={open} disabled={!cast.available} onClick={toggle}
          aria-label={label} data-label={mine ? "Live" : "Go live"} data-tip={cast.available ? label : "Connecting to the stage…"}>
          <Radio aria-hidden />
        </button>
      ) : (
        <button className={`btn btn-s ${mine ? "btn-quiet" : "btn-primary"}`} aria-expanded={open} disabled={!cast.available} onClick={toggle}
          title={cast.available ? undefined : "Connecting to the stage…"}>
          <Radio aria-hidden />{label}
        </button>
      )}
      {open && (
        <div className={`stack-panel golive-panel${showModes ? "" : " is-compact"}`} role="dialog" aria-label="Go live">
          {/* While you're live the panel is your streams; Add a stream opens the ways to start another below. */}
          {mine > 0 && <MyStreams cast={cast} adding={adding} setAdding={setAdding} />}
          {showStart && appReady && (
            <>
              {mine === 0 ? <h2>Go live</h2> : <div className="panel-rule" role="separator" />}
              {!appLive && (
                <>
                  <AppLaunch links={links!} onDone={() => setOpen(false)} />
                  <div className="or-sep" role="separator"><span>or</span></div>
                </>
              )}
              <button className="btn btn-quiet browser-toggle" aria-expanded={inBrowser} onClick={() => setInBrowser(!inBrowser)}>
                {inBrowser ? "Hide browser streaming" : "Stream from this browser"}
              </button>
            </>
          )}
          {showModes && (
            <>
            {mine > 0 && !appReady && <div className="panel-rule" role="separator" />}
            <h2>Streaming mode</h2>
            <div className="modes" role="radiogroup" aria-label="Streaming mode">
              {[...STREAM_MODES, { id: "custom", label: "Custom", detail: customMode().detail } as StreamMode].map((m) => (
                <label key={m.id} className={`mode${mode.id === m.id ? " is-on" : ""}`}>
                  <input type="radio" name="stream-mode" checked={mode.id === m.id} onChange={() => setMode(m.id === "custom" ? customMode() : m)} />
                  <span className="mode-label">{m.label}</span>
                  <span className="quiet">{m.detail}</span>
                </label>
              ))}
            </div>
            {mode.id === "custom" && (
              <div className="custom-mode">
                <label className="field"><span>Resolution</span>
                  <select className="select" value={custom.res} onChange={(e) => setCustom({ ...custom, res: Number(e.target.value) })}>
                    {RES.map((r, i) => <option key={r.label} value={i}>{r.label}</option>)}
                  </select>
                </label>
                <label className="field"><span>Frame rate</span>
                  <select className="select" value={custom.fps} onChange={(e) => setCustom({ ...custom, fps: Number(e.target.value) })}>
                    {[15, 24, 30, 60].map((f) => <option key={f} value={f}>{f} fps</option>)}
                  </select>
                </label>
                <label className="field grow"><span>Bitrate: {custom.mbps} Mbps <span className="quiet">· your upload speed needs to be higher</span></span>
                  <input type="range" className="range" min={1} max={15} step={0.5} value={custom.mbps}
                    style={{ "--fill": `${((custom.mbps - 1) / 14) * 100}%` } as React.CSSProperties}
                    onChange={(e) => setCustom({ ...custom, mbps: Number(e.target.value) })} />
                </label>
              </div>
            )}
            <p className="block-note">For sound, share a screen or tab and turn on audio in the picker. A single window, Firefox and Safari share no sound. Everyone watching gets the quality you pick.</p>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button className="btn btn-primary" disabled={busy} onClick={start}><Radio aria-hidden />{busy ? "Choose what to share…" : "Choose screen and go live"}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
