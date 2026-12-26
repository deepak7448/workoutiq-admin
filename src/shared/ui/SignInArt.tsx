/* The sign-in picture (user mockup 2026-12-26): a laptop with a made-up mini console on its screen (menu lines, a bar
   chart, a checklist and a small body with the thighs highlighted). Simple shapes, no numbers or names, so it never
   reads as real data. Decorative (aria-hidden); colours come from tokens through the .sia-* classes (layout.css). */

const MENU_ROWS = [46, 58, 70, 82, 94, 106];
const BARS = [{ x: 112, h: 10 }, { x: 126, h: 18 }, { x: 140, h: 14 }, { x: 154, h: 26 }];
const CHECK_ROWS = [100, 114, 128];

export function SignInArt() {
  return (
    <svg className="signin-art" viewBox="0 0 320 210" aria-hidden="true" focusable="false">
      <ellipse className="sia-shadow" cx="160" cy="194" rx="140" ry="10" />
      {/* laptop: screen in its frame, then the base */}
      <rect className="sia-frame" x="40" y="12" width="240" height="160" rx="10" />
      <rect className="sia-screen" x="48" y="20" width="224" height="144" rx="4" />
      <path className="sia-base" d="M22 176h276l-10 10H32z" />
      {/* menu */}
      <rect className="sia-panel" x="54" y="26" width="42" height="132" rx="4" />
      <rect className="sia-accent" x="58" y="32" width="34" height="7" rx="3.5" />
      {MENU_ROWS.map((y) => <rect key={y} className="sia-line" x="60" y={y} width="28" height="4" rx="2" />)}
      {/* bar chart */}
      <rect className="sia-panel" x="104" y="26" width="76" height="60" rx="4" />
      <rect className="sia-line" x="110" y="32" width="30" height="4" rx="2" />
      {BARS.map((b) => <rect key={b.x} className="sia-accent" x={b.x} y={78 - b.h} width="9" height={b.h} rx="1.5" />)}
      {/* checklist */}
      <rect className="sia-panel" x="104" y="92" width="76" height="60" rx="4" />
      {CHECK_ROWS.map((y) => (
        <g key={y}>
          <rect className="sia-accent" x="110" y={y - 4} width="9" height="9" rx="2" />
          <path className="sia-tick" d={`M112 ${y + 0.5}l2 2 3.5-4`} />
          <rect className="sia-line" x="124" y={y - 1} width="48" height="4" rx="2" />
        </g>
      ))}
      {/* a small body, front view, with both thighs highlighted */}
      <g className="sia-body">
        <circle cx="226" cy="40" r="8" />
        <rect x="214" y="50" width="24" height="40" rx="9" />
        <rect x="203" y="52" width="8" height="38" rx="4" transform="rotate(10 207 52)" />
        <rect x="241" y="52" width="8" height="38" rx="4" transform="rotate(-10 245 52)" />
        <rect x="216" y="120" width="9" height="34" rx="4" />
        <rect x="227" y="120" width="9" height="34" rx="4" />
      </g>
      <rect className="sia-hl" x="215" y="88" width="10" height="33" rx="5" />
      <rect className="sia-hl" x="227" y="88" width="10" height="33" rx="5" />
    </svg>
  );
}
