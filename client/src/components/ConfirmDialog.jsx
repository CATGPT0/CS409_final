import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Spinner from './Spinner.jsx';

/**
 * Two-button confirmation (e.g. "Release this room?"). If `onConfirm` returns a promise,
 * the dialog shows a spinner and stays open until it settles; errors propagate to the caller.
 *
 * <ConfirmDialog open={open} title="Release this room?" danger
 *   message="Other students will be able to book Room 201 at 2 PM."
 *   confirmLabel="Yes, release room" cancelLabel="Keep reservation"
 *   onConfirm={release} onCancel={() => setOpen(false)} />
 */
export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef(null);

  const handleConfirm = async () => {
    try {
      setBusy(true);
      await onConfirm?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      dismissible={!busy}
      // Focus the safe choice first for destructive actions.
      initialFocusRef={danger ? cancelRef : undefined}
      footer={
        <>
          <button ref={cancelRef} type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn${danger ? ' danger solid' : ''}`}
            onClick={handleConfirm}
            disabled={busy}
            aria-busy={busy}
          >
            {busy && <Spinner size={16} label="Working" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {message && <p style={{ margin: 0 }}>{message}</p>}
      {children}
    </Modal>
  );
}
