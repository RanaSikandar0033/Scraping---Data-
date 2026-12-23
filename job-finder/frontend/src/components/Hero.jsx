export default function Hero({ total, today, companies, status }) {
  return (
    <section className="hero">
      <div className="hero-in">
        <h1>Remote roles for senior engineers, <em>United States only.</em></h1>
        <p className="sub">
          Senior, staff, principal and lead positions in MERN, Node, .NET and Python. Postings that ask for a
          security clearance are left out.
        </p>
        <p className="big" aria-hidden="true">{total}</p>
      </div>
      <dl className="metrics">
        <div><dt>Open roles</dt><dd>{total}</dd></div>
        <div><dt>Posted in the last 24 hours</dt><dd>{today}</dd></div>
        <div><dt>Companies hiring</dt><dd>{companies}</dd></div>
        <div><dt>Status</dt><dd className="text">{status}</dd></div>
      </dl>
    </section>
  );
}
