/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }] },
  async headers() {
    const privacyHeaders = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'private, no-store' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
    ];
    return [
      { source: '/partner-quote/:path*', headers: privacyHeaders },
      { source: '/api/partner-quote/:path*', headers: privacyHeaders },
      { source: '/invoice/:path*', headers: [
        ...privacyHeaders,
        { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'" },
      ] },
      { source: '/api/admin/invoices/:path*', headers: privacyHeaders },
    ];
  },
};
module.exports = nextConfig;
