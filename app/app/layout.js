export const metadata = {title: 'Weichenlotse'};

export default function Layout({children}) {
	return (
		<html lang="de">
			<body style={{fontFamily: 'system-ui, sans-serif', margin: '2rem'}}>{children}</body>
		</html>
	);
}
