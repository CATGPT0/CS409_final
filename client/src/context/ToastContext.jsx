import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import Toast from '../components/Toast.jsx';

const ToastContext = createContext(null);
let nextId = 1;

/**
 * const toast = useToast();
 * toast.success('Room 201 booked for 2–4 PM.');
 * toast.error(err);           // ApiError or Error: shows err.message
 * toast.show('Saved', { type: 'info', duration: 6000 });
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const show = useCallback(
    (message, { type = 'info', duration } = {}) => {
      const text = typeof message === 'string' ? message : message?.message || 'Something went wrong.';
      const id = nextId++;
      const ms = duration ?? (type === 'error' ? 7000 : 4200);
      setToasts((list) => [...list.slice(-3), { id, type, message: text }]); // keep at most 4
      if (ms > 0) timers.current.set(id, setTimeout(() => dismiss(id), ms));
      return id;
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({
      show,
      dismiss,
      info: (m, o) => show(m, { ...o, type: 'info' }),
      success: (m, o) => show(m, { ...o, type: 'success' }),
      warning: (m, o) => show(m, { ...o, type: 'warning' }),
      error: (m, o) => show(m, { ...o, type: 'error' }),
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-relevant="additions">
        {toasts.map((t) => (
          <Toast key={t.id} type={t.type} message={t.message} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
