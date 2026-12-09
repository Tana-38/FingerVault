// Edit one person's record on the site: details, CV, certificates, and (for HR) leave, pay
// and background-check status. `scope` decides what can be changed:
//   hr    everything
//   self  an employee fixing their own contact and medical details, CV basics, and adding certificates
// This is a demo view switch, not a login: nothing here stops someone picking the HR view.
import { useState, type FormEvent } from 'react'
import type { NewPerson, Person } from '../data/vault'
import CvUpload from './CvUpload'
import type { ParsedCv } from '../data/cvParse'
import type { Certificate, Check, Job, LeaveTaken, Profile } from '../data/profiles'
import './edit.css'

export type EditScope = 'hr' | 'self'
const CHECKS: Check[] = ['Verified', 'Pending', 'Could not verify']
const SELF_FIELDS = ['phone', 'blood_group', 'allergies', 'medical_conditions', 'emergency_contact_name', 'emergency_contact_phone'] as const
const HR_FIELDS = ['full_name', 'emp_code', 'department', 'designation'] as const
type Field = typeof SELF_FIELDS[number] | typeof HR_FIELDS[number]
const LABEL: Record<Field, string> = {
  full_name: 'Full name', emp_code: 'Employee code', department: 'Department', designation: 'Designation', phone: 'Phone',
  blood_group: 'Blood group', allergies: 'Allergies', medical_conditions: 'Medical conditions',
  emergency_contact_name: 'Emergency contact', emergency_contact_phone: 'Their phone',
}
const EMPTY_PROFILE: Profile = {
  cv: { headline: '', education: '', years: 0, skills: [], jobs: [] }, certificates: [],
  leave: { casual: 0, sick: 0, earned: 0, unapproved: 0 }, salary: 0, joined: new Date().getFullYear(),
}
const num = (v: string) => Math.max(0, parseInt(v, 10) || 0)

export default function EditPerson({ person, scope, onSave, onCancel }: {
  person: Person
  scope: EditScope
  onSave: (patch: Partial<NewPerson>) => void | Promise<void>
  onCancel: () => void
}) {
  const hr = scope === 'hr'
  const base = person.profile ?? EMPTY_PROFILE
  const [f, setF] = useState<Record<Field, string>>(() => Object.fromEntries([...HR_FIELDS, ...SELF_FIELDS].map((k) => [k, person[k] ?? ''])) as Record<Field, string>)
  const [education, setEducation] = useState(base.cv.education)
  const [years, setYears] = useState(String(base.cv.years))
  const [skills, setSkills] = useState(base.cv.skills.join(', '))
  const [salary, setSalary] = useState(String(base.salary))
  const [leave, setLeave] = useState<Record<keyof LeaveTaken, string>>({
    casual: String(base.leave.casual), sick: String(base.leave.sick), earned: String(base.leave.earned), unapproved: String(base.leave.unapproved),
  })
  const [jobs, setJobs] = useState<Job[]>(base.cv.jobs)
  const [certs, setCerts] = useState<Certificate[]>(base.certificates)
  const [draft, setDraft] = useState({ title: '', issuer: '' }) // a certificate being typed
  const [cvFile, setCvFile] = useState<{ name: string; url?: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const text = (k: Field) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const fields: readonly Field[] = hr ? [...HR_FIELDS, ...SELF_FIELDS] : SELF_FIELDS

  // Details read from an uploaded PDF fill the form. Jobs and certificates found are added as Pending, not replacing ones already checked.
  function fill(c: ParsedCv) {
    if (c.education) setEducation(c.education)
    if (c.years !== undefined) setYears(String(c.years))
    if (c.skills.length) setSkills(c.skills.join(', '))
    const have = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
    setJobs((js) => [...js, ...c.jobs.filter((j) => !js.some((x) => have(x.employer, j.employer) && x.from === j.from)).map((j) => ({ ...j, check: 'Pending' as Check }))])
    setCerts((cs) => [...cs, ...c.certificates.filter((x) => !cs.some((y) => have(y.title, x.title))).map((x) => ({ ...x, check: 'Pending' as Check }))])
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (hr && (!f.full_name.trim() || !f.emp_code.trim())) { setError('Name and employee code cannot be empty.'); return }
    const patch: Partial<NewPerson> = {}
    for (const k of fields) patch[k] = f[k].trim()
    const profile: Profile = {
      ...base,
      cv: { ...base.cv, ...(cvFile ? { file: cvFile.name, fileUrl: cvFile.url } : {}), education: education.trim(), years: num(years), skills: skills.split(',').map((x) => x.trim()).filter(Boolean), jobs, headline: base.cv.headline || [patch.designation ?? person.designation, patch.department ?? person.department].filter(Boolean).join(' · ') },
      certificates: certs.filter((c) => c.title.trim()),
      ...(hr ? { salary: num(salary), leave: { casual: num(leave.casual), sick: num(leave.sick), earned: num(leave.earned), unapproved: num(leave.unapproved) } } : {}),
    }
    patch.profile = profile
    setSaving(true)
    setError('')
    try { await onSave(patch) } catch (err) { setError(err instanceof Error ? err.message : String(err)); setSaving(false) }
  }

  return (
    <form className="ep" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
      <h4>Edit {person.full_name}</h4>
      {!hr && <p className="ep-note">You can update your own contact and medical details, CV and certificates. Name, pay, leave and checks are changed by HR.</p>}
      <div className="ep-grid">
        {fields.map((k) => (
          <label key={k}>{LABEL[k]}<input value={f[k]} onChange={text(k)} /></label>
        ))}
      </div>

      <h5>CV</h5>
      <div className="ep-grid">
        <CvUpload onFile={setCvFile} onParsed={fill} />
        <label>Education<input value={education} onChange={(e) => setEducation(e.target.value)} /></label>
        <label>Years of experience<input type="number" min={0} value={years} onChange={(e) => setYears(e.target.value)} /></label>
        <label className="wide">Skills (comma separated)<input value={skills} onChange={(e) => setSkills(e.target.value)} /></label>
      </div>
      {jobs.map((j, i) => (
        <div key={i} className="ep-item">
          <span><b>{j.role || 'Role'}</b> at {j.employer} {j.from > 0 && <small>{j.from}–{j.to}</small>}</span>
          {hr ? (
            <>
              <select aria-label={`Check for ${j.employer}`} value={j.check} onChange={(e) => setJobs(jobs.map((x, n) => (n === i ? { ...x, check: e.target.value as Check } : x)))}>
                {CHECKS.map((c) => <option key={c}>{c}</option>)}
              </select>
              <button type="button" className="secondary small" onClick={() => setJobs(jobs.filter((_, n) => n !== i))}>Remove</button>
            </>
          ) : <small>{j.check}</small>}
        </div>
      ))}

      <h5>Certificates</h5>
      {certs.map((c, i) => (
        <div key={i} className="ep-item">
          <span><b>{c.title}</b> <small>{[c.issuer, c.year || ''].filter(Boolean).join(', ')}</small></span>
          {hr ? (
            <select aria-label={`Check for ${c.title}`} value={c.check} onChange={(e) => setCerts(certs.map((x, n) => (n === i ? { ...x, check: e.target.value as Check } : x)))}>
              {CHECKS.map((k) => <option key={k}>{k}</option>)}
            </select>
          ) : <small>{c.check}</small>}
          {(hr || c.check === 'Pending') && <button type="button" className="secondary small" onClick={() => setCerts(certs.filter((_, n) => n !== i))}>Remove</button>}
        </div>
      ))}
      <div className="ep-grid ep-new">
        <input aria-label="New certificate title" placeholder="New certificate title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <input aria-label="New certificate issuer" placeholder="Issued by" value={draft.issuer} onChange={(e) => setDraft({ ...draft, issuer: e.target.value })} />
      </div>
      <button type="button" className="secondary small" disabled={!draft.title.trim()}
        onClick={() => { setCerts([...certs, { title: draft.title.trim(), issuer: draft.issuer.trim(), year: new Date().getFullYear(), check: 'Pending' }]); setDraft({ title: '', issuer: '' }) }}>
        Add this certificate (starts as Pending)
      </button>

      {hr && (
        <>
          <h5>Leave and pay</h5>
          <div className="ep-grid ep-four">
            {(['casual', 'sick', 'earned', 'unapproved'] as const).map((k) => (
              <label key={k}>{k === 'unapproved' ? 'Off, not approved' : `${k[0].toUpperCase()}${k.slice(1)} days`}
                <input type="number" min={0} value={leave[k]} onChange={(e) => setLeave({ ...leave, [k]: e.target.value })} />
              </label>
            ))}
            <label className="wide">Monthly salary (₹)<input type="number" min={0} step={500} value={salary} onChange={(e) => setSalary(e.target.value)} /></label>
          </div>
        </>
      )}

      {error && <p className="ep-error" role="alert">{error}</p>}
      <div className="ep-actions">
        <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="secondary" disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
