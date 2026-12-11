'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, monthStart } from '../../lib/supabase';

export default function Dashboard() {
  const [session, setSession] = useState(null);
  const [allowed, setAllowed] = useState(null);
  const [month, setMonth] = useState(monthStart().slice(0, 7));
  const [people, setPeople] = useState([]);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (!data.session) return setAllowed(false);
      const { data: p } = await supabase.from('profiles').select('role').eq('id', data.session.user.id).single();
      setAllowed(p?.role === 'manager');
    });
  }, []);

  useEffect(() => {
    if (!allowed) return;
    setSummary('');
    (async () => {
      const { data: ps } = await supabase.from('profiles').select('id, full_name, email').order('full_name');
      const { data: cs } = await supabase.from('checkins').select('*').eq('month', month + '-01');
      setPeople(ps || []); setRows(cs || []);
    })();
  }, [allowed, month]);

  async function summarize() {
    setBusy(true); setErr('');
    const r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ mode: 'team', month: month + '-01' }),
    });
    const j = await r.json();
    if (r.ok) setSummary(j.summary); else setErr(j.error);
    setBusy(false);
  }

  if (allowed === null) return <main />;
  if (!allowed) return <main><h1>Team view</h1><p>This page is for managers. <Link href="/">Back to your check-in</Link></p></main>;

  const byUser = Object.fromEntries(rows.map((r) => [r.user_id, r]));
  const missing = people.filter((p) => !byUser[p.id]);
  const avg = rows.length ? (rows.reduce((s, r) => s + r.rating, 0) / rows.length).toFixed(1) : '–';

  return (
    <main>
      <div className="top">
        <div><h1>Team check-ins</h1>
          <span className="muted">{rows.length} of {people.length} submitted · average rating {avg}</span></div>
        <Link className="btn ghost" href="/">My check-in</Link>
      </div>

      <label htmlFor="m">Month</label>
      <input id="m" type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ maxWidth: 200 }} />

      <div className="panel">
        <button onClick={summarize} disabled={busy || !rows.length}>{busy ? 'Reading check-ins…' : 'Summarize the team’s month'}</button>
        {err && <p className="err">{err}</p>}
        {summary && <div className="ai">{summary}</div>}
      </div>

      <h2>Submitted</h2>
      <table>
        <thead><tr><th>Name</th><th>Rating</th><th>Highlights</th></tr></thead>
        <tbody>
          {people.filter((p) => byUser[p.id]).map((p) => {
            const c = byUser[p.id];
            return (
              <tr key={p.id}>
                <td>{p.full_name}</td><td>{c.rating}/5</td>
                <td><details><summary>{c.accomplishments.slice(0, 70)}{c.accomplishments.length > 70 ? '…' : ''}</summary>
                  <p><strong>Blockers:</strong> {c.challenges || '–'}</p>
                  <p><strong>Next:</strong> {c.next_goals || '–'}</p>
                  {c.ai_summary && <div className="ai">{c.ai_summary}</div>}</details></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {missing.length > 0 && (<><h2>Still to submit</h2><p>{missing.map((p) => p.full_name).join(', ')}</p></>)}
    </main>
  );
}
