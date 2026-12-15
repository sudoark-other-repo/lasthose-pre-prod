export interface AvatarPreset {
  id: string;
  name: string;
  relation: string;
  image: string;
  alt: string;
  greetingLine: string;
}

export interface CurrencyOption {
  name: string;
  code: string;
  symbol: string;
  rate: number;
  regions: string[];
}

export interface PersonalStory {
  id: string;
  image: string;
  alt: string;
  title: string;
  quote: string;
  description: string;
  requirement: string;
  sampleLine: string;
}

export interface CallFeature {
  id: string;
  title: string;
  summary: string;
  detail: string;
  highlights: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export const BASE_INR = 499;

export const CURRENCIES: CurrencyOption[] = [
  { name: 'India', code: 'INR', symbol: '₹', rate: 1, regions: ['IN'] },
  { name: 'United States', code: 'USD', symbol: '$', rate: 0.012, regions: ['US'] },
  { name: 'United Kingdom', code: 'GBP', symbol: '£', rate: 0.0095, regions: ['GB'] },
  { name: 'Europe (EUR)', code: 'EUR', symbol: '€', rate: 0.011, regions: ['DE', 'FR', 'IT', 'ES', 'NL'] },
  { name: 'Canada', code: 'CAD', symbol: 'C$', rate: 0.017, regions: ['CA'] },
  { name: 'Australia', code: 'AUD', symbol: 'A$', rate: 0.019, regions: ['AU'] },
  { name: 'Singapore', code: 'SGD', symbol: 'S$', rate: 0.016, regions: ['SG'] },
  { name: 'UAE', code: 'AED', symbol: 'AED ', rate: 0.044, regions: ['AE'] },
  { name: 'Other (shown in USD)', code: 'USD', symbol: '$', rate: 0.012, regions: [] },
];

export const STORIES: PersonalStory[] = [
  {
    id: 'story-1',
    image: '/images/moment-1.jpg',
    alt: 'An elderly woman smiling while holding a framed family photograph',
    title: 'Keeping a grandparent close',
    quote: 'The way they laughed.',
    description:
      'Use a favorite family portrait and an old voicemail to keep their familiar presence during quiet afternoons.',
    requirement: '1 photo · 30s voice clip',
    sampleLine: '“Tell me again about the house by the river.”',
  },
  {
    id: 'story-2',
    image: '/images/moment-2.jpg',
    alt: 'An adult son sitting quietly listening to a voice recording on his phone',
    title: 'A quiet evening check-in',
    quote: 'The way they said your name.',
    description:
      'When a birthday or anniversary feels heavy, step into a calm 15-minute call and be with them again.',
    requirement: '1 photo · 45s voice clip',
    sampleLine: '“I’m proud of how far you’ve come this year.”',
  },
  {
    id: 'story-3',
    image: '/images/moment-3.jpg',
    alt: 'A warm family moment at a wooden kitchen table in morning light',
    title: 'Keeping family warmth close',
    quote: 'The way they made you feel at home.',
    description:
      'Meet them in a 60-second sample first, with no commitment, then decide if you want a full conversation.',
    requirement: 'Free 60s sample first',
    sampleLine: '“Sit down for a minute—put the kettle on.”',
  },
];

export const CALL_FEATURES: CallFeature[] = [
  {
    id: 'expression',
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
  {
    id: 'voice',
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
  {
    id: 'privacy',
    title: 'A calm, private room',
    summary: 'Your uploads are used only for your session, with clear boundaries.',
    detail:
      'Every call runs in a private 1-on-1 room. Last Hope is always transparent that it is an AI companion for comfort and remembrance—never the real person.',
    highlights: [
      'Private session tied to your verified email',
      'Delete your photo and audio anytime',
      'Honest, non-clinical comfort',
    ],
  },
];

export const FAQS: FaqItem[] = [
  {
    question: 'What do I need to upload to start?',
    answer:
      'Just one clear, front-facing photograph and a short recording of them (30 to 60 seconds works best). Everyday phone voicemails, WhatsApp voice notes, or family video clips are enough.',
  },
  {
    question: 'How does the free 60-second sample work?',
    answer:
      'After verifying your email with a one-time code and uploading your photo and audio, we create your 60-second meeting, at no cost. You only pay if you choose to continue into a full 15-minute call.',
  },
  {
    question: 'Are my photos and voice recordings kept private?',
    answer:
      'Yes. Your uploads are used strictly to create your private session and are never shared publicly or used for unrelated profiles. You can remove your uploads whenever you wish.',
  },
  {
    question: 'Is this therapy or a replacement for the real person?',
    answer:
      'No. Last Hope is an AI companion designed for keeping loved ones close. It is not medical, psychological, or spiritual treatment, and we always state clearly that it is an AI.',
  },
  {
    question: 'Who is allowed to create an avatar?',
    answer:
      'You must be 18 or older (or have a parent or guardian’s consent) and only upload photos and recordings of people you have the right and consent to remember.',
  },
];
