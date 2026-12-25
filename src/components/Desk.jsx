// The one frame every page uses: an index on the left, what it points to on
// the right, both exactly as tall as the window. Below 900 px the two stack,
// and `focus` says which of them the phone shows ('index' puts a short rail on top).
export default function Desk({ rail, children, focus = 'both', label, listOnly = false }) {
  return (
    <main className={`desk desk--${focus}${listOnly ? ' desk--list' : ''}`} id="content" tabIndex={-1}>
      <section className="rail" aria-label={label}>{rail}</section>
      <div className="stage">{children}</div>
    </main>
  );
}
