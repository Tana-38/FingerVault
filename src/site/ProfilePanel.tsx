// CV, certificates, background checks, and leave and pay for one person.
// Used on the Demo page (People tab) and the People dashboard.
import { PAID_ALLOWANCE, checkSummary, leaveResult, rupees, type Check, type Profile } from '../data/profiles'
import CvViewer from './CvViewer'
import './profile.css'

const tone = (c: Check) => (c === 'Verified' ? 'ok' : c === 'Pending' ? 'wait' : 'bad')

function Badge({ check }: { check: Check }) {
  return <span className={`pf-badge ${tone(check)}`}>{check}</span>
}

function FileLink({ name, url }: { name?: string; url?: string }) {
  if (!name) return null
  return url
    ? <a className="pf-file" href={url} download={name} onClick={(e) => e.stopPropagation()}>{name}</a>
    : <span className="pf-file plain">{name}</span>
}

/** The leave a person has taken this year, and whether their pay is cut. */
export function LeavePay({ profile, showPay = true }: { profile: Profile; showPay?: boolean }) {
  const { leave, salary } = profile
  const r = leaveResult(leave, salary)
  const used = Math.min(100, (r.approved / PAID_ALLOWANCE) * 100)
  return (
    <section className="pf-block">
      <h4>Leave and pay <small>this year so far</small></h4>
      <div className="pf-meter" role="img" aria-label={`${r.approved} of ${PAID_ALLOWANCE} paid days used`}>
        <span className={r.unpaidDays ? 'over' : ''} style={{ width: `${used}%` }} />
      </div>
      <p className="pf-meter-text"><b>{r.approved}</b> of {PAID_ALLOWANCE} paid days used · {r.left} left</p>
      <ul className="pf-grid">
        <li><small>Casual</small><b>{leave.casual}</b></li>
        <li><small>Sick</small><b>{leave.sick}</b></li>
        <li><small>Earned</small><b>{leave.earned}</b></li>
        <li><small>Off, not approved</small><b>{leave.unapproved}</b></li>
        <li><small>Unpaid days</small><b>{r.unpaidDays}</b></li>
        {showPay && <li><small>Monthly salary</small><b>{salary ? rupees(salary) : '–'}</b></li>}
      </ul>
      {showPay ? (
        <>
          <p className={r.deduct ? 'pf-verdict cut' : 'pf-verdict'}>
            <b>{r.deduct ? 'Deduct salary: Yes' : 'Deduct salary: No'}</b> {r.verdict}
          </p>
          <p className="pf-rule">Rule: {PAID_ALLOWANCE} paid days a year. Days past that, and days off nobody approved, are unpaid at salary ÷ 26 a day.</p>
        </>
      ) : <p className="pf-rule">Pay and deductions are only shown to HR and to the employee.</p>}
    </section>
  )
}

export function CvAndCerts({ profile, name }: { profile: Profile; name?: string }) {
  const { cv, certificates } = profile
  const sum = checkSummary({ cv, certificates }) // jobs and certificates together
  const certSum = checkSummary({ cv: { ...cv, jobs: [] }, certificates })
  const jobSum = checkSummary({ cv, certificates: [] })
  return (
    <>
      <section className="pf-block">
        <h4>CV <small>{cv.years} {cv.years === 1 ? 'year' : 'years'} of experience · joined {profile.joined}</small></h4>
        {sum.total > 0 && <p className="pf-line muted">Past jobs: {jobSum.text}. Overall: {sum.text}.</p>}
        <p className="pf-line"><b>{cv.headline}</b></p>
        {cv.education && <p className="pf-line muted">{cv.education}</p>}
        {cv.skills.length > 0 && <p className="pf-tags">{cv.skills.map((s) => <span key={s}>{s}</span>)}</p>}
        {cv.jobs.length > 0 && (
          <ul className="pf-list">
            {cv.jobs.map((j, i) => (
              <li key={i}>
                <span><b>{j.role}</b> at {j.employer} {j.from > 0 && <small>{j.from}–{j.to}</small>}</span>
                <Badge check={j.check} />
              </li>
            ))}
          </ul>
        )}
        <FileLink name={cv.file} url={cv.fileUrl} />
        {name && <CvViewer profile={profile} name={name} />}
      </section>
      <section className="pf-block">
        <h4>Certificates <small>{certSum.text}</small></h4>
        {certificates.length === 0 ? <p className="pf-line muted">None added.</p> : (
          <ul className="pf-list">
            {certificates.map((c, i) => (
              <li key={i}>
                <span><b>{c.title}</b> <small>{[c.issuer, c.year || ''].filter(Boolean).join(', ')}</small> <FileLink name={c.file} url={c.fileUrl} /></span>
                <Badge check={c.check} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export default function ProfilePanel({ profile, name, showPay = true }: { profile: Profile; name?: string; showPay?: boolean }) {
  return (
    <div className="pf" onClick={(e) => e.stopPropagation()}>
      <CvAndCerts profile={profile} name={name} />
      <LeavePay profile={profile} showPay={showPay} />
    </div>
  )
}
