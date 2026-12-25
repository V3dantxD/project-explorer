export default function robots() {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/super-admin", "/admin", "/dashboard"] }, sitemap: `${process.env.SITE_URL || "http://localhost:3000"}/sitemap.xml` };
}
