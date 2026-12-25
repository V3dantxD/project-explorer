"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export default function Book({ state, label }: { state: string; label?: string }) {
  const [msg, set] = useState("");
  return (
    <div>
      <button
        className="btn w-full"
        disabled={state !== "open"}
        onClick={() => set("Booking functionality coming soon — reach out via our Contact page to reserve a spot.")}
      >
        {state === "open" ? label || "Book experience" : state}
      </button>
      <AnimatePresence>
        {msg && (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-3 rounded-xl border border-ember/25 bg-ember/10 px-4 py-2.5 text-sm text-ink"
          >
            {msg}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
