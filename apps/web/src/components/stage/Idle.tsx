import { Play, Search } from "lucide-react";
import type { MediaItem, Me } from "@friends/shared";
import { usePresence } from "../../lib/presence";
import { KIND_LABEL } from "../../lib/media";

const SHOWN = 5;

/** Names as a sentence: "Sam", "Sam and Alex", "Sam, Alex and 3 others". */
function names(list: string[]) {
  if (list.length <= 2) return list.join(" and ");
  if (list.length === 3) return `${list[0]}, ${list[1]} and ${list[2]}`;
  return `${list[0]}, ${list[1]} and ${list.length - 2} others`;
}

/**
 * The stage with nothing on: who's here, a way to find something, and what played last to put back on.
 * Takes the room's glow rather than going black, so the lounge still looks lived in.
 */
export function IdleStage({ me, recent, canQueue, onReplay }: {
  me: Me;
  recent: MediaItem[];
  canQueue: boolean;
  onReplay: (id: string) => void;
}) {
  const people = usePresence().filter((p) => p.id !== me.id);
  // Recent, without repeats of the same video.
  const last: MediaItem[] = [];
  for (const item of recent) {
    if (last.length === 3) break;
    if (!last.some((x) => x.ref === item.ref && x.kind === item.kind)) last.push(item);
  }
  const find = () => {
    const input = document.getElementById("add-input");
    input?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    input?.focus({ preventScroll: true });
  };

  return (
    <div className="stage-idle idle-room">
      <div className="idle-here">
        {people.length > 0 && (
          <span className="idle-faces" aria-hidden>
            {people.slice(0, SHOWN).map((p) => <img key={p.id} src={p.avatarUrl} alt="" width={28} height={28} className="stack-face" />)}
          </span>
        )}
        <span>{people.length === 0 ? "No one else is here" : `${names(people.map((p) => p.name))} ${people.length === 1 ? "is" : "are"} here`}</span>
      </div>
      <h1>Nothing playing</h1>
      {canQueue && (
        <button className="btn btn-primary" onClick={find} aria-keyshortcuts="/"><Search aria-hidden />Search or paste a link</button>
      )}
      {canQueue && last.length > 0 && (
        <div className="idle-recent">
          <h2>Play again</h2>
          <ul>
            {last.map((item) => (
              <li key={item.id}>
                <button className="idle-item" onClick={() => onReplay(item.id)} aria-label={`Play ${item.title} again`}>
                  {item.thumbnail ? <img src={item.thumbnail} alt="" loading="lazy" /> : <span className="idle-thumb" aria-hidden />}
                  <span className="idle-text">
                    <span className="idle-title">{item.title}</span>
                    <span className="idle-meta">{item.author?.replace(/ - Topic$/, "") ?? KIND_LABEL[item.kind]}</span>
                  </span>
                  <Play className="idle-play" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
