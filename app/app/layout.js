import './stil.css';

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
				<main>{children}</main>
				<footer>
					Fahrplan und Echtzeit: <a href="https://transitous.org/sources/">Transitous und seine Quellen</a>. Prognose je Bahnhof: Deutsche Bahn (OpenBoards).
					Alle Angaben ohne Gewähr.
				</footer>
			</body>
		</html>
	);
}
