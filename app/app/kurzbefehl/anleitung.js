'use client';
// Anleitung als Bildfolge: nachgebaute Bildschirme der Kurzbefehle-App, der pulsierende Ring zeigt, wohin man tippt.
import {useEffect, useState} from 'react';
import {HakenSymbol, KreuzSymbol} from '../rahmen.js';

const SEKUNDEN = 6;

const Zeile = ({children, tipp, an}) => <div className={`kb-zeile${tipp ? ' kb-tipp' : ''}`}><span>{children}</span>{an != null && <i className={`kb-schalter${an ? ' an' : ''}`} />}</div>;
const Aktion = ({farbe, titel, children, tipp}) => (
	<div className={`kb-aktion${tipp ? ' kb-tipp' : ''}`}><b style={{background: farbe}} /><div><strong>{titel}</strong>{children && <span>{children}</span>}</div></div>
);
const Marke = ({children}) => <em className="kb-marke">{children}</em>;
const Suche = ({text}) => <div className="kb-suche">⌕ <span className="kb-tippen">{text}</span></div>;

function schritte(adresse) {
	return [
		{
			titel: 'Neuen Kurzbefehl beginnen',
			text: <>Die App <strong>Kurzbefehle</strong> öffnen und oben rechts auf <strong>+</strong> tippen.</>,
			bild: <>
				<div className="kb-leiste"><span>Kurzbefehle</span><span className="kb-rund kb-tipp">+</span></div>
				<div className="kb-kacheln"><i /><i /><i /><i /></div>
			</>,
		},
		{
			titel: 'Im Teilen-Menü anzeigen',
			text: <>Unten auf das <strong>ⓘ</strong> tippen und <strong>Im Share-Sheet anzeigen</strong> einschalten. Mit „Fertig“ zurück.</>,
			bild: <>
				<div className="kb-leiste"><span>Details</span><span>Fertig</span></div>
				<Zeile an={false}>Zum Home-Bildschirm</Zeile>
				<Zeile an tipp>Im Share-Sheet anzeigen</Zeile>
				<Zeile an={false}>In der Menüleiste</Zeile>
			</>,
		},
		{
			titel: 'Nur Text annehmen',
			text: <>Oben steht jetzt „Empfängt … aus Share-Sheet“. Auf das blaue Wort tippen, alles abwählen und nur <strong>Text</strong> anlassen.</>,
			bild: <>
				<div className="kb-leiste"><span>Empfängt</span><span>Fertig</span></div>
				<Zeile>Bilder</Zeile>
				<Zeile>Dateien</Zeile>
				<Zeile tipp>Text <b className="kb-haken"><HakenSymbol /></b></Zeile>
				<Zeile>URLs</Zeile>
			</>,
		},
		{
			titel: 'Aktion „URL codieren“',
			text: <>Unten im Suchfeld <strong>codieren</strong> eingeben und die Aktion <strong>URL codieren</strong> antippen. Sie nimmt die Kurzbefehl-Eingabe von selbst.</>,
			bild: <>
				<Aktion farbe="#8e8e93" titel="Empfängt Text aus Share-Sheet" />
				<Aktion farbe="#34c759" titel="URL codieren" tipp><Marke>Kurzbefehl-Eingabe</Marke></Aktion>
				<Suche text="codieren" />
			</>,
		},
		{
			titel: 'Aktion „URLs öffnen“',
			text: <>Nach <strong>URLs öffnen</strong> suchen und antippen. Das Feld leeren, die Adresse unten einfügen und direkt dahinter über der Tastatur <strong>URL-codierter Text</strong> wählen.</>,
			kopie: adresse,
			bild: <>
				<Aktion farbe="#34c759" titel="URL codieren"><Marke>Kurzbefehl-Eingabe</Marke></Aktion>
				<Aktion farbe="#007aff" titel="URLs öffnen" tipp><span className="kb-url">{adresse.replace('https://', '')}</span><Marke>URL-codierter Text</Marke></Aktion>
				<div className="kb-variablen"><Marke>URL-codierter Text</Marke><Marke>Kurzbefehl-Eingabe</Marke></div>
			</>,
		},
		{
			titel: 'Namen geben',
			text: <>Oben auf den Namen tippen, <strong>Umbenennen</strong> wählen und <strong>Weichenlotse</strong> eintragen. Dann oben rechts „Fertig“.</>,
			bild: <>
				<div className="kb-leiste"><span className="kb-tipp kb-name">Weichenlotse ⌄</span><span>Fertig</span></div>
				<Aktion farbe="#34c759" titel="URL codieren" />
				<Aktion farbe="#007aff" titel="URLs öffnen" />
			</>,
		},
		{
			titel: 'Benutzen',
			text: <>Im <strong>DB Navigator</strong> die Verbindung öffnen, <strong>Teilen</strong> tippen und in der Liste <strong>Weichenlotse</strong> wählen. Safari öffnet sich mit dem Text, dort „Reise anlegen“ tippen.</>,
			bild: <>
				<div className="kb-leiste"><span>Teilen</span><span><KreuzSymbol /></span></div>
				<div className="kb-apps"><i /><i /><i /><i /></div>
				<Zeile>Kopieren</Zeile>
				<Zeile tipp>Weichenlotse</Zeile>
				<Zeile>Aktionen bearbeiten …</Zeile>
			</>,
		},
	];
}

export function Anleitung({adresse}) {
	const liste = schritte(adresse);
	const [i, setI] = useState(0);
	const [laeuft, setLaeuft] = useState(false);
	const [kopiert, setKopiert] = useState(false);
	const s = liste[i];

	// Läuft von selbst, außer das Gerät wünscht weniger Bewegung. Jedes eigene Tippen hält an.
	useEffect(() => { setLaeuft(!window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
	useEffect(() => {
		if (!laeuft) return;
		const t = setTimeout(() => setI((n) => (n + 1) % liste.length), SEKUNDEN * 1000);
		return () => clearTimeout(t);
	}, [laeuft, i, liste.length]);
	const gehe = (n) => { setLaeuft(false); setKopiert(false); setI((n + liste.length) % liste.length); };

	return (
		<section className="kb" aria-roledescription="Bildfolge">
			<div className="kb-punkte">
				{liste.map((x, n) => <button key={x.titel} type="button" aria-label={`Schritt ${n + 1}: ${x.titel}`} aria-current={n === i ? 'step' : undefined} className={n === i ? 'da' : ''} onClick={() => gehe(n)} />)}
			</div>
			<div className="kb-geraet" aria-hidden="true"><div className="kb-schirm" key={i}>{s.bild}</div></div>
			{laeuft && <div className="kb-lauf" key={`l${i}`} style={{animationDuration: `${SEKUNDEN}s`}} />}
			<div className="karte" aria-live="polite">
				<p className="leise">Schritt {i + 1} von {liste.length}</p>
				<p><strong>{s.titel}</strong></p>
				<p>{s.text}</p>
				{s.kopie && (
					<>
						<p><code className="code">{s.kopie}</code></p>
						<p><button type="button" className="zweit klein" onClick={async () => { await navigator.clipboard.writeText(s.kopie); setKopiert(true); setLaeuft(false); }}>{kopiert ? 'Kopiert' : 'Adresse kopieren'}</button></p>
					</>
				)}
			</div>
			<div className="kb-knoepfe">
				<button type="button" className="zweit" onClick={() => gehe(i - 1)}>Zurück</button>
				<button type="button" className="zweit" onClick={() => setLaeuft(!laeuft)}>{laeuft ? 'Anhalten' : 'Abspielen'}</button>
				<button type="button" onClick={() => gehe(i + 1)}>Weiter</button>
			</div>
			<h2>Alle Schritte</h2>
			<ol className="kb-liste">{liste.map((x) => <li key={x.titel}><strong>{x.titel}.</strong> {x.text}</li>)}</ol>
			<p className="leise">Der Kurzbefehl öffnet Safari. Safari braucht eine eigene Anmeldung, auch wenn du in der App vom Home-Bildschirm schon angemeldet bist.</p>
		</section>
	);
}
