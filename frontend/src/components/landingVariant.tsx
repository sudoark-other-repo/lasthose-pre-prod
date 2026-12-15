import { createContext, useContext, type ReactNode } from 'react';

export type LandingVariantId = 'loved' | 'divine';

export interface LandingCopy {
  id: LandingVariantId;
  heroHeadline: string;
  heroSub: string;
  heroCta: string;
  stickyCta: string;
  captionSwitch: string;
  howSteps: { title: string; description: string }[];
  storiesHeading: string;
  storiesIntro: string;
  previewLabel: string;
  stories: { title: string; quote: string; description: string; requirement: string; sampleLine: string }[];
  experienceHeading: string;
  experienceIntro: string;
  features: Record<string, { title: string; summary: string; detail: string; highlights: string[] }>;
  pricingHeading: string;
  pricingSub: string;
  pricingCta: string;
  closingHeading: string;
  closingSub: string;
  closingCta: string;
  footerBlurb: string;
  careDescriptions: { ai: string; privacy: string; consent: string };
  faqAnswers: string[];
  modalTitle: string;
  modalReadyText: string;
  greetings: string[];
}

const LOVED: LandingCopy = {
  id: 'loved',
  heroHeadline: 'Never lose the ones you love.',
  heroSub: 'Share a photo and a recording. Keep them close, in a calm and private call.',
  heroCta: 'Preserve memories',
  stickyCta: 'Preserve memories',
  captionSwitch: 'Click a portrait to switch pose or avatar',
  howSteps: [
    { title: 'Your email', description: 'Sign in with a one-time code.' },
    { title: 'Verify', description: 'Enter the code we send you.' },
    { title: 'Share a photo and voice', description: 'Only of someone you may remember.' },
    { title: 'A brief meeting', description: '60 seconds, free.' },
    { title: 'Be together briefly', description: 'A live call, together, after payment.' },
  ],
  storiesHeading: 'Ways families keep them close',
  storiesIntro:
    'Every call begins with a single photograph and one short recording—made for quiet remembrance, never spectacle.',
  previewLabel: 'Meet them briefly',
  stories: [
    {
      title: 'Keeping a grandparent close',
      quote: 'The way they laughed.',
      description:
        'Use a favorite family portrait and an old voicemail to keep their familiar presence during quiet afternoons.',
      requirement: '1 photo · 30s voice clip',
      sampleLine: '“Tell me again about the house by the river.”',
    },
    {
      title: 'A quiet evening check-in',
      quote: 'The way they said your name.',
      description:
        'When a birthday or anniversary feels heavy, step into a calm 15-minute call and be with them again.',
      requirement: '1 photo · 45s voice clip',
      sampleLine: '“I’m proud of how far you’ve come this year.”',
    },
    {
      title: 'Keeping family warmth close',
      quote: 'The way they made you feel at home.',
      description:
        'Meet them in a 60-second sample first, with no commitment, then decide if you want a full conversation.',
      requirement: 'Free 60s sample first',
      sampleLine: '“Sit down for a minute—put the kettle on.”',
    },
  ],
  experienceHeading: 'What keeps them close to you',
  experienceIntro: 'Designed to keep them close, calmly and respectfully, from the start.',
  features: {
    expression: {
      title: 'Their face and expressions',
      summary: 'One clear photograph becomes a responsive, living presence.',
      detail:
        'Instead of replaying a static video loop, they listen to your pauses, blink naturally, and respond with the expressions you remember.',
      highlights: [
        'Works from a single front-facing photo',
        'Their gaze and natural movement',
        'No 3D scans or studio equipment needed',
      ],
    },
    voice: {
      title: 'Their voice, their way of speaking',
      summary: 'A brief recording carries their tone, pacing, and warmth.',
      detail:
        'Upload a clean 30 to 60 second recording—like a WhatsApp voice message or family video—and meet them for a sample before paying anything.',
      highlights: [
        'Supports everyday phone recordings',
        'Their gentle pacing and warmth',
        'Free 60-second preview before checkout',
      ],
    },
  },
  pricingHeading: 'One call, one clear price',
  pricingSub: 'Your 60-second meeting is free. You pay only if you want the full conversation.',
  pricingCta: 'Start with a free meeting',
  closingHeading: 'Keep them close, in your own time.',
  closingSub:
    'Start with a free 60-second meeting from a photo and a recording. Pay only if you decide to continue into a 15-minute call.',
  closingCta: 'Preserve memories',
  footerBlurb:
    'A calm, private AI companion service for remembrance. Share a photo and a short recording to keep a loved one close.',
  careDescriptions: {
    ai: 'Never presented as the real person.',
    privacy: 'Their photo is kept only for your session.',
    consent: 'Upload only people you have the right to remember.',
  },
  faqAnswers: [
    'Just one clear, front-facing photograph and a short recording of them (30 to 60 seconds works best). Everyday phone voicemails, WhatsApp voice notes, or family video clips are enough.',
    'After verifying your email with a one-time code and uploading your photo and audio, we create your 60-second meeting, at no cost. You only pay if you choose to continue into a full 15-minute call.',
    'Yes. Your uploads are used strictly to create your private session and are never shared publicly or used for unrelated profiles. You can remove your uploads whenever you wish.',
    'No. Last Hope is an AI companion designed for keeping loved ones close. It is not medical, psychological, or spiritual treatment, and we always state clearly that it is an AI.',
    'You must be 18 or older (or have a parent or guardian’s consent) and only upload photos and recordings of people you have the right and consent to remember.',
  ],
  modalTitle: 'Meet them in a free sample',
  modalReadyText:
    'Your private session is ready. Next, you’ll share a photo and a short recording to meet them in your sample.',
  greetings: [
    '“I’m right here. Tell me about your day.”',
    '“Good to see your face again. Pull up a chair.”',
    '“Take a breath. I’m listening whenever you’re ready.”',
  ],
};

const DIVINE: LandingCopy = {
  id: 'divine',
  heroHeadline: 'Keep the divine close to you.',
  heroSub: 'Share an image and a recording. Keep the divine close, in a calm and private call.',
  heroCta: 'Seek darshan',
  stickyCta: 'Seek darshan',
  captionSwitch: 'Click an image to switch form or avatar',
  howSteps: [
    { title: 'Your email', description: 'Sign in with a one-time code.' },
    { title: 'Verify', description: 'Enter the code we send you.' },
    { title: 'Share an image and voice', description: 'Only of a form you may revere.' },
    { title: 'A brief darshan', description: '60 seconds, free.' },
    { title: 'Be with them briefly', description: 'A live call, together, after payment.' },
  ],
  storiesHeading: 'Ways devotees keep them close',
  storiesIntro:
    'Every call begins with a single image and one short recording—made for quiet devotion, never spectacle.',
  previewLabel: 'Meet them briefly',
  stories: [
    {
      title: 'Keeping their blessings close',
      quote: 'The way they blessed.',
      description:
        'From a favorite sacred portrait and an old chant, be with them again during quiet mornings.',
      requirement: '1 image · 30s chant clip',
      sampleLine: '“Tell me again about the path to peace.”',
    },
    {
      title: 'A quiet morning prayer',
      quote: 'The way they said your name.',
      description:
        'When a festival or holy day feels heavy, step into a calm 15-minute call and be with them again.',
      requirement: '1 image · 45s chant clip',
      sampleLine: '“I’m proud of how far you’ve come this year.”',
    },
    {
      title: 'Keeping divine warmth close',
      quote: 'The way they made you feel at home.',
      description:
        'Meet them in a 60-second sample first, with no commitment, then decide if you want a full conversation.',
      requirement: 'Free 60s sample first',
      sampleLine: '“Sit down for a moment—rest here a while.”',
    },
  ],
  experienceHeading: 'What brings them close to you',
  experienceIntro: 'Designed to keep them close, calmly and respectfully, from the start.',
  features: {
    expression: {
      title: 'Their divine form & grace',
      summary: 'One sacred image becomes a responsive, living presence.',
      detail:
        'Instead of replaying a static video loop, they listen to your pauses, blink naturally, and respond with the grace you remember.',
      highlights: [
        'Works from a single sacred image',
        'Their gaze and natural movement',
        'No 3D scans or studio equipment needed',
      ],
    },
    voice: {
      title: 'Their sacred voice & chanting',
      summary: 'A brief recording carries their tone, pacing, and warmth.',
      detail:
        'Upload a clean 30 to 60 second recording—like a temple chant or family prayer—and meet them for a sample before paying anything.',
      highlights: [
        'Supports everyday phone recordings',
        'Their gentle pacing and warmth',
        'Free 60-second preview before checkout',
      ],
    },
  },
  pricingHeading: 'One call, one clear price',
  pricingSub: 'Your 60-second darshan is free. You pay only if you want the full conversation.',
  pricingCta: 'Start with a free darshan',
  closingHeading: 'Keep the divine close, in your own time.',
  closingSub:
    'Begin with a free 60-second darshan from an image and a recording. Pay only if you decide to continue into a 15-minute call.',
  closingCta: 'Seek darshan',
  footerBlurb:
    'A calm, private AI companion service for remembrance. Share an image and a short recording to keep the divine close.',
  careDescriptions: {
    ai: 'Never presented as the real person.',
    privacy: 'Their image is kept only for your session.',
    consent: 'Upload only forms you have the right to revere.',
  },
  faqAnswers: [
    'Just one clear, front-facing image and a short recording of them (30 to 60 seconds works best). Everyday temple chants, prayers, or family video clips are enough.',
    'After verifying your email with a one-time code and uploading your photo and audio, we create your 60-second darshan, at no cost. You only pay if you choose to continue into a full 15-minute call.',
    'Yes. Your uploads are used strictly to create your private session and are never shared publicly or used for unrelated profiles. You can remove your uploads whenever you wish.',
    'No. Last Hope is an AI companion designed for keeping divine ideals close. It is not medical, psychological, or spiritual treatment, and we always state clearly that it is an AI.',
    'You must be 18 or older (or have a parent or guardian’s consent) and only upload images and recordings of forms you have the right and consent to revere.',
  ],
  modalTitle: 'Seek darshan in a free sample',
  modalReadyText:
    'Your private session is ready. Next, you’ll share an image and a short recording to receive darshan in your sample.',
  greetings: [
    '“Come, sit with me. Tell me your heart.”',
    '“Good to see you again. Rest here a while.”',
    '“Take a breath. I’m listening whenever you’re ready.”',
  ],
};

export const LANDING_COPIES: Record<LandingVariantId, LandingCopy> = {
  loved: LOVED,
  divine: DIVINE,
};

const LandingVariantContext = createContext<LandingCopy>(LOVED);

export function LandingVariantProvider({
  variant,
  children,
}: {
  variant: LandingVariantId;
  children: ReactNode;
}) {
  return (
    <LandingVariantContext.Provider value={LANDING_COPIES[variant]}>
      {children}
    </LandingVariantContext.Provider>
  );
}

export function useLandingCopy(): LandingCopy {
  return useContext(LandingVariantContext);
}
