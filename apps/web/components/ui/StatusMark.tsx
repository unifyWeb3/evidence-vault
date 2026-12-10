export function StatusMark({ state, label }: { state: string; label?: string }) {
  const normalized = state.toUpperCase();
  let className = "state";
  if (normalized === "MATCH" || normalized === "DONE" || normalized === "PUBLISHED") {
    className += " state-match";
  } else if (normalized === "HASH_MISMATCH" || normalized === "FAILED" || normalized === "REVERTED") {
    className += " state-mismatch";
  } else if (normalized === "PREIMAGE_UNAVAILABLE" || normalized === "STALE" || normalized === "PENDING") {
    className += " state-unavailable";
  } else if (normalized === "ARC_UNREACHABLE" || normalized === "UNAVAILABLE") {
    className += " state-unreachable";
  } else if (normalized === "ACTIVE" || normalized === "RUNNING" || normalized === "CHECKING") {
    className += " state-pending";
  }
  return (
    <span className={className}>
      {label ?? normalized}
    </span>
  );
}
