const DEFAULT_BYTES = Array.from({ length: 64 }, (_, index) => (index * 7 + 3) % 16);

function nibbles(hash: string | null | undefined): number[] {
  if (!hash) return DEFAULT_BYTES;
  const clean = hash.replace(/^0x/i, "").toLowerCase();
  const values: number[] = [];
  for (const character of clean) {
    const value = Number.parseInt(character, 16);
    if (!Number.isNaN(value)) values.push(value);
  }
  return values.length > 0 ? values : DEFAULT_BYTES;
}

function level(value: number): number {
  if (value >= 13) return 4;
  if (value >= 9) return 3;
  if (value >= 5) return 2;
  return 1;
}

/**
 * A deterministic fingerprint of the 32-byte evidence commitment. Each nibble
 * of the hash maps to one cell, so the same commitment always renders the same
 * seal while a different commitment produces a visibly different one.
 */
export function HashSeal({
  hash,
  cells = 8,
  invert = false,
  className,
}: {
  hash?: string | null;
  cells?: number;
  invert?: boolean;
  className?: string;
}) {
  const values = nibbles(hash);
  const total = cells * cells;
  const classes = ["seal", invert ? "seal-invert" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={classes}
      style={{ gridTemplateColumns: `repeat(${cells}, minmax(0, 1fr))` }}
      role="img"
      aria-label="Deterministic fingerprint of the evidence commitment"
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={`seal-cell seal-level-${level(values[index % values.length])}`}
        />
      ))}
    </span>
  );
}
