import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { useLandingCopy } from './landingVariant';

interface SampleModalProps {
  open: boolean;
  onClose: () => void;
}

export function SampleModal({ open, onClose }: SampleModalProps) {
  const copy = useLandingCopy();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'ready'>('email');
  const [code, setCode] = useState('');

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStep('code');
  };

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 4) return;
    setStep('ready');
  };

  const resetAndClose = () => {
    onClose();
    window.setTimeout(() => {
      setStep('email');
      setCode('');
    }, 200);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={resetAndClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sample-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-[var(--line-strong)] bg-[var(--bg-elevated)] p-7 text-[var(--ink-primary)] shadow-2xl"
          >
            <button
              type="button"
              onClick={resetAndClose}
              aria-label="Close dialog"
              className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-band)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>

            {step === 'email' && (
              <form onSubmit={handleEmailSubmit}>
                <h2
                  id="sample-modal-title"
                  className="text-2xl font-medium text-[var(--ink-primary)]"
                >
                  {copy.modalTitle}
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  Enter your email to receive a one-time verification code. No
                  password or card required.
                </p>

                <label
                  htmlFor="sample-email"
                  className="mt-6 block text-xs font-medium text-[var(--ink-muted)]"
                >
                  Your email
                </label>
                <input
                  id="sample-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-4 py-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-dim)]"
                />

                <button
                  type="submit"
                  className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--btn-primary-bg)] px-5 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors hover:bg-[var(--btn-primary-hover)]"
                >
                  <span>Send one-time code</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {step === 'code' && (
              <form onSubmit={handleCodeSubmit}>
                <h2
                  id="sample-modal-title"
                  className="text-2xl font-medium text-[var(--ink-primary)]"
                >
                  Check your email
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  We sent a one-time code to{' '}
                  <span className="text-[var(--ink-primary)]">{email}</span>.
                </p>

                <label
                  htmlFor="sample-otp"
                  className="mt-6 block text-xs font-medium text-[var(--ink-muted)]"
                >
                  Verification code
                </label>
                <input
                  id="sample-otp"
                  type="text"
                  inputMode="numeric"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-4 py-3 text-sm tracking-widest text-[var(--ink-primary)] placeholder:tracking-normal placeholder:text-[var(--ink-dim)]"
                />

                <button
                  type="submit"
                  className="mt-5 w-full cursor-pointer rounded-xl bg-[var(--accent-gold)] px-5 py-3 text-sm font-semibold text-[#0f1c1e] transition-colors hover:bg-[var(--accent-gold-hover)]"
                >
                  Verify &amp; continue
                </button>
              </form>
            )}

            {step === 'ready' && (
              <div className="py-2 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--accent-call)]" />
                <h2
                  id="sample-modal-title"
                  className="mt-4 text-2xl font-medium text-[var(--ink-primary)]"
                >
                  You&rsquo;re verified
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  {copy.modalReadyText}
                </p>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="mt-6 w-full cursor-pointer rounded-xl bg-[var(--btn-primary-bg)] px-5 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors hover:bg-[var(--btn-primary-hover)]"
                >
                  Done
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
