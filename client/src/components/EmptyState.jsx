/**
 * <EmptyState title="No upcoming reservations"
 *   action={<Link className="btn" to="/">Find a room</Link>}>
 *   Book a room and it will show up here.
 * </EmptyState>
 */
export default function EmptyState({ icon = '▦', title, children, action }) {
  return (
    <div className="empty">
      {icon && (
        <div className="empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      {title && <h3>{title}</h3>}
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
