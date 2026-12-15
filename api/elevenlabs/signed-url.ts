function parseAgentIds(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {};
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
    /* fallback to plain agent id */
  }
  return { en: raw.trim() };
}

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: 'ELEVENLABS_API_KEY is not configured in Vercel Environment Variables.' },
      { status: 500 },
    );
  }

  let body: { agentId?: string; language?: string } = {};
  try {
    body = (await request.json()) as { agentId?: string; language?: string };
  } catch {
    body = {};
  }

  const language = (body.language || 'en').trim().toLowerCase();
  const agents = parseAgentIds(process.env.DEMO_AGENT_IDS);
  const agentId = body.agentId?.trim() || agents[language] || agents.en || '';
  if (!agentId) {
    return Response.json(
      { error: `No ElevenLabs agent configured for language "${language}".` },
      { status: 400 },
    );
  }

  const signedRes = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
    { headers: { 'xi-api-key': apiKey } },
  );
  if (!signedRes.ok) {
    const errText = await signedRes.text();
    return Response.json(
      { error: `ElevenLabs signed-url failed (${signedRes.status}): ${errText}` },
      { status: signedRes.status },
    );
  }

  const data = (await signedRes.json()) as { signed_url?: string };
  if (!data.signed_url) {
    return Response.json({ error: 'Missing signed_url in ElevenLabs response.' }, { status: 502 });
  }

  return Response.json({ signedUrl: data.signed_url, language });
}
