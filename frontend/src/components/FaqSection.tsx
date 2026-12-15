import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { FAQS } from '../data/landingData';
import { useLandingCopy } from './landingVariant';

export function FaqSection() {
  const copy = useLandingCopy();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="border-t border-[var(--line-subtle)] px-6 py-20 md:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
              Frequently asked questions
            </h2>
            <p className="mt-3 text-base text-[var(--ink-muted)]">
              Clear answers about how Last Hope works, what you need to begin,
              and how your uploads are handled.
            </p>
          </div>

          <div className="divide-y divide-[var(--line-subtle)] border-y border-[var(--line-subtle)] lg:col-span-8">
            {FAQS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left transition-colors hover:text-[var(--ink-primary)]"
                  >
                    <span className="text-base font-medium text-[var(--ink-primary)] sm:text-lg">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 pr-8 text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                          {copy.faqAnswers[idx] ?? item.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
