"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="wrap">
      <div className="card mx-auto max-w-lg p-10 text-center">
        <span className="eyebrow">Something went sideways</span>
        <h2 className="mt-3 mb-4">That didn’t work</h2>
        <p className="mb-6 text-ink/75">Check your entries or connection and try again.</p>
        {error?.digest && (
          <p className="mb-6 font-mono text-xs text-ink/50">Reference: {error.digest}</p>
        )}
        <button className="btn" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
