/** Inline loading indicator. `label` is read by screen readers. */
export default function Spinner({ size = 22, label = 'Loading' }) {
  return (
    <span role="status" style={{ display: 'inline-flex' }}>
      <span className="spinner" style={{ '--spinner-size': `${size}px` }} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Centered spinner for a whole page or section. */
export function PageLoading({ label = 'Loading…' }) {
  return (
    <div className="page-loading">
      <Spinner size={30} label={label} />
      <span aria-hidden="true">{label}</span>
    </div>
  );
}
