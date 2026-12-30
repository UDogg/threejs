import React, { useEffect, useState, useSyncExternalStore } from "react";

import { EGGS, eggs } from "../lib/eggs";

const total = Object.keys(EGGS).length;

// Says so when a hidden joke has been found.
export function JokeFound() {
  const { found, last } = useSyncExternalStore(eggs.subscribe, eggs.getSnapshot);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!last) return;
    setShown(true);
    const hide = setTimeout(() => setShown(false), 4500);
    return () => clearTimeout(hide);
  }, [last]);
  return (
    <p className={`joke-found ${shown ? "is-shown" : ""}`} role="status">
      {last && <>You found a hidden joke. {found.length === total ? "That is all of them!" : `${found.length} of ${total}, hints are in the footer.`}</>}
    </p>
  );
}

export function JokeScore() {
  const { found } = useSyncExternalStore(eggs.subscribe, eggs.getSnapshot);
  return (
    <details className="jokes">
      <summary>Hidden jokes found: {found.length} of {total}</summary>
      <ul>
        {Object.entries(EGGS).map(([id, hint]) => <li key={id} className={found.includes(id) ? "is-found" : ""}>{hint}{found.includes(id) && <span className="sr-only"> Found.</span>}</li>)}
      </ul>
    </details>
  );
}
