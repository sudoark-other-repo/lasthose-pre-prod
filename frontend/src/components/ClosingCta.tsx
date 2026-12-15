import { useLandingCopy } from './landingVariant';

interface ClosingCtaProps {
  onOpenSample: () => void;
}

export function ClosingCta({ onOpenSample }: ClosingCtaProps) {
  const copy = useLandingCopy();
  return (
    <section className="border-t border-[var(--line-subtle)] bg-[var(--bg-band)] px-6 py-20 text-center md:py-24">
      <div className="mx-auto max-w-[680px]">
        <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
          {copy.closingHeading}
        </h2>
        <p className="mx-auto mt-4 max-w-[46ch] text-base text-[var(--ink-muted)]">
          {copy.closingSub}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenSample}
            className="cursor-pointer rounded-full bg-[var(--btn-primary-bg)] px-6 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-all duration-150 hover:-translate-y-px hover:bg-[var(--btn-primary-hover)] active:translate-y-0"
          >
            {copy.closingCta}
          </button>
          <a
            href="#pricing"
            className="rounded-full border border-[var(--line-strong)] bg-[var(--bg-elevated)] px-6 py-3 text-sm font-medium text-[var(--ink-primary)] transition-all duration-150 hover:-translate-y-px"
          >
            See pricing
          </a>
        </div>
      </div>
    </section>
  );
}
