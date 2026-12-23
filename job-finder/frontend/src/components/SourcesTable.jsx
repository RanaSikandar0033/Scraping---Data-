export default function SourcesTable({ sources, refreshMinutes }) {
  const time = at => (at ? new Date(at).toLocaleTimeString() : '');
  return (
    <details>
      <summary>Sources</summary>
      <table>
        <thead>
          <tr><th>Source</th><th>Every</th><th>Last check</th><th>Status</th><th>Fetched</th><th>Matched</th><th>Note</th></tr>
        </thead>
        <tbody>
          {Object.entries(sources).map(([name, s]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{refreshMinutes[name] || 60} min</td>
              <td>{time(s.at)}</td>
              <td>{s.state}</td>
              <td>{s.fetched ?? ''}</td>
              <td>{s.matched ?? ''}</td>
              <td>{s.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
