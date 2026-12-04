/**
 * Shared page frame for the non-map workspaces.
 *
 * Every route outside the map repeated `<main className="app app-page">` with
 * no shared contract, so page padding, landmarks and the footer were decided
 * per case. This gives those routes one wrapper: a single `<main>` landmark,
 * consistent padding (owned by `.app-page`), and the same footer placement.
 *
 * The map route deliberately does not use this: its canvas is full-bleed and
 * has its own layout in MapView.
 */
export default function PageFrame({ children, footer = null, className = "" }) {
  return (
    <>
      <main id="main-content" tabIndex={-1} className={`app app-page ${className}`.trim()}>{children}</main>
      {footer}
    </>
  );
}
