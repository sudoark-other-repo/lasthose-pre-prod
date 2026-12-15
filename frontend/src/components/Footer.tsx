import { useLandingCopy } from './landingVariant';

interface FooterProps {
  onOpenSample: () => void;
}

export function Footer({ onOpenSample }: FooterProps) {
  const copy = useLandingCopy();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--line-subtle)] bg-[var(--bg-canvas)] px-6 pb-12 pt-16">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid grid-cols-1 gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-5">
            <a
              href="#"
              className="font-serif-display text-xl font-medium text-[var(--ink-primary)]"
            >
              Last Hope
            </a>
            <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-[var(--ink-muted)]">
              {copy.footerBlurb}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--line-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-call)]" />
              <span>Always disclosed as AI</span>
            </div>
          </div>

          {/* Product Links */}
          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink-muted)]">
              <li>
                <a
                  href="#how-it-works"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  How it works
                </a>
              </li>
              <li>
                <a
                  href="#stories"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Personal stories
                </a>
              </li>
              <li>
                <a
                  href="#experience"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Call experience
                </a>
              </li>
              <li>
                <a
                  href="#pricing"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Pricing
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenSample}
                  className="cursor-pointer text-left transition-colors hover:text-[var(--ink-primary)]"
                >
                  Free 60s sample
                </button>
              </li>
            </ul>
          </div>

          {/* Trust & Care */}
          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
              Trust &amp; Care
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink-muted)]">
              <li>
                <a
                  href="#care"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Always an AI
                </a>
              </li>
              <li>
                <a
                  href="#care"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Private by design
                </a>
              </li>
              <li>
                <a
                  href="#care"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Consent &amp; rights
                </a>
              </li>
              <li>
                <a
                  href="#care"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Support resources
                </a>
              </li>
            </ul>
          </div>

          {/* Legal & Support */}
          <div className="lg:col-span-3">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
              Support &amp; Legal
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink-muted)]">
              <li>
                <a
                  href="#faq"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  Frequently asked questions
                </a>
              </li>
              <li>
                <a
                  href="mailto:support@lasthope.example"
                  className="transition-colors hover:text-[var(--ink-primary)]"
                >
                  support@lasthope.example
                </a>
              </li>
              <li>
                <span className="text-[var(--ink-dim)]">
                  18+ or guardian consent required
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Legal / Risk Notice & Copyright Bar */}
        <div className="space-y-3 border-t border-[var(--line-subtle)] pt-8 text-xs leading-relaxed text-[var(--ink-dim)]">
          <p className="max-w-[84ch]">
            <strong className="font-semibold text-[var(--ink-muted)]">
              Use at your own risk.
            </strong>{' '}
            Last Hope is an experimental AI service provided &ldquo;as is,&rdquo;
            without guarantees. It is not medical, psychological, spiritual or
            legal advice, and it does not bring anyone back. You are responsible
            for how you use it. Not for anyone under 18 without a parent or
            guardian.
          </p>
          <div className="flex flex-col justify-between gap-2 pt-2 sm:flex-row sm:items-center">
            <p>
              Prices in other currencies are approximate; the final amount is
              shown at checkout. Taxes and availability vary by country.
            </p>
            <p className="shrink-0 font-medium text-[var(--ink-muted)]">
              © {year} Last Hope
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
