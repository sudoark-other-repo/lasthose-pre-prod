import { useEffect, useState } from 'react';
import { BASE_INR, CURRENCIES } from '../data/landingData';
import { useLandingCopy } from './landingVariant';

interface PricingSectionProps {
  onOpenSample: () => void;
}

export function PricingSection({ onOpenSample }: PricingSectionProps) {
  const copy = useLandingCopy();
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    try {
      const region = ((navigator.language || '').split('-')[1] || '').toUpperCase();
      const idx = CURRENCIES.findIndex((c) => c.regions.includes(region));
      if (idx > -1) setSelectedIndex(idx);
    } catch {
      // keep default India INR
    }
  }, []);

  const current = CURRENCIES[selectedIndex] ?? CURRENCIES[0];
  const raw = BASE_INR * current.rate;
  const formattedAmount =
    current.code === 'INR' || raw >= 100 ? Math.round(raw) : raw.toFixed(2);

  return (
    <section
      id="pricing"
      className="border-y border-[var(--line-subtle)] bg-[var(--bg-band)] px-6 py-20 md:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
          {copy.pricingHeading}
        </h2>
        <p className="mt-3 max-w-[46ch] text-base text-[var(--ink-muted)]">
          {copy.pricingSub}
        </p>

        <div className="mt-10 grid grid-cols-1 items-end gap-10 md:grid-cols-2">
          <div>
            <div className="font-serif-display tabular-nums text-5xl font-medium tracking-tight text-[var(--ink-primary)] sm:text-6xl">
              {current.symbol}
              {formattedAmount}{' '}
              <span className="font-sans text-base font-normal text-[var(--ink-muted)]">
                / 15 minutes
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-muted)]">
              {current.code === 'INR'
                ? 'Price includes your free sample first.'
                : `Approximately, in ${current.code}. The final amount is shown at checkout.`}
            </p>
          </div>

          <div className="max-w-md md:ml-auto md:w-full">
            <label
              htmlFor="country-select"
              className="mb-2 block text-sm font-medium text-[var(--ink-muted)]"
            >
              Your country
            </label>
            <select
              id="country-select"
              value={selectedIndex}
              onChange={(e) => setSelectedIndex(Number(e.target.value))}
              className="mb-4 w-full cursor-pointer rounded-xl border border-[var(--line-strong)] bg-[var(--bg-elevated)] px-4 py-3.5 text-base text-[var(--ink-primary)] transition-colors"
            >
              {CURRENCIES.map((currency, idx) => (
                <option key={currency.name} value={idx}>
                  {currency.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onOpenSample}
              className="w-full cursor-pointer rounded-xl bg-[var(--accent-gold)] px-6 py-3.5 text-center text-base font-semibold text-[#0f1c1e] transition-all duration-150 hover:-translate-y-px hover:bg-[var(--accent-gold-hover)] active:translate-y-0"
            >
              {copy.pricingCta}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
