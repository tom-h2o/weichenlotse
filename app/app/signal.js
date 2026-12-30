// Das Zeichen neben dem Wort: eine Ampel mit genau einer Lampe, ein Kreuz oder ein Haken. Stumm für Bedienhilfen, denn
// das Wort steht immer daneben.
const LAMPEN = ['rot', 'gelb', 'gruen'];

// zeichen: gruen, gelb, rot, kreuz, haken oder null (dann nichts).
export function Signal({zeichen}) {
	if (!zeichen) return null;
	if (!LAMPEN.includes(zeichen)) {
		return (
			<svg className={`signal ${zeichen}`} viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
				<path d={zeichen === 'kreuz' ? 'M4 4l16 16M20 4L4 20' : 'M3 13l6 6L21 6'} />
			</svg>
		);
	}
	return (
		<svg className="signal ampel-zeichen" viewBox="0 0 24 52" width="27" height="58" aria-hidden="true">
			<rect width="24" height="52" rx="7" />
			{LAMPEN.map((l, i) => <circle key={l} className={l === zeichen ? l : undefined} cx="12" cy={11 + i * 15} r={l === zeichen ? 6.5 : 5} />)}
		</svg>
	);
}
