/** Grey shimmering placeholder. Use instead of blank screens while loading (SPEC §12.4). */
export default function Skeleton({ width = '100%', height = 14, radius, style, className = '' }) {
  return (
    <span
      className={`skeleton ${className}`}
      aria-hidden="true"
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}

/** Placeholder with the shape of a room card. */
export function SkeletonCard() {
  return (
    <div className="room-card" aria-hidden="true">
      <Skeleton height={122} radius={0} />
      <div className="room-body">
        <Skeleton width="55%" height={20} style={{ marginBottom: 10 }} />
        <Skeleton width="80%" style={{ marginBottom: 18 }} />
        <div style={{ display: 'flex', gap: 6, marginBottom: 18 }}>
          <Skeleton width={70} height={22} />
          <Skeleton width={60} height={22} />
        </div>
        <div className="room-actions">
          <Skeleton width="40%" />
          <Skeleton width={96} height={37} radius={9} />
        </div>
      </div>
    </div>
  );
}

/** A grid of skeleton cards with a screen-reader label. */
export function SkeletonCards({ count = 6, label = 'Loading rooms' }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="cards">
        {Array.from({ length: count }, (_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}
