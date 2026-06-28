"use client";

// contract copy widget. intentionally inert until $DRIFT is actually minted —
// no address is hard-coded here. when there is a real mark, source it from a
// server-provided env value, never a literal in the bundle.

export default function CopyCA() {
  return (
    <span className="ca" id="ca" title="not yet minted">
      not yet. the mark is unmade.
    </span>
  );
}
