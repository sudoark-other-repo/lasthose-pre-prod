import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_ROOT = path.resolve(__dirname, '..');
export const BUNDLE_ROOT = path.resolve(BACKEND_ROOT, '..');
export const REPO_ROOT = path.resolve(BUNDLE_ROOT, '..');
export const PROJECTS_DIR =
  process.env.AVATARS_DIR?.trim() ||
  (fs.existsSync(path.join(BUNDLE_ROOT, 'avatars'))
    ? path.join(BUNDLE_ROOT, 'avatars')
    : path.join(REPO_ROOT, 'projects'));

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function getEnv(key: string): string {
  if (process.env[key]?.trim()) return process.env[key]!.trim();
  const localEnv = parseEnvFile(path.join(BACKEND_ROOT, '.env'));
  if (localEnv[key]) return localEnv[key];
  const demoEnv = parseEnvFile(path.join(REPO_ROOT, 'apps', 'avatar-demo', '.env.local'));
  if (demoEnv[key]) return demoEnv[key];
  return '';
}

export function getDefaultAgentIds(): Record<string, string> {
  const raw = getEnv('DEMO_AGENT_IDS');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === 'object' && parsed !== null) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) out[k.toLowerCase()] = v.trim();
      }
      return out;
    }
  } catch {
    /* fallback to plain string */
  }
  return { en: raw };
}

export interface AvatarSummary {
  id: string;
  name: string;
  ready: boolean;
  languages: string[];
  mavatarPath: string;
  wsPath: string;
}

export function safeAvatarDir(avatarId: string): string | null {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(avatarId)) return null;
  const dir = path.join(PROJECTS_DIR, avatarId);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  return dir;
}

export function listAvatars(): AvatarSummary[] {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  const agents = getDefaultAgentIds();
  const languages = Object.keys(agents);
  const entries = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true });
  const results: AvatarSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(PROJECTS_DIR, entry.name);
    const rigPath = path.join(dir, 'rig.json');
    if (!fs.existsSync(rigPath)) continue;

    let name = entry.name
      .split(/[-_]/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    const avatarJsonPath = path.join(dir, 'avatar.json');
    if (fs.existsSync(avatarJsonPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(avatarJsonPath, 'utf8')) as { name?: string };
        if (meta.name?.trim()) name = meta.name.trim();
      } catch {
        /* ignore */
      }
    }

    results.push({
      id: entry.name,
      name,
      ready: true,
      languages: languages.length ? languages : ['en'],
      mavatarPath: `/api/avatars/${entry.name}/mavatar`,
      wsPath: `/ws/stream?avatarId=${entry.name}&language=en`,
    });
  }

  return results;
}

export const LANDING_AVATARS_FILE = path.join(BACKEND_ROOT, 'landing-avatars.json');

export type LandingAvatarSpec =
  | string
  | {
      id: string;
      name?: string;
      relation?: string;
      greetingLine?: string;
    };

export interface LandingAvatarItem {
  id: string;
  name: string;
  relation: string;
  greetingLine: string;
  ready: boolean;
  sourcePath: string;
  mavatarPath: string;
  wsPath: string;
}

export type LandingVariant = 'loved' | 'divine';

const DEFAULT_LANDING_IDS_BY_VARIANT: Record<LandingVariant, string[]> = {
  loved: ['cloud-226542', 'new-2-126936', 'new-3-618092'],
  divine: ['god-krishna', 'ideal-bhagat-singh', 'ideal-rani-lakshmibai'],
};

export function normalizeLandingVariant(raw?: string | null): LandingVariant {
  return raw?.trim().toLowerCase() === 'divine' ? 'divine' : 'loved';
}

function resolveLandingSpecs(specs: LandingAvatarSpec[], available: AvatarSummary[]): LandingAvatarItem[] {
  const byId = new Map(available.map((a) => [a.id, a]));
  const seen = new Set<string>();
  const out: LandingAvatarItem[] = [];
  const staticBase = (process.env.AVATARS_BASE_URL || (process.env.VERCEL ? '/avatars' : '')).replace(/\/$/, '');

  for (const spec of specs) {
    const rawId = typeof spec === 'string' ? spec : spec?.id;
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!id || seen.has(id)) continue;
    const match = byId.get(id);
    if (!match && !staticBase) continue;
    seen.add(id);
    const meta: { name?: string; relation?: string; greetingLine?: string } =
      typeof spec === 'object' && spec !== null ? spec : {};
    const displayName = meta.name?.trim() || match?.name || id;
    out.push({
      id,
      name: displayName,
      relation: meta.relation?.trim() || 'Live avatar',
      greetingLine: meta.greetingLine?.trim() || `“Hi, I’m ${displayName}. Let’s talk.”`,
      ready: match ? match.ready : true,
      sourcePath: staticBase ? `${staticBase}/${encodeURIComponent(id)}/source.png` : `/api/avatars/${encodeURIComponent(id)}/source.png`,
      mavatarPath: staticBase ? `${staticBase}/${encodeURIComponent(id)}/avatar.mavatar` : match!.mavatarPath,
      wsPath: match?.wsPath || `/ws/stream?avatarId=${encodeURIComponent(id)}&language=en`,
    });
  }
  return out;
}

function parseLandingSpecList(raw: unknown): LandingAvatarSpec[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is LandingAvatarSpec =>
      (typeof item === 'string' && item.trim().length > 0) ||
      (typeof item === 'object' && item !== null && typeof (item as { id?: unknown }).id === 'string'),
  );
}

export function getLandingAvatars(variantInput?: string | null): {
  variant: LandingVariant;
  avatars: LandingAvatarItem[];
  source: 'env' | 'file' | 'auto';
} {
  const variant = normalizeLandingVariant(variantInput);
  const available = listAvatars().filter((a) => a.ready);

  const envRaw =
    getEnv(variant === 'divine' ? 'LANDING_AVATAR_IDS_DIVINE' : 'LANDING_AVATAR_IDS_LOVED') ||
    getEnv('LANDING_AVATAR_IDS');
  if (envRaw) {
    let specs: LandingAvatarSpec[];
    if (envRaw.startsWith('[')) {
      try {
        specs = parseLandingSpecList(JSON.parse(envRaw));
      } catch {
        specs = [];
      }
    } else {
      specs = envRaw.split(',').map((s) => s.trim()).filter(Boolean);
    }
    const resolved = resolveLandingSpecs(specs, available);
    if (resolved.length > 0) return { variant, avatars: resolved, source: 'env' };
  }

  if (fs.existsSync(LANDING_AVATARS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LANDING_AVATARS_FILE, 'utf8')) as unknown;
      let list: unknown;
      if (Array.isArray(parsed)) {
        list = parsed;
      } else if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        list = obj[variant] ?? obj.avatars;
      }
      const resolved = resolveLandingSpecs(parseLandingSpecList(list), available);
      if (resolved.length > 0) return { variant, avatars: resolved, source: 'file' };
    } catch {
      /* fall through to auto */
    }
  }

  const preferred = resolveLandingSpecs(DEFAULT_LANDING_IDS_BY_VARIANT[variant], available);
  if (preferred.length >= 3) return { variant, avatars: preferred.slice(0, 3), source: 'auto' };
  const remaining = available.filter((a) => !preferred.some((p) => p.id === a.id));
  const combined = [...preferred, ...resolveLandingSpecs(remaining.map((r) => r.id), available)];
  return { variant, avatars: combined.slice(0, 3), source: 'auto' };
}

export function saveLandingAvatars(
  specs: LandingAvatarSpec[],
  variantInput?: string | null,
): LandingAvatarItem[] {
  const variant = normalizeLandingVariant(variantInput);
  const available = listAvatars().filter((a) => a.ready);
  const resolved = resolveLandingSpecs(specs, available);
  if (resolved.length === 0) {
    throw new Error('Provide at least one valid, ready avatar id.');
  }
  const normalized = resolved.map((a) => ({
    id: a.id,
    name: a.name,
    relation: a.relation,
    greetingLine: a.greetingLine,
  }));
  let doc: Record<string, unknown> = {};
  if (fs.existsSync(LANDING_AVATARS_FILE)) {
    try {
      const existing = JSON.parse(fs.readFileSync(LANDING_AVATARS_FILE, 'utf8')) as unknown;
      if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
        doc = { ...(existing as Record<string, unknown>) };
      }
    } catch {
      doc = {};
    }
  }
  doc[variant] = normalized;
  fs.writeFileSync(LANDING_AVATARS_FILE, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  return resolved;
}
