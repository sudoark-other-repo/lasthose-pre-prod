import { useState } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { STORIES } from '../data/landingData';
import { useLandingCopy } from './landingVariant';

export function PersonalStories() {
  const copy = useLandingCopy();
  const [playingId, setPlayingId] = useState<string | null>(null);

  const togglePreview = (id: string) => {
    setPlayingId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="stories"
      className="border-t border-[var(--line-subtle)] px-6 py-20 md:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 className="text-3xl text-[var(--ink-primary)] sm:text-4xl">
              {copy.storiesHeading}
            </h2>
            <p className="mt-3 max-w-[52ch] text-base text-[var(--ink-muted)]">
              {copy.storiesIntro}
            </p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
          {STORIES.map((story, index) => {
            const isPlaying = playingId === story.id;
            const s = { ...story, ...(copy.stories[index] ?? {}) };
            return (
              <motion.article
                key={story.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{
                  duration: 0.5,
                  delay: index * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--line-subtle)] bg-[var(--bg-elevated)] transition-colors duration-200 hover:border-[var(--line-strong)]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-band)]">
                  <img
                    src={story.image}
                    alt={story.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--accent-gold)]">
                    <span>{s.quote}</span>
                    <span className="text-[var(--ink-dim)]">
                      {s.requirement}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-xl font-medium text-[var(--ink-primary)]">
                    {s.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                    {s.description}
                  </p>

                  <div className="mt-5 border-t border-[var(--line-subtle)] pt-4">
                    <button
                      type="button"
                      onClick={() => togglePreview(story.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--line-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--line-strong)]"
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2.5 font-medium text-[var(--ink-primary)]">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-call)] text-white">
                          {isPlaying ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                          )}
                        </span>
                        <span className="truncate">
                          {isPlaying ? s.sampleLine : copy.previewLabel}
                        </span>
                      </span>

                      {isPlaying && (
                        <span
                          aria-hidden="true"
                          className="flex h-4 shrink-0 items-center gap-0.5"
                        >
                          {[0.4, 0.9, 0.6, 1, 0.5].map((h, i) => (
                            <motion.span
                              key={i}
                              animate={{ scaleY: [0.35, h, 0.35] }}
                              transition={{
                                duration: 0.9,
                                repeat: Infinity,
                                delay: i * 0.12,
                              }}
                              className="h-3.5 w-0.5 rounded-full bg-[var(--accent-call)]"
                            />
                          ))}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
