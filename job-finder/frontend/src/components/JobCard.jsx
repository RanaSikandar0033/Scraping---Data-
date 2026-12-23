import { ago, hours, match } from '../jobs.js';

export default function JobCard({ job, sub, more, open, onToggleCompany, onState }) {
  const today = new Date().toISOString().slice(0, 10);
  const isNew = job.firstSeen.slice(0, 10) === today && hours(job) <= 48;

  return (
    <article className={'job' + (job.applied ? ' applied' : '') + (sub ? ' sub' : '')}>
      <div className="logo" aria-hidden="true">{job.company.trim()[0].toUpperCase()}</div>
      <div>
        <div className="when">
          <span className="company">{job.company}</span>
          <span>{ago(job)}</span>
          {isNew && <span className="new">NEW</span>}
          <span>via {job.source}</span>
        </div>
        <a className="title" href={job.url} target="_blank" rel="noopener noreferrer">{job.title}</a>
        <div className="facts">
          <span>{job.location}</span>
          <span>{job.level}</span>
          {job.role && job.role !== 'Software' && <span>{job.role}</span>}
          {job.years > 0 && <span>{job.years}+ years</span>}
          {job.salary && <span>{job.salary}</span>}
        </div>
        <div>{job.stack.map(s => <span className="tag" key={s}>{s}</span>)}</div>
        {more > 0 && (
          <button type="button" className="more" aria-expanded={open} onClick={onToggleCompany}>
            {open ? 'Hide' : '+' + more} more role{more > 1 ? 's' : ''} at {job.company}
          </button>
        )}
      </div>
      <div className="right">
        <div className="fit">Match <b>{match(job)}%</b></div>
        <a href={job.url} target="_blank" rel="noopener noreferrer">Open posting</a>
        <div className="row2">
          <button type="button" className={job.saved ? 'on' : ''} aria-pressed={job.saved} onClick={() => onState(job, { saved: !job.saved })}>
            {job.saved ? 'Saved' : 'Save'}
          </button>
          <button type="button" className={job.applied ? 'on' : ''} aria-pressed={job.applied} onClick={() => onState(job, { applied: !job.applied })}>
            {job.applied ? 'Applied' : 'Applied?'}
          </button>
        </div>
      </div>
    </article>
  );
}
