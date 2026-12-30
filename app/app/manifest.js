export default function manifest() {
	return {
		name: 'Weichenlotse', short_name: 'Weichenlotse', start_url: '/', display: 'standalone',
		background_color: '#eceeea', theme_color: '#eceeea',
		icons: [
			{src: '/icon-192.png', sizes: '192x192', type: 'image/png'},
			{src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable'},
			{src: '/icon.svg', sizes: 'any', type: 'image/svg+xml'},
		],
	};
}
