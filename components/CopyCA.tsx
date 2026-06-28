"use client";

import { useState } from "react";

const CA = "gCXsAgMKJgV3D9aNTMVJUSQ1ohjD7xnXiwuys5npump";

export default function CopyCA() {
  const [label, setLabel] = useState(CA);

  function copy() {
    navigator.clipboard.writeText(CA);
    setLabel("kept. the deep remembers.");
    setTimeout(() => setLabel(CA), 1200);
  }

  return (
    <span className="ca" id="ca" title="click to copy" onClick={copy}>
      {label}
    </span>
  );
}
