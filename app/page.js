'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, monthStart } from '../lib/supabase';

const empty = { accomplishments: '', challenges: '', next_goals: '', rating: 3 };

export default function Home() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const month = monthStart();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function load(uid) {
    const { data: p } = await supabase.from('profiles').select('*').eq('id', uid).single();
    setProfile(p);
    const { data: h } = await supabase.from('checkins').select('*').eq('user_id', uid).order('month', { ascending: false });
    setHistory(h || []);
    const cur = (h || []).find((c) => c.month === month);
    if (cur) setForm({ accomplishments: cur.accomplishments, challenges: cur.challenges || '', next_goals: cur.next_goals || '', rating: cur.rating });
  }
  useEffect(() => { if (session) load(session.user.id); }, [session]);

  async function signIn(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    if (error) setMsg(error.message); else setSent(true);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg('');
    const { data, error } = await supabase.from('checkins')
      .upsert({ ...form, user_id: session.user.id, month }, { onConflict: 'user_id,month' })
      .select().single();
    if (error) { setMsg(error.message); setBusy(false); return; }
    const r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ mode: 'checkin', checkinId: data.id }),
    });
    const j = await r.json();
    if (!r.ok) setMsg(`Saved, but the AI summary failed: ${j.error}`);
    await load(session.user.id);
    setBusy(false);
  }

  if (!ready) return <main />;

  if (!session) return (
    <main>
      <h1>Monthly check-in</h1>
      <p className="muted">Sign in with your work email. We’ll send you a link.</p>
      {sent ? <div className="panel">Check your inbox for the sign-in link.</div> : (
        <form className="panel" onSubmit={signIn}>
          <label htmlFor="email">Work email</label>
          <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <p><button>Email me a link</button></p>
          {msg && <p className="err">{msg}</p>}
        </form>
      )}
    </main>
  );

  const label = new Date(month + 'T00:00').toLocaleString('en', { month: 'long', year: 'numeric' });
  const current = history.find((c) => c.month === month);

  return (
    <main>
      <div className="top">
        <div>
          <h1>{label} check-in</h1>
          <span className="muted">{profile?.full_name} · {profile?.email}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {profile?.role === 'manager' && <Link className="btn ghost" href="/dashboard">Team view</Link>}
          <button className="ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>

      <form className="panel" onSubmit={submit}>
        <label htmlFor="a">What did you get done this month?</label>
        <textarea id="a" required value={form.accomplishments} onChange={(e) => setForm({ ...form, accomplishments: e.target.value })} />
        <label htmlFor="c">What got in your way?</label>
        <textarea id="c" value={form.challenges} onChange={(e) => setForm({ ...form, challenges: e.target.value })} />
        <label htmlFor="n">What will you focus on next month?</label>
        <textarea id="n" value={form.next_goals} onChange={(e) => setForm({ ...form, next_goals: e.target.value })} />
        <label>How would you rate your month?</label>
        <div className="scale" role="radiogroup" aria-label="Rating from 1 to 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={form.rating === n}
              className={form.rating === n ? 'on' : ''} onClick={() => setForm({ ...form, rating: n })}>{n}</button>
          ))}
        </div>
        <p><button disabled={busy}>{busy ? 'Saving…' : current ? 'Update check-in' : 'Submit check-in'}</button></p>
        {msg && <p className="err">{msg}</p>}
        {current?.ai_summary && <div className="ai"><strong>Coach’s notes</strong><br />{current.ai_summary}</div>}
      </form>

      {history.filter((c) => c.month !== month).length > 0 && <h2>Earlier months</h2>}
      {history.filter((c) => c.month !== month).map((c) => (
        <details className="panel" key={c.id}>
          <summary>{new Date(c.month + 'T00:00').toLocaleString('en', { month: 'long', year: 'numeric' })} · rated {c.rating}/5</summary>
          <p>{c.accomplishments}</p>
          {c.ai_summary && <div className="ai">{c.ai_summary}</div>}
        </details>
      ))}
    </main>
  );
}
