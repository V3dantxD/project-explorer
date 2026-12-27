import StatusLookupClient from "@/components/StatusLookupClient";
import { Reveal } from "@/components/Motion";

export default function RegistrationStatusLookupPage() {
  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-14">
          <Reveal immediate>
            <span className="eyebrow">Participant Portal</span>
            <h2 className="mt-2 !mb-3 text-white">Check Registration Status</h2>
            <p className="max-w-xl text-mist/75">
              Enter your unique Registration ID and the email address used during signup. No account is required.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap !pt-10">
        <StatusLookupClient />
      </section>
    </main>
  );
}
