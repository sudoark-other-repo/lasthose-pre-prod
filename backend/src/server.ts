import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { URL } from 'node:url';
import WebSocket, { WebSocketServer } from 'ws';
import { packProjectAvatar } from './archive.ts';
import { BUNDLE_ROOT, getDefaultAgentIds, getEnv, getLandingAvatars, listAvatars, REPO_ROOT, safeAvatarDir, saveLandingAvatars, type LandingAvatarSpec } from './config.ts';

const execFileAsync = promisify(execFile);
const sdkCache = new Map<string, { mtimeMs: number; bytes: Buffer }>();

const PORT = Number(getEnv('PORT') || getEnv('STREAM_SERVER_PORT') || 3001);
const CORS_ORIGIN = getEnv('CORS_ORIGIN') || '*';

const mavatarCache = new Map<string, { mtimeMs: number; bytes: Uint8Array }>();

async function readAvatarFolder(dir: string, paths: Set<string>): Promise<Record<string, Uint8Array>> {
  const out: Record<string, Uint8Array> = {};
  for (const rel of paths) {
    const abs = path.resolve(dir, rel);
    if (!abs.startsWith(dir + path.sep)) continue;
    try {
      out[rel] = new Uint8Array(await fs.readFile(abs));
    } catch {
      /* omit optional missing assets */
    }
  }
  return out;
}

async function getPackedMavatar(avatarId: string): Promise<Uint8Array | null> {
  const dir = safeAvatarDir(avatarId);
  if (!dir) return null;
  const rigPath = path.join(dir, 'rig.json');
  if (!existsSync(rigPath)) return null;

  const mtimeMs = statSync(rigPath).mtimeMs;
  const cached = mavatarCache.get(avatarId);
  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.bytes;
  }

  const bytes = await packProjectAvatar((paths) => readAvatarFolder(dir, paths), {
    name: avatarId,
    includeSource: false,
  });
  mavatarCache.set(avatarId, { mtimeMs, bytes });
  return bytes;
}

async function getSdkTarball(pkgDirName: 'runtime' | 'stream-engine'): Promise<Buffer> {
  const vendorName = pkgDirName === 'runtime' ? 'mesh-avatar.tgz' : 'mesh-avatar-stream-engine.tgz';
  const vendorPath = path.join(BUNDLE_ROOT, 'vendor', vendorName);
  if (existsSync(vendorPath)) {
    const mtimeMs = statSync(vendorPath).mtimeMs;
    const cached = sdkCache.get(pkgDirName);
    if (cached && cached.mtimeMs === mtimeMs) return cached.bytes;
    const bytes = await fs.readFile(vendorPath);
    sdkCache.set(pkgDirName, { mtimeMs, bytes });
    return bytes;
  }

  const pkgDir = path.join(REPO_ROOT, 'packages', pkgDirName);
  const distEntry = path.join(pkgDir, 'dist', 'index.js');
  const mtimeMs = existsSync(distEntry) ? statSync(distEntry).mtimeMs : 0;
  const cached = sdkCache.get(pkgDirName);
  if (cached && cached.mtimeMs === mtimeMs) return cached.bytes;

  const tmpTgz = path.join(os.tmpdir(), `mesh-${pkgDirName}-${Date.now()}.tgz`);
  try {
    await execFileAsync('yarn', ['--cwd', pkgDir, 'pack', '--filename', tmpTgz], { cwd: REPO_ROOT });
    const bytes = await fs.readFile(tmpTgz);
    sdkCache.set(pkgDirName, { mtimeMs, bytes });
    return bytes;
  } finally {
    await fs.unlink(tmpTgz).catch(() => { /* ignore */ });
  }
}

const FRONTEND_DIST = path.join(BUNDLE_ROOT, 'frontend', 'dist');
const STATIC_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function tryServeFrontend(pathname: string, res: http.ServerResponse): Promise<boolean> {
  const indexHtml = path.join(FRONTEND_DIST, 'index.html');
  if (!existsSync(indexHtml)) return false;

  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(FRONTEND_DIST, rel);
  const safeCandidate = candidate.startsWith(FRONTEND_DIST + path.sep) && existsSync(candidate) && statSync(candidate).isFile()
    ? candidate
    : (!pathname.startsWith('/api/') && !pathname.startsWith('/ws/') && !pathname.startsWith('/sdk/') ? indexHtml : null);
  if (!safeCandidate) return false;

  const ext = path.extname(safeCandidate).toLowerCase();
  const bytes = await fs.readFile(safeCandidate);
  res.writeHead(200, {
    'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
    'Content-Length': bytes.byteLength,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  res.end(bytes);
  return true;
}

function setCorsHeaders(res: http.ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  setCorsHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'GET' && pathname === '/sdk/mesh-avatar.tgz') {
    try {
      const bytes = await getSdkTarball('runtime');
      res.writeHead(200, {
        'Content-Type': 'application/gzip',
        'Content-Disposition': 'attachment; filename="mesh-avatar.tgz"',
        'Content-Length': bytes.byteLength,
        'Cache-Control': 'no-cache',
      });
      res.end(bytes);
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to pack mesh-avatar.tgz' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/sdk/stream-engine.tgz') {
    try {
      const bytes = await getSdkTarball('stream-engine');
      res.writeHead(200, {
        'Content-Type': 'application/gzip',
        'Content-Disposition': 'attachment; filename="mesh-avatar-stream-engine.tgz"',
        'Content-Length': bytes.byteLength,
        'Cache-Control': 'no-cache',
      });
      res.end(bytes);
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to pack stream-engine.tgz' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { ok: true, avatarsCount: listAvatars().length });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/avatars') {
    sendJson(res, 200, { avatars: listAvatars() });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/elevenlabs/signed-url') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const apiKey = getEnv('ELEVENLABS_API_KEY');
    if (!apiKey) {
      sendJson(res, 500, { error: 'ELEVENLABS_API_KEY is not configured.' });
      return;
    }
    let body: { agentId?: string; language?: string } = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as { agentId?: string; language?: string };
    } catch {
      body = {};
    }
    const language = (body.language || 'en').trim().toLowerCase();
    const agents = getDefaultAgentIds();
    const agentId = body.agentId?.trim() || agents[language] || agents.en || '';
    if (!agentId) {
      sendJson(res, 400, { error: `No ElevenLabs agent configured for language "${language}".` });
      return;
    }
    try {
      const signedRes = await fetch(
        `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
        { headers: { 'xi-api-key': apiKey } },
      );
      if (!signedRes.ok) {
        const errText = await signedRes.text();
        sendJson(res, signedRes.status, { error: `ElevenLabs signed-url failed (${signedRes.status}): ${errText}` });
        return;
      }
      const data = (await signedRes.json()) as { signed_url?: string };
      if (!data.signed_url) {
        sendJson(res, 502, { error: 'Missing signed_url in ElevenLabs response.' });
        return;
      }
      sendJson(res, 200, { signedUrl: data.signed_url, language });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to fetch signed URL' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/landing-avatars') {
    const variant = reqUrl.searchParams.get('variant');
    sendJson(res, 200, getLandingAvatars(variant));
    return;
  }

  if (req.method === 'PUT' && pathname === '/api/landing-avatars') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
        variant?: string;
        avatars?: LandingAvatarSpec[];
      };
      if (!Array.isArray(body.avatars)) {
        sendJson(res, 400, { error: 'Expected { avatars: [...] } array.' });
        return;
      }
      const variant = body.variant ?? reqUrl.searchParams.get('variant');
      const avatars = saveLandingAvatars(body.avatars, variant);
      sendJson(res, 200, { variant: variant || 'loved', avatars, source: 'file' });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid landing avatars payload.' });
    }
    return;
  }

  const avatarMatch = pathname.match(/^\/api\/avatars\/([A-Za-z0-9][A-Za-z0-9_-]*)$/);
  if (req.method === 'GET' && avatarMatch) {
    const id = avatarMatch[1];
    const avatar = listAvatars().find((a) => a.id === id);
    if (!avatar) {
      sendJson(res, 404, { error: `Avatar "${id}" not found or not ready.` });
      return;
    }
    sendJson(res, 200, { avatar });
    return;
  }

  const mavatarMatch = pathname.match(/^\/api\/avatars\/([A-Za-z0-9][A-Za-z0-9_-]*)\/(?:avatar\.mavatar|mavatar)$/);
  if (req.method === 'GET' && mavatarMatch) {
    const id = mavatarMatch[1];
    try {
      const bytes = await getPackedMavatar(id);
      if (!bytes) {
        sendJson(res, 404, { error: `Avatar "${id}" not found or not built yet.` });
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `inline; filename="${id}.mavatar"`,
        'Content-Length': bytes.byteLength,
        'Cache-Control': 'no-cache',
      });
      res.end(Buffer.from(bytes));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to pack .mavatar';
      sendJson(res, 500, { error: message });
    }
    return;
  }

  const sourceMatch = pathname.match(/^\/api\/avatars\/([A-Za-z0-9][A-Za-z0-9_-]*)\/source\.png$/);
  if (req.method === 'GET' && sourceMatch) {
    const id = sourceMatch[1];
    const dir = safeAvatarDir(id);
    const srcPath = dir ? path.join(dir, 'source.png') : '';
    if (!dir || !existsSync(srcPath)) {
      sendJson(res, 404, { error: `Source image for "${id}" not found.` });
      return;
    }
    try {
      const imgBytes = await fs.readFile(srcPath);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': imgBytes.byteLength,
        'Cache-Control': 'public, max-age=60',
      });
      res.end(imgBytes);
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to read source.png' });
    }
    return;
  }

  if (req.method === 'GET' && await tryServeFrontend(pathname, res)) {
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const reqUrl = new URL(request.url || '/', `http://localhost:${PORT}`);
  if (reqUrl.pathname !== '/ws/stream') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (clientWs) => {
    void handleStreamConnection(clientWs, reqUrl);
  });
});

async function handleStreamConnection(clientWs: WebSocket, reqUrl: URL) {
  const avatarId = reqUrl.searchParams.get('avatarId')?.trim() || '';
  const language = (reqUrl.searchParams.get('language') || 'en').trim().toLowerCase();
  const explicitAgentId = reqUrl.searchParams.get('agentId')?.trim() || '';

  if (!avatarId || !safeAvatarDir(avatarId)) {
    clientWs.send(JSON.stringify({ type: 'error', error: `Avatar "${avatarId}" not found.` }));
    clientWs.close(1008, `Avatar "${avatarId}" not found.`);
    return;
  }

  const apiKey = getEnv('ELEVENLABS_API_KEY');
  if (!apiKey) {
    clientWs.send(JSON.stringify({ type: 'error', error: 'ELEVENLABS_API_KEY is not configured on stream server.' }));
    clientWs.close(1011, 'Missing ELEVENLABS_API_KEY');
    return;
  }

  const defaultAgents = getDefaultAgentIds();
  const agentId = explicitAgentId || defaultAgents[language] || '';
  if (!agentId) {
    const msg = `No ElevenLabs agent configured for language "${language}".`;
    clientWs.send(JSON.stringify({ type: 'error', error: msg }));
    clientWs.close(1008, msg);
    return;
  }

  // Same gate as avatar-demo: only force the requested language via
  // conversation_config_override when the agent allows the language override.
  let languageOverrideAllowed = false;
  try {
    const agentRes = await fetch(
      `https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(agentId)}`,
      { headers: { 'xi-api-key': apiKey } },
    );
    if (agentRes.ok) {
      const agent = (await agentRes.json()) as {
        platform_settings?: {
          overrides?: {
            conversation_config_override?: { agent?: { language?: boolean } };
          };
        };
      };
      languageOverrideAllowed =
        agent?.platform_settings?.overrides?.conversation_config_override?.agent?.language === true;
    }
  } catch {
    languageOverrideAllowed = false;
  }

  let signedUrl: string;
  try {
    const signedRes = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
      { headers: { 'xi-api-key': apiKey } }
    );
    if (!signedRes.ok) {
      const errText = await signedRes.text();
      throw new Error(`ElevenLabs signed-url failed (${signedRes.status}): ${errText}`);
    }
    const data = (await signedRes.json()) as { signed_url?: string };
    if (!data.signed_url) throw new Error('Missing signed_url in ElevenLabs response');
    signedUrl = data.signed_url;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to initialize ElevenLabs session';
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ type: 'error', error: msg }));
      clientWs.close(1011, msg.slice(0, 120));
    }
    return;
  }

  const upstreamWs = new WebSocket(signedUrl);
  const pendingToUpstream: string[] = [];

  clientWs.on('message', (raw) => {
    const text = raw.toString();
    if (upstreamWs.readyState === WebSocket.OPEN) {
      upstreamWs.send(text);
    } else if (upstreamWs.readyState === WebSocket.CONNECTING) {
      pendingToUpstream.push(text);
    }
  });

  upstreamWs.on('open', () => {
    if (languageOverrideAllowed) {
      upstreamWs.send(
        JSON.stringify({
          type: 'conversation_initiation_client_data',
          conversation_config_override: { agent: { language } },
        }),
      );
    }
    for (const queued of pendingToUpstream) {
      upstreamWs.send(queued);
    }
    pendingToUpstream.length = 0;

    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({
        type: 'session_ready',
        avatarId,
        language,
        agentId,
        mavatarPath: `/api/avatars/${avatarId}/mavatar`,
      }));
    }
  });

  upstreamWs.on('message', (raw) => {
    const text = raw.toString();
    try {
      const parsed = JSON.parse(text) as { type?: string; ping_event?: { event_id?: number } };
      if (parsed.type === 'ping' && parsed.ping_event?.event_id !== undefined) {
        upstreamWs.send(JSON.stringify({ type: 'pong', event_id: parsed.ping_event.event_id }));
      }
    } catch {
      /* relay raw message regardless */
    }
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(text);
    }
  });

  upstreamWs.on('error', (err) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ type: 'error', error: err.message }));
    }
  });

  upstreamWs.on('close', (code, reasonBuf) => {
    const reason = reasonBuf.toString();
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(code === 1005 ? 1000 : code, reason);
    }
  });

  clientWs.on('close', () => {
    if (upstreamWs.readyState === WebSocket.OPEN || upstreamWs.readyState === WebSocket.CONNECTING) {
      upstreamWs.close(1000, 'Client disconnected');
    }
  });
}

if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`Avatar Stream Server listening on http://localhost:${PORT} (WS: ws://localhost:${PORT}/ws/stream)`);
  });
}

export default server;
