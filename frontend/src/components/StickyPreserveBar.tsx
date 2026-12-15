import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useLandingCopy } from './landingVariant';

interface StickyPreserveBarProps {
  visible: boolean;
  onOpenSample: () => void;
}

/** Floating pill CTA that slides in once the page is scrolled. */
export function StickyPreserveBar({ visible, onOpenSample }: StickyPreserveBarProps) {
  const copy = useLandingCopy();
  const reduceMotion = useReducedMotion();
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
          animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
          transition={{ duration: reduceMotion ? 0.01 : 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
          style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onOpenSample}
            className="pointer-events-auto flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-gold)] px-6 py-3 text-base font-semibold text-[#0f1c1e] shadow-lg shadow-black/20 transition-all duration-150 hover:-translate-y-px hover:bg-[var(--accent-gold-hover)] active:translate-y-0"
          >
            {copy.stickyCta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
