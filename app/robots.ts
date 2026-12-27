import { envVar } from "@/lib/env";
export default function robots() {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/super-admin", "/admin", "/dashboard", "/registrations", "/api/booking"] }, sitemap: `${envVar("SITE_URL", "http://localhost:3000")}/sitemap.xml` };
}
