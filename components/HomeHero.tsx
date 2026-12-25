"use client";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;

export default function HomeHero({ heroTitle, heroText }: { heroTitle: string; heroText: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.25]);

  return (
    <header ref={ref} className="relative flex min-h-[94vh] items-end overflow-hidden bg-ink text-mist">
      <motion.div
        aria-hidden
        style={reduced ? undefined : { y: bgY }}
        className="absolute inset-0 -top-10 bg-cover bg-center will-change-transform"
      >
        <div
          className="h-full w-full bg-cover bg-center scale-105"
          style={{ backgroundImage: "url(https://picsum.photos/seed/ridge/2000/1300)" }}
        />
      </motion.div>

      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(22,27,25,0.48) 0%, rgba(22,27,25,0.28) 42%, rgba(22,27,25,0.94) 94%, #161b19 100%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 bottom-12 h-72 w-72 rounded-full bg-ember/25 blur-3xl"
      />

      <motion.div
        style={reduced ? undefined : { opacity: contentOpacity }}
        className="wrap relative z-10 w-full pb-12 pt-32 md:pb-16"
      >
        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
          className="font-display mb-6 inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-mist backdrop-blur-md"
        >
          <span className="h-2 w-2 rounded-full bg-ember animate-pulse" />
          Curated Expeditions · Small Groups
        </motion.div>

        <motion.h1
          initial={reduced ? undefined : { opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.08, ease }}
          className="max-w-4xl text-white"
        >
          {heroTitle}
        </motion.h1>

        <motion.p
          initial={reduced ? undefined : { opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.16, ease }}
          className="my-7 max-w-xl text-xl leading-relaxed text-mist/90 md:text-2xl"
        >
          {heroText}
        </motion.p>

        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.24, ease }}
          className="flex flex-wrap items-center gap-4"
        >
          <Link className="btn group" href="/events">
            Explore experiences
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </Link>
          <Link className="btn-ghost text-white" href="/about">
            Discover our story
          </Link>
        </motion.div>

        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.34, ease }}
          className="mt-14 grid gap-4 border-t border-white/15 pt-6 sm:grid-cols-3"
        >
          {[
            ["Small cohorts", "Intimate groups built for genuine conversation"],
            ["Vetted hosts", "Every route and safety plan is reviewed before launch"],
            ["Wild places", "Coastlines, high ridges, and unhurried campfires"],
          ].map(([title, desc]) => (
            <div key={title} className="text-sm">
              <p className="font-display font-bold text-white">{title}</p>
              <p className="mt-1 text-mist/70">{desc}</p>
            </div>
          ))}
        </motion.div>
      </motion.div>
    </header>
  );
}
