const CELLS = ['#fde68a', '#fb923c', '#dc2626', '#fb923c', '#dc2626', '#fde68a', '#dc2626', '#fde68a', '#fb923c'];

export default function BrandLogo({ size = 28 }) {
  return (
    <span className="brand-logo" style={{ width: size, height: size }} aria-hidden="true">
      {CELLS.map((c, i) => (
        <span key={i} style={{ background: c }} />
      ))}
    </span>
  );
}
