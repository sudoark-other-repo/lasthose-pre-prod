import { Bot, CheckCircle2, HeartHandshake, Lock } from 'lucide-react';
import { useLandingCopy } from './landingVariant';

const PILLARS = [
  {
    icon: Bot,
    title: 'Always an AI',
    description: 'Never presented as the real person.',
  },
  {
    icon: HeartHandshake,
    title: 'Comfort, not treatment',
    description: 'Not therapy or medical care.',
  },
  {
    icon: Lock,
    title: 'Private by design',
    description: 'Their photo is kept only for your session.'
  },
  {
    icon: CheckCircle2,
    title: 'With consent',
    description: 'Upload only people you have the right to remember.',
  },
];

export function CareAndTrust() {
  const copy = useLandingCopy();
  return (
    <section id="care" className="px-6 py-20 md:py-24">
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
          Made with care
        </h2>

        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title}>
                <Icon
                  className="h-7 w-7 text-[var(--ink-muted)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <h3 className="mt-4 text-lg font-medium text-[var(--ink-primary)]">
                  {pillar.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {pillar.title === 'Always an AI'
                  ? copy.careDescriptions.ai
                  : pillar.title === 'Private by design'
                    ? copy.careDescriptions.privacy
                    : pillar.title === 'With consent'
                      ? copy.careDescriptions.consent
                      : pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-12 rounded-2xl border border-[var(--line-subtle)] bg-[var(--bg-elevated)] px-6 py-4 text-sm text-[var(--ink-muted)]">
          <strong className="font-semibold text-[var(--ink-primary)]">
            If you are struggling,
          </strong>{' '}
          please reach out to someone you trust or a local support line. In an
          emergency, call your local emergency number.
        </div>
      </div>
    </section>
  );
}
