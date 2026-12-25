import "./globals.css";
import Nav from "@/components/Nav";
import { ScrollProgress } from "@/components/Motion";
export const dynamic = "force-dynamic";
export const metadata = { title: "Project Explorer", description: "Curated adventures and community experiences." };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;600;700;800&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap" />
      </head>
      <body className="min-h-screen overflow-x-hidden">
        <ScrollProgress />
        <Nav />
        {children}
      </body>
    </html>
  );
}
