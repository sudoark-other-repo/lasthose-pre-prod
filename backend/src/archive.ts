import { packAvatar, parseManifest, type AvatarManifest } from 'mesh-avatar';

type Files = Record<string, Uint8Array>;

export async function packProjectAvatar(
  read: (paths: Set<string>) => Promise<Files>,
  { name, includeSource = true }: { name: string; includeSource?: boolean },
): Promise<Uint8Array> {
  const wanted = new Set([
    'avatar.json',
    'rig.json',
    'built/layers.json',
    'built/sprites/sprites.json',
    'built/overlays/overlays.json',
  ]);
  const metadata = await read(wanted);
  const json = (filePath: string) => {
    try {
      return JSON.parse(new TextDecoder().decode(metadata[filePath]));
    } catch {
      throw new Error(`${filePath}: invalid JSON`);
    }
  };
  const manifest = metadata['avatar.json'] ? parseManifest(json('avatar.json')) : undefined;
  const source = manifest?.source ?? 'source.png';
  const thumbnail = manifest?.thumbnail ?? 'thumbnail.png';
  wanted.add('built/base.png');
  wanted.add('built/hairmask.png');
  wanted.add(thumbnail);
  if (json('rig.json').cloth?.length) wanted.add('built/base_cloth.png');
  if (includeSource) wanted.add(source);

  for (const [metaPath, prefix] of [
    ['built/layers.json', 'built/'],
    ['built/sprites/sprites.json', 'built/sprites/'],
  ]) {
    if (!metadata[metaPath]) continue;
    for (const layer of Object.keys(json(metaPath)?.layers ?? {})) {
      if (!/^[A-Za-z0-9_-]+$/.test(layer)) {
        throw new Error(`${metaPath}.layers.${layer}: invalid layer name`);
      }
      wanted.add(`${prefix}${layer}.png`);
    }
  }

  if (metadata['built/overlays/overlays.json']) {
    const overlays = json('built/overlays/overlays.json')?.overlays;
    for (const item of Array.isArray(overlays) ? overlays : []) {
      if (typeof item?.file !== 'string' || !/^[A-Za-z0-9_-]+\.png$/.test(item.file)) {
        throw new Error('built/overlays/overlays.json: invalid overlay file name');
      }
      wanted.add(`built/overlays/${item.file}`);
    }
  }

  const files = await read(wanted);
  let override: Partial<AvatarManifest> | undefined = manifest ? undefined : { name };
  if (!includeSource && manifest?.source) override = { ...manifest, source: undefined };
  return packAvatar(files, { manifest: override });
}
