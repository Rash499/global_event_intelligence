/**
 * Shared page frame for workspace routes.
 *
 * Workspace pages share one main landmark, a unique skip-link target,
 * consistent page styling, and the same footer placement. The map keeps its
 * full-bleed layout inside this main; MapView itself is a non-semantic layout
 * container so the route never creates a nested main landmark.
 */
export default function PageFrame({ children, footer = null, className = "" }) {
  return (
    <>
      <main id="main-content" tabIndex={-1} className={`app app-page ${className}`.trim()}>{children}</main>
      {footer}
    </>
  );
}
