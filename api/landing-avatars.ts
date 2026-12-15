import landingConfig from '../backend/landing-avatars.json' with { type: 'json' };

type LandingVariant = 'loved' | 'divine';

interface AvatarMeta {
  id: string;
  name?: string;
  relation?: string;
  greetingLine?: string;
}

function normalizeVariant(raw: string | null): LandingVariant {
  return raw?.trim().toLowerCase() === 'divine' ? 'divine' : 'loved';
}

function parseEnvList(raw: string | undefined): AvatarMeta[] {
  if (!raw?.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) =>
            typeof item === 'string'
              ? { id: item.trim() }
              : typeof item === 'object' && item !== null && typeof (item as { id?: unknown }).id === 'string'
                ? (item as AvatarMeta)
                : null,
          )
          .filter((x): x is AvatarMeta => Boolean(x?.id));
      }
    } catch {
      return [];
    }
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((id) => ({ id }));
}

export function GET(request: Request) {
  const url = new URL(request.url);
  const variant = normalizeVariant(url.searchParams.get('variant'));
  const baseUrl = (process.env.AVATARS_BASE_URL || '/avatars').replace(/\/$/, '');

  const envRaw =
    process.env[variant === 'divine' ? 'LANDING_AVATAR_IDS_DIVINE' : 'LANDING_AVATAR_IDS_LOVED'] ||
    process.env.LANDING_AVATAR_IDS;
  const envSpecs = parseEnvList(envRaw);
  const fileSpecs = ((landingConfig as Record<string, AvatarMeta[]>)[variant] ?? []).filter(
    (item) => item?.id,
  );

  const source = envSpecs.length > 0 ? 'env' : 'file';
  const specs = envSpecs.length > 0 ? envSpecs : fileSpecs;

  const avatars = specs.slice(0, 3).map((item) => {
    const id = item.id.trim();
    const name = item.name?.trim() || id;
    return {
      id,
      name,
      relation: item.relation?.trim() || 'Live avatar',
      greetingLine: item.greetingLine?.trim() || `“Hi, I’m ${name}. Let’s talk.”`,
      ready: true,
      sourcePath: `${baseUrl}/${encodeURIComponent(id)}/source.png`,
      mavatarPath: `${baseUrl}/${encodeURIComponent(id)}/avatar.mavatar`,
    };
  });

  return Response.json({ variant, avatars, source });
}
