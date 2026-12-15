import { motion } from 'framer-motion';
import { useLandingCopy } from './landingVariant';
import { ImagePlus, LockKeyhole, Mail, PhoneCall, PlayCircle } from 'lucide-react';

const STEPS = [
  {
    icon: Mail,
    title: 'Your email',
    description: 'Sign in with a one-time code.',
  },
  {
    icon: LockKeyhole,
    title: 'Verify',
    description: 'Enter the code we send you.',
  },
  {
    icon: ImagePlus,
    title: 'Share a photo and voice',
    description: 'Only of someone you may remember.',
  },
  {
    icon: PlayCircle,
    title: 'A brief meeting',
    description: '60 seconds, free.',
    highlight: 'free',
  },
  {
    icon: PhoneCall,
    title: 'Be together briefly',
    description: 'A live call, together, after payment.',
  },
];

export function HowItWorks() {
  const copy = useLandingCopy();
  return (
    <section
      id="how-it-works"
      className="border-t border-[var(--line-subtle)] px-6 py-20 md:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
          How it works
        </h2>

        <div className="mt-10 grid grid-cols-1 border-t border-[var(--line-subtle)] md:grid-cols-5">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{
                  duration: 0.45,
                  delay: index * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`py-6 md:py-8 ${
                  index > 0
                    ? 'border-t border-[var(--line-subtle)] md:border-l md:border-t-0 md:pl-6'
                    : ''
                } md:pr-5`}
              >
                <div className="flex items-center gap-3 md:block">
                  <Icon
                    className="h-7 w-7 shrink-0 text-[var(--ink-muted)]"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <div className="md:mt-5">
                    <h3 className="text-lg font-medium text-[var(--ink-primary)]">
                      {copy.howSteps[index]?.title ?? step.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                      {step.highlight ? (
                        <>
                          60 seconds,{' '}
                          <span className="font-semibold text-[var(--accent-gold)]">
                            free
                          </span>
                          .
                        </>
                      ) : (
                        copy.howSteps[index]?.description ?? step.description
                      )}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
