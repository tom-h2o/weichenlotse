import {Suspense} from 'react';
import './stil.css';
import {Laden} from './laden.js';
import {NameMerken} from './namemerken.js';
import {bekannterName} from '../lib/zugang.js';
import Rollen from './rollen.js';
import {FrischHalten} from './aktion.js';
import {QUELLEN_LEGENDE, LEGENDE_TITEL} from '../lib/deutung.js';

export const metadata = {
	title: 'Weichenlotse',
	appleWebApp: {capable: true, title: 'Weichenlotse', statusBarStyle: 'default'},
	robots: {index: false, follow: false},
	icons: {icon: '/icon.svg', apple: '/apple-icon.png'},
};
export const viewport = {width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{media: '(prefers-color-scheme: dark)', color: '#0b0e0d'}, {color: '#eceeea'}]};

export default async function Layout({children}) {
	const name = await bekannterName();
	return (
		<html lang="de">
			<body>
				{/* App-Schale: Nicht das Dokument scrollt, sondern dieser Bereich. Safari setzt fest positionierte
				    Elemente (die Leiste unten) sonst zeitweise falsch, wenn sich die Seitenhöhe beim Neuladen ändert. */}
				<div className="schale" id="schale">
					<Rollen />
					<FrischHalten />
					{name && <NameMerken name={name} />}
					{/* Nur beim ersten Laden sichtbar. Spätere Wechsel laufen als Übergang: Die alte Ansicht bleibt stehen. */}
					<Suspense fallback={<main><Laden name={name} /></main>}>
						<main>{children}</main>
						<footer>
							<p>Fahrplan und Echtzeit: <a href="https://transitous.org/sources/">Transitous und seine Quellen</a>. Prognose je Bahnhof: Deutsche Bahn (OpenBoards). Alle Angaben ohne Gewähr.</p>
							{/* Die Legende braucht man einmal: Sie klappt auf, statt auf jeder Seite ausgeschrieben zu stehen. */}
							<details><summary className="zeile-auf"><span>{LEGENDE_TITEL}</span></summary><p>{QUELLEN_LEGENDE}</p></details>
						</footer>
					</Suspense>
				</div>
			</body>
		</html>
	);
}
