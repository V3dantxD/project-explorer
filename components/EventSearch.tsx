"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";

export default function EventSearch({
  tab,
  q,
  category,
  categories,
  totalCount,
}: {
  tab?: string;
  q: string;
  category: string;
  categories: string[];
  totalCount: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(q);
  const [selected, setSelected] = useState(category);

  useEffect(() => {
    setQuery(q);
    setSelected(category);
  }, [q, category, tab]);

  const buildUrl = (nextQ: string, nextCat: string) => {
    const params = new URLSearchParams();
    if (tab) params.set("tab", tab);
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextCat) params.set("category", nextCat);
    const qs = params.toString();
    return qs ? `/events?${qs}` : "/events";
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    router.push(buildUrl(query, selected));
  };

  const clearAll = () => {
    setQuery("");
    setSelected("");
    router.push(buildUrl("", ""));
  };

  const hasFilter = Boolean(q || category);

  return (
    <div className="relative z-20 -mt-10 mb-10">
      <form
        onSubmit={submit}
        className="group flex flex-col gap-2 rounded-3xl border border-ink/10 bg-white/95 p-2.5 shadow-soft backdrop-blur-md transition duration-300 focus-within:border-ember/40 focus-within:ring-4 focus-within:ring-ember/10 md:flex-row md:items-center md:rounded-full md:p-2"
      >
        <div className="flex flex-1 items-center gap-3 px-4 py-1.5 md:pl-5">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5 shrink-0 text-ink/40 transition-colors group-focus-within:text-ember"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search experiences, trails, or locations..."
            aria-label="Search experiences"
            className="raw-field font-display w-full bg-transparent text-sm font-medium text-ink placeholder:text-ink/45 focus:outline-none md:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                if (q) router.push(buildUrl("", selected));
              }}
              aria-label="Clear search"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sand/70 text-xs font-bold text-ink/60 transition hover:bg-ink hover:text-white"
            >
              ×
            </button>
          )}
        </div>

        <div className="h-px w-full bg-ink/10 md:h-8 md:w-px" aria-hidden />

        <div className="relative flex items-center px-4 py-1.5 md:w-56">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            className="mr-2.5 h-4 w-4 shrink-0 text-ember"
            aria-hidden
          >
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          <select
            value={selected}
            onChange={(e) => {
              const next = e.target.value;
              setSelected(next);
              router.push(buildUrl(query, next));
            }}
            aria-label="Category"
            className="raw-field font-display w-full cursor-pointer appearance-none bg-transparent pr-7 text-sm font-semibold text-ink focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="pointer-events-none absolute right-4 h-4 w-4 text-ink/50"
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <button
          type="submit"
          className="btn h-12 shrink-0 px-7 text-sm md:ml-1"
        >
          Search
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-2">
        <div className="flex flex-wrap items-center gap-2">
          {["", ...categories].map((c) => {
            const active = category === c;
            return (
              <Link
                key={c || "all"}
                href={buildUrl(query, c)}
                className={`font-display relative rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "text-white"
                    : "border border-ink/10 bg-cream text-ink/75 hover:border-ink/25 hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="events-category-chip"
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-ink"
                  />
                )}
                <span className="relative z-10">{c || "All"}</span>
              </Link>
            );
          })}
          {hasFilter && (
            <button
              type="button"
              onClick={clearAll}
              className="font-display ml-1 text-xs font-semibold text-ember underline underline-offset-4 hover:text-emberLight"
            >
              Clear filters
            </button>
          )}
        </div>

        <p className="font-display text-xs font-semibold uppercase tracking-wider text-ink/55">
          {totalCount} {totalCount === 1 ? "experience" : "experiences"}
        </p>
      </div>
    </div>
  );
}
