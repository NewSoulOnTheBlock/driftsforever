type SeaNode = { style: React.CSSProperties };

const HOME: SeaNode[] = [
  { style: { left: "6%", width: "2px", height: "2px", background: "var(--seafoam)", animationDuration: "26s,4s", animationDelay: "0s,1s" } },
  { style: { left: "14%", animationDuration: "32s,5s", animationDelay: "3s,0s" } },
  { style: { left: "22%", width: "2px", height: "2px", background: "var(--pink)", animationDuration: "29s,6s", animationDelay: "8s,2s" } },
  { style: { left: "31%", animationDuration: "35s,4s", animationDelay: "1s,1s" } },
  { style: { left: "39%", width: "4px", height: "4px", background: "var(--seafoam)", animationDuration: "24s,7s", animationDelay: "6s,0s" } },
  { style: { left: "47%", animationDuration: "31s,5s", animationDelay: "12s,3s" } },
  { style: { left: "55%", width: "2px", height: "2px", animationDuration: "28s,4s", animationDelay: "2s,1s" } },
  { style: { left: "63%", background: "var(--cyan)", animationDuration: "34s,6s", animationDelay: "9s,0s" } },
  { style: { left: "71%", width: "2px", height: "2px", background: "var(--pink)", animationDuration: "27s,5s", animationDelay: "4s,2s" } },
  { style: { left: "79%", animationDuration: "33s,4s", animationDelay: "11s,1s" } },
  { style: { left: "86%", width: "4px", height: "4px", background: "var(--seafoam)", animationDuration: "25s,7s", animationDelay: "7s,0s" } },
  { style: { left: "93%", animationDuration: "30s,5s", animationDelay: "5s,2s" } },
  { style: { left: "50%", width: "2px", height: "2px", background: "var(--lilac)", animationDuration: "36s,6s", animationDelay: "14s,1s" } },
  { style: { left: "18%", background: "var(--cyan)", animationDuration: "29s,4s", animationDelay: "10s,0s" } },
];

const CODEX: SeaNode[] = [
  { style: { left: "12%", animationDuration: "30s,5s", animationDelay: "2s,0s" } },
  { style: { left: "34%", width: "2px", height: "2px", background: "var(--seafoam)", animationDuration: "33s,6s", animationDelay: "7s,1s" } },
  { style: { left: "58%", background: "var(--pink)", animationDuration: "28s,4s", animationDelay: "4s,2s" } },
  { style: { left: "77%", width: "4px", height: "4px", background: "var(--seafoam)", animationDuration: "26s,7s", animationDelay: "9s,0s" } },
  { style: { left: "90%", animationDuration: "31s,5s", animationDelay: "1s,1s" } },
];

export default function Sea({ variant = "home" }: { variant?: "home" | "codex" }) {
  const nodes = variant === "codex" ? CODEX : HOME;
  return (
    <div className="sea" aria-hidden="true">
      {nodes.map((n, i) => (
        <i key={i} style={n.style} />
      ))}
    </div>
  );
}
