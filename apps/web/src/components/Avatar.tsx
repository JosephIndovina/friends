import { useState } from "react";

/** A round avatar. With no picture, or one that won't load, it shows the person's initial instead. */
export function Avatar({ src, name, size = 32 }: { src: string; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="avatar avatar-initial" role="img" aria-label={name} title={name}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
        {[...name.trim()][0]?.toUpperCase() ?? "?"}
      </span>
    );
  }
  return <img className="avatar" src={src} alt="" width={size} height={size} loading="lazy" title={name} onError={() => setBroken(true)} />;
}
