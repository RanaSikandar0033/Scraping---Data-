import { useState } from 'react';
import { saveKey } from '../api.js';

// Shown until an Apify token is saved. The token goes to the backend and is stored in the database file.
export default function KeyBox({ onSaved }) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!value.trim()) return;
    try {
      await saveKey('apifyToken', value.trim());
      setValue('');
      setNote('Token saved. LinkedIn jobs arrive in a few minutes.');
      setTimeout(onSaved, 3000);
    } catch {
      setNote('Could not save the key.');
    }
  }

  return (
    <form className="keybox" onSubmit={submit}>
      <b>Add LinkedIn jobs (Apify)</b>
      <div className="muted">Paste your Apify API token here (apify.com, Settings, API &amp; Integrations). Not in the search box below.</div>
      <div className="bar" style={{ margin: '10px 0 0' }}>
        <input type="password" value={value} onChange={e => setValue(e.target.value)} placeholder="Paste Apify API token here" autoComplete="off" />
        <button type="submit" className="primary">Save key</button>
      </div>
      <div className="muted">{note}</div>
    </form>
  );
}
