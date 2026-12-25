"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export default function Reviews({ items }: { items: { id: string; name: string; text: string; event: string | null }[] }) {
  const [i, set] = useState(0);
  const [paused, pause] = useState(false);
  const still = useReducedMotion();

  const go = (d: number) => set((n) => (n + d + items.length) % items.length);

  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setInterval(() => set((n) => (n + 1) % items.length), 5000);
    return () => clearInterval(t);
  }, [paused, items.length]);

  const r = items[i];
  if (!r) return null;

  return (
    <section
      className="wrap"
      onMouseEnter={() => pause(true)}
      onMouseLeave={() => pause(false)}
      onFocus={() => pause(true)}
      onBlur={() => pause(false)}
    >
      <div className="card relative overflow-hidden px-6 py-14 text-center md:px-16 md:py-20">
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-ember/10 blur-2xl" />
        <span className="eyebrow justify-center">Explorer Voices</span>
        <div className="font-display mt-3 select-none text-5xl leading-none text-ember/30">“</div>

        <AnimatePresence mode="wait">
          <motion.blockquote
            key={r.id}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            onDragEnd={(_, x) => Math.abs(x.offset.x) > 50 && go(x.offset.x < 0 ? 1 : -1)}
            initial={{ opacity: 0, y: still ? 0 : 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: still ? 0 : -20 }}
            transition={{ duration: still ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-2 min-h-40 max-w-3xl touch-pan-y"
          >
            <p className="text-2xl leading-snug text-ink md:text-4xl">{r.text}</p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2 text-base">
              <span className="font-display font-bold text-ink">{r.name}</span>
              {r.event && (
                <span className="font-display rounded-full border border-ink/15 bg-mist px-3 py-0.5 text-xs font-semibold text-ink/75">
                  {r.event}
                </span>
              )}
            </div>
          </motion.blockquote>
        </AnimatePresence>

        {items.length > 1 && (
          <div aria-hidden className="mt-8 flex items-center justify-center gap-2">
            {items.map((item, idx) => (
              <span
                key={item.id}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  idx === i ? "w-8 bg-ember" : "w-2 bg-ink/20"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
