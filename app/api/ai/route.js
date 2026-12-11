import { createClient } from '@supabase/supabase-js';

async function ask(system, user) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY .env.local mein missing hai');
  }

  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: system }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: user }],
        },
      ],
      generationConfig: {
        maxOutputTokens: 700,
      },
    }),
  });

  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || 'AI request failed');
  return (d.candidates?.[0]?.content?.parts || [])
    .map((b) => b.text || '')
    .join('\n')
    .trim();
}

export async function POST(req) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 });

  try {
    const { mode, checkinId, month } = await req.json();

    if (mode === 'checkin') {
      const { data: c } = await sb.from('checkins').select('*').eq('id', checkinId).single();
      if (!c) return Response.json({ error: 'Check-in not found' }, { status: 404 });
      const text = await ask(
        'You are a supportive performance coach. Reply in under 120 words: 1) a one-sentence recap, 2) one thing done well, 3) one concrete suggestion for next month. Plain text, no headings.',
        `Accomplishments: ${c.accomplishments}\nChallenges: ${c.challenges || 'none'}\nNext goals: ${c.next_goals || 'none'}\nSelf-rating: ${c.rating}/5`
      );
      await sb.from('checkins').update({ ai_summary: text }).eq('id', checkinId);
      return Response.json({ summary: text });
    }

    if (mode === 'team') {
      const { data: me } = await sb.from('profiles').select('role').eq('id', user.id).single();
      if (me?.role !== 'manager') return Response.json({ error: 'Managers only' }, { status: 403 });
      const { data: rows } = await sb
        .from('checkins').select('*, profiles(full_name)').eq('month', month);
      if (!rows?.length) return Response.json({ summary: 'No check-ins submitted for this month yet.' });
      const body = rows.map((r) =>
        `${r.profiles?.full_name} (rating ${r.rating}/5)\n Done: ${r.accomplishments}\n Blockers: ${r.challenges || '-'}\n Next: ${r.next_goals || '-'}`
      ).join('\n\n');
      const text = await ask(
        'You help a manager read monthly check-ins. Write: Themes (2-4 bullets), Wins worth recognising (names), Blockers needing action (names), and people who may need a 1:1 and why. Be specific and brief, under 250 words.',
        body
      );
      return Response.json({ summary: text });
    }
    return Response.json({ error: 'Unknown mode' }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}