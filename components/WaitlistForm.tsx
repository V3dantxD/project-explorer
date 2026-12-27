"use client";
import { useActionState } from "react";
import { submitWaitlistRegistration, type ActionState } from "@/app/booking-actions";

const initialState: ActionState = {};

export default function WaitlistForm({ slug }: { slug: string }) {
  const [state, formAction, pending] = useActionState(submitWaitlistRegistration, initialState);

  return (
    <form action={formAction} className="card grid gap-5 p-6 sm:grid-cols-2 md:p-8">
      <input type="hidden" name="slug" value={slug} />

      {state.error && (
        <div role="alert" className="rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember sm:col-span-2">
          {state.error}
        </div>
      )}

      <label className="font-display text-sm font-semibold text-ink/85">
        Full Name
        <input name="fullName" type="text" required minLength={2} maxLength={120} placeholder="Aarav Mehta" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Email Address
        <input name="email" type="email" required placeholder="you@example.com" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Phone Number
        <input name="phone" type="tel" required minLength={10} maxLength={25} placeholder="+91 98765 43210" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Instagram Username
        <input name="instagram" type="text" required placeholder="@yourhandle" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        City
        <input name="city" type="text" required minLength={2} maxLength={80} placeholder="Ahmedabad" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Age
        <input name="age" type="number" required min={16} max={99} placeholder="24" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Bike Model
        <input name="bikeModel" type="text" required minLength={2} maxLength={120} placeholder="Royal Enfield Himalayan 450" />
      </label>

      <label className="font-display text-sm font-semibold text-ink/85">
        Riding Experience
        <select name="ridingExperience" required defaultValue="">
          <option value="" disabled>
            Select experience level
          </option>
          <option value="Beginner (under 1 year)">Beginner (under 1 year)</option>
          <option value="Intermediate (1-3 years)">Intermediate (1–3 years)</option>
          <option value="Experienced (3-5 years)">Experienced (3–5 years)</option>
          <option value="Veteran (5+ years / touring & off-road)">Veteran (5+ years / touring &amp; off-road)</option>
        </select>
      </label>

      <div className="pt-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="btn w-full sm:w-auto">
          {pending ? "Submitting registration..." : "Join Waitlist"}
        </button>
        <p className="mt-3 text-xs text-ink/65">
          No account is needed. If selected in a draw, you will receive an email with your private confirmation and payment link.
        </p>
      </div>
    </form>
  );
}
