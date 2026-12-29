import {Suspense} from 'react';
import './stil.css';
import {Laden} from './laden.js';
import Rollen from './rollen.js';
import {FrischHalten} from './aktion.js';
import {QUELLEN_LEGENDE} from '../lib/deutung.js';

export const metadata = {
	title: 'Weichenlotse',
	appleWebApp: {capable: true, title: 'Weichenlotse', statusBarStyle: 'default'},
	robots: {index: false, follow: false},
	icons: {icon: '/icon.svg', apple: '/apple-icon.png'},
};
export const viewport = {width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{media: '(prefers-color-scheme: dark)', color: '#14171a'}, {color: '#f6f5f1'}]};

export default function Layout({children}) {
	return (
		<html lang="de">
			<body>
				{/* App-Schale: Nicht das Dokument scrollt, sondern dieser Bereich. Safari setzt fest positionierte
				    Elemente (die Leiste unten) sonst zeitweise falsch, wenn sich die Seitenhöhe beim Neuladen ändert. */}
				<div className="schale" id="schale">
					<Rollen />
					<FrischHalten />
					{/* Nur beim ersten Laden sichtbar. Spätere Wechsel laufen als Übergang: Die alte Ansicht bleibt stehen. */}
					<Suspense fallback={<main><Laden /></main>}>
						<main>{children}</main>
						<footer>
							Fahrplan und Echtzeit: <a href="https://transitous.org/sources/">Transitous und seine Quellen</a>. Prognose je Bahnhof: Deutsche Bahn (OpenBoards).
							{' '}{QUELLEN_LEGENDE} Alle Angaben ohne Gewähr.
						</footer>
					</Suspense>
				</div>
			</body>
		</html>
	);
}
