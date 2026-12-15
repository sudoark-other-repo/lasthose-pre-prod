import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Eye, Mic, ShieldCheck } from 'lucide-react';
import { CALL_FEATURES } from '../data/landingData';
import { useLandingCopy } from './landingVariant';

const FEATURE_ICONS = {
  expression: Eye,
  voice: Mic,
  privacy: ShieldCheck,
} as const;

export function CallExperience() {
  const copy = useLandingCopy();
  const features = CALL_FEATURES.map((f) => ({ ...f, ...(copy.features[f.id] ?? {}) }));
  const [activeId, setActiveId] = useState(CALL_FEATURES[0].id);
  const activeFeature = features.find((f) => f.id === activeId) ?? features[0];

  return (
    <section
      id="experience"
      className="border-t border-[var(--line-subtle)] px-6 py-20 md:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
          {copy.experienceHeading}
        </h2>
        <p className="mt-3 max-w-[54ch] text-base text-[var(--ink-muted)]">
          {copy.experienceIntro}
        </p>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left selector tabs */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            {features.map((feature) => {
              const Icon =
                FEATURE_ICONS[feature.id as keyof typeof FEATURE_ICONS] ?? Eye;
              const isSelected = feature.id === activeFeature.id;

              return (
                <button
                  key={feature.id}
                  type="button"
                  onClick={() => setActiveId(feature.id)}
                  className={`flex cursor-pointer items-start gap-4 rounded-2xl border p-5 text-left transition-all duration-150 ${
                    isSelected
                      ? 'border-[var(--line-strong)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--line-subtle)] bg-transparent hover:border-[var(--line-strong)] hover:bg-[var(--bg-elevated)]/50'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                      isSelected
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]'
                        : 'border-[var(--line-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-[var(--ink-primary)]">
                      {feature.title}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--ink-muted)]">
                      {feature.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right detail panel */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeFeature.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full flex-col justify-between rounded-2xl border border-[var(--line-subtle)] bg-[var(--bg-elevated)] p-7 sm:p-9"
              >
                <div>
                  <h3 className="text-2xl font-medium text-[var(--ink-primary)] sm:text-3xl">
                    {activeFeature.title}
                  </h3>
                  <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[var(--ink-muted)]">
                    {activeFeature.detail}
                  </p>
                </div>

                <ul className="mt-8 space-y-3 border-t border-[var(--line-subtle)] pt-6">
                  {activeFeature.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-3 text-sm text-[var(--ink-primary)]"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-call)]/15 text-[var(--accent-call)]">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
