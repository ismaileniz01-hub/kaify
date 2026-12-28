"use client";

import type { ReactNode } from "react";

/** Name on the left, figures on the right: the admin tables. */
export function AdminLines({
  rows,
  empty,
}: {
  rows: { key: string; left: ReactNode; right?: ReactNode; bad?: boolean }[];
  empty?: string;
}) {
  if (rows.length === 0) return empty ? <p className="ad-empty">{empty}</p> : null;
  return (
    <ul className="ad-lines">
      {rows.map((row) => (
        <li key={row.key} data-bad={row.bad || undefined}>
          <span>{row.left}</span>
          {row.right !== undefined ? <span className="ink-meta">{row.right}</span> : null}
        </li>
      ))}
    </ul>
  );
}
