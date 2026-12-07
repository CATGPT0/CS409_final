const ICONS = { success: '✓', error: '!', warning: '!', info: 'i' };
const LABELS = { success: 'Success', error: 'Error', warning: 'Warning', info: 'Notice' };

/** One toast. Rendered by ToastProvider; use `useToast()` instead of rendering this directly. */
export default function Toast({ type = 'info', message, onClose }) {
  return (
    <div className={`toast ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <span aria-hidden="true" style={{ fontWeight: 800 }}>
        {ICONS[type]}
      </span>
      <span className="sr-only">{LABELS[type]}: </span>
      <span className="toast-msg">{message}</span>
      {onClose && (
        <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}
