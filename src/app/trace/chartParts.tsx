import type { ReactNode } from 'react';

export interface Part {
  value: number;
  color: string;
  tip: string;
}

/** Whether a key opens a chart dot drawn with the button role: Enter and Space, as a button answers. */
export function dotKey(key: string): boolean {
  return key === 'Enter' || key === ' ';
}

/** The smallest of 1, 2 or 5 times a power of ten that is at least `value`; 1 for zero or less. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((k) => k * power).find((step) => step >= value) ?? power * 10;
}

export function Card({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {note && <p>{note}</p>}
      {children}
    </section>
  );
}

/** One row of a bar: its parts laid end to end, scaled to `max`, with a label at the right. */
export function Bar({ name, parts, max, label }: { name: string; parts: Part[]; max: number; label: string }) {
  return (
    <div className="bar">
      <span>{name}</span>
      <div className="bar-track">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <i key={p.tip} title={p.tip} style={{ width: `${(100 * p.value) / max}%`, background: p.color }} />
          ))}
      </div>
      <span>{label}</span>
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="legend-key">
      {items.map(([color, label]) => (
        <span key={label}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

export function TableToggle({ children }: { children: ReactNode }) {
  return (
    <details>
      <summary>Show as a table</summary>
      {children}
    </details>
  );
}
