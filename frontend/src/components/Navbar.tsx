import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { LandingVariantId } from './landingVariant';

interface NavbarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenSample: () => void;
  variant: LandingVariantId;
  onVariantChange: (v: LandingVariantId) => void;
}

export function Navbar({ theme, onToggleTheme, onOpenSample, variant, onVariantChange }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'border-b border-[var(--line-subtle)] bg-[var(--bg-nav-blur)] backdrop-blur-md'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex max-w-[1120px] items-center justify-between px-6 py-4">
        <a
          href="#"
          className="font-serif-display text-xl font-medium tracking-tight text-[var(--ink-primary)] transition-opacity hover:opacity-85"
        >
          Last Hope
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          <a
            href="#how-it-works"
            className="text-sm text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            How it works
          </a>
          <a
            href="#stories"
            className="text-sm text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            Stories
          </a>
          <a
            href="#pricing"
            className="text-sm text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            Pricing
          </a>
          <a
            href="#faq"
            className="text-sm text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            FAQ
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center rounded-full border border-[var(--line-subtle)] bg-[var(--bg-elevated)] p-1"
            role="group"
            aria-label="Landing page theme"
          >
            {([
              ['loved', 'Loved ones', 'Loved'],
              ['divine', 'Gods & ideals', 'Gods'],
            ] as const).map(([id, label, short]) => (
              <button
                key={id}
                type="button"
                aria-pressed={variant === id}
                onClick={() => onVariantChange(id)}
                className={`cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 ${
                  variant === id
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            title={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--line-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition-colors hover:border-[var(--line-strong)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSample}
            className="cursor-pointer rounded-full bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-medium text-[var(--btn-primary-fg)] transition-all duration-150 hover:-translate-y-px hover:bg-[var(--btn-primary-hover)] active:translate-y-0"
          >
            Start free sample
          </button>
        </div>
      </div>
    </header>
  );
}
