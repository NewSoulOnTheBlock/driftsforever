// Drift's deep — a looping underwater current behind everything.
// Muted, autoplaying, loops forever. Poster covers first paint + reduced-motion.
export default function Background() {
  return (
    <div className="bg" aria-hidden="true">
      <video
        className="bg-video"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/assets/drift-bg-poster.jpg"
      >
        <source src="/assets/drift-bg.mp4" type="video/mp4" media="(min-width: 768px)" />
        <source src="/assets/drift-bg-720.mp4" type="video/mp4" />
      </video>
      <div className="bg-tint" />
    </div>
  );
}
