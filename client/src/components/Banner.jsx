const ICONS = { info: 'i', success: '✓', warning: '!', danger: '!' };

/**
 * Page-level message, e.g. "Verify your email to book rooms" or a no-show hold.
 *
 * <Banner variant="warning" title="Verify your email"
 *   action={<button className="btn small" onClick={resend}>Resend email</button>}>
 *   We sent a link to netid@illinois.edu. Check your junk folder too.
 * </Banner>
 */
export default function Banner({ variant = 'info', title, children, action, onDismiss }) {
  return (
    <div className={`banner ${variant}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <span className="banner-icon" aria-hidden="true">
        <span>{ICONS[variant]}</span>
      </span>
      <div className="banner-body">
        {title && <strong className="banner-title">{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {(action || onDismiss) && (
        <div className="banner-actions">
          {action}
          {onDismiss && (
            <button type="button" className="banner-close" aria-label="Dismiss" onClick={onDismiss}>
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}
