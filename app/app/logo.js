// Das Zeichen: eine Weiche, der empfohlene Weg leuchtet bis zum grünen Signal. Stumm: Der Name steht immer daneben.
export function Logo({gross = false, bewegt = false}) {
	return (
		<svg className={`logo${gross ? ' gross' : ''}${bewegt ? ' bewegt' : ''}`} viewBox="0 0 512 512" aria-hidden="true">
			<rect width="512" height="512" rx="112" fill="#1d3a5f" />
			<g transform="translate(-22 0)" fill="none" stroke="#f6f5f1" strokeWidth="46" strokeLinecap="round" strokeLinejoin="round">
				<path d="M196 436V92" strokeOpacity=".28" />
				<path className="logo-weg" pathLength="1" d="M196 436V318c0-96 132-82 132-178v-8" />
				<circle className="logo-hof" cx="328" cy="110" r="62" fill="#4fe0a0" fillOpacity=".22" stroke="none" />
				<circle className="logo-licht" cx="328" cy="110" r="40" fill="#4fe0a0" stroke="none" />
			</g>
		</svg>
	);
}

// Nur das Gleis des Zeichens, in den Farben der Seite: das Bild für die leere Startseite.
export const LogoGleis = () => (
	<svg className="logo-gleis" viewBox="176 72 188 364" aria-hidden="true">
		<path className="alt" d="M196 436V92" />
		<path d="M196 436V318c0-96 132-82 132-178v-8" />
		<circle cx="328" cy="106" r="34" />
	</svg>
);
