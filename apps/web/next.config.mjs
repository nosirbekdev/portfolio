/** @type {import('next').NextConfig} */
const nextConfig = {
	// No remotePatterns: uploads are served from this site (/api/media/<id>) and optimized
	// as local images; any other address typed in the admin panel is rendered with
	// `unoptimized` (see isLocalImage in lib/utils.ts), so the optimizer cannot be used as
	// an open proxy for arbitrary hosts.

	async headers() {
		return [
			{
				source: '/:path*',
				headers: [
					{ key: 'X-Content-Type-Options', value: 'nosniff' },
					{ key: 'X-Frame-Options', value: 'SAMEORIGIN' },
					{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
					{
						key: 'Strict-Transport-Security',
						value: 'max-age=63072000; includeSubDomains; preload',
					},
				],
			},
		];
	},
};

export default nextConfig;
