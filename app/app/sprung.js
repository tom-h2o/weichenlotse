'use client';
// Springt zu einer Zeile derselben Seite und klappt sie auf, auch wenn sie in einem zugeklappten Teil steht. Das Aufklappen
// kommt vor dem Sprung, damit er die richtige Stelle trifft. Ohne JavaScript bleibt der gewöhnliche Anker.
const aufklappen = (ziel) => {
	for (let e = document.getElementById(ziel); e; e = e.parentElement) if (e.localName === 'details') e.open = true;
};

export default function Sprung({ziel, children}) {
	return <a href={`#${ziel}`} onClick={() => aufklappen(ziel)}>{children}</a>;
}
