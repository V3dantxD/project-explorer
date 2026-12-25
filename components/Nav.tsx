"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const links = [
  ["/", "Home"],
  ["/events", "Events"],
  ["/partners", "Partners"],
  ["/about", "About us"],
  ["/contact", "Contact"],
] as const;

export default function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [path]);

  const solid = scrolled || open || path !== "/";
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      <nav
        className={`fixed inset-x-0 top-0 z-30 transition-all duration-300 ${
          solid
            ? "border-b border-white/10 bg-ink/90 text-mist shadow-lg backdrop-blur-md"
            : "bg-gradient-to-b from-ink/70 to-transparent text-mist"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 md:px-8">
          <Link href="/" className="group flex items-center gap-2.5 text-lg font-extrabold tracking-tight md:text-xl">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ember text-white shadow-glow transition duration-300 group-hover:rotate-6">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 19L10 7l5 7 3-4 3 9H3z" strokeLinejoin="round" />
              </svg>
            </span>
            <span>Project Explorer</span>
          </Link>

          <button
            className="font-display rounded-full border border-white/20 px-4 py-1.5 text-sm font-semibold md:hidden"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : "Menu"}
          </button>

          <div className="hidden items-center gap-1 md:flex">
            {links.map(([href, label]) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${
                    active ? "text-white" : "text-mist/80 hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-white/15"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden border-t border-white/10 bg-ink/95 px-5 pb-6 pt-3 md:hidden"
            >
              <div className="flex flex-col gap-2">
                {links.map(([href, label]) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={`rounded-xl px-4 py-2.5 text-base font-semibold transition ${
                      isActive(href) ? "bg-white/15 text-white" : "text-mist/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
      {path !== "/" && <div className="h-[68px]" />}
    </>
  );
}
