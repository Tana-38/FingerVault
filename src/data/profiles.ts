// CV, certificates, leave and pay for the fictional company (Northwind Logistics),
// and the same shapes for people enrolled by hand. Pure and seeded, so every person
// is identical on every visit. All employers and issuers are made up.
//
// Background checks: every past job and certificate carries a status, so a hiring
// manager can see what has been confirmed and what is still open.
import { SAMPLE_DEPT, SAMPLE_SHOW, seeded } from '../pages/peopleStats'

export type Check = 'Verified' | 'Pending' | 'Could not verify'

export interface Job { employer: string; role: string; from: number; to: number; check: Check }
export interface Certificate {
  title: string
  issuer: string
  year: number
  check: Check
  file?: string     // name of the attached file
  fileUrl?: string  // the file itself, only kept when small (enrolled by hand)
}
export interface Cv {
  headline: string
  education: string
  years: number     // years of experience
  skills: string[]
  jobs: Job[]
  file?: string
  fileUrl?: string
}
export interface LeaveTaken { casual: number; sick: number; earned: number; unapproved: number }
export interface Profile {
  cv: Cv
  certificates: Certificate[]
  leave: LeaveTaken
  salary: number    // per month, in rupees (0 = not set)
  joined: number    // year they joined
}

// ---------------------------------------------------------------- leave & pay

/** Paid leave each person gets a year (casual + sick + earned together). */
export const PAID_ALLOWANCE = 24
/** Salary is paid over this many working days a month, so one day's pay is salary / 26. */
export const WORKING_DAYS = 26

export interface LeaveResult {
  approved: number    // casual + sick + earned
  left: number        // paid days left (never below 0)
  unpaidDays: number  // days past the allowance, plus days off nobody approved
  deduction: number   // rupees to take off, rounded
  deduct: boolean
  verdict: string
}

/** The rule: approved leave is paid up to the allowance; the rest, and any unapproved day off, is not. */
export function leaveResult(l: LeaveTaken, salary: number): LeaveResult {
  const approved = l.casual + l.sick + l.earned
  const unpaidDays = Math.max(0, approved - PAID_ALLOWANCE) + l.unapproved
  const deduction = Math.round((salary / WORKING_DAYS) * unpaidDays)
  const left = Math.max(0, PAID_ALLOWANCE - approved)
  let verdict: string
  if (unpaidDays === 0) verdict = left <= 4 ? `No deduction yet, but only ${left} paid ${left === 1 ? 'day' : 'days'} left.` : 'No deduction. Within the paid allowance.'
  else if (!salary) verdict = `${unpaidDays} unpaid ${unpaidDays === 1 ? 'day' : 'days'}. Add a salary to see the amount.`
  else verdict = `Deduct ${rupees(deduction)} for ${unpaidDays} unpaid ${unpaidDays === 1 ? 'day' : 'days'}.`
  return { approved, left, unpaidDays, deduction, deduct: unpaidDays > 0 && salary > 0, verdict }
}

export const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

// ------------------------------------------------------------------ the data

const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)]
const sample = <T,>(r: () => number, xs: T[], n: number) => {
  const left = [...xs]
  const out: T[] = []
  while (out.length < n && left.length) out.push(left.splice(Math.floor(r() * left.length), 1)[0])
  return out
}

const EMPLOYERS = ['Bluewater Freight', 'Kestrel Couriers', 'Orbit Retail', 'Pinecrest Systems', 'Harbor & Vale Logistics', 'Lumen Foods', 'Saffron Telecom', 'Redwood Supply Co.', 'Cobalt Analytics', 'Meridian Stores', 'Atlas Packaging', 'Tidewater Services', 'Brightpath Staffing', 'Ironleaf Motors']
const ISSUERS = ['Harbor Safety Institute', 'Meridian Professional Board', 'Northwind Academy', 'Apex Skills Council', 'Western Trades Authority']

const BY_DEPT: Record<string, { edu: string[]; skills: string[]; certs: string[]; roles: string[] }> = {
  Warehouse: { edu: ['Higher secondary', 'ITI diploma', 'B.Com'], skills: ['Inventory counting', 'Forklift', 'Packing', 'Barcode scanning', 'Loading', 'Safety checks'], certs: ['Forklift Operator Licence', 'Warehouse Safety Level 1', 'First Aid at Work'], roles: ['Loader', 'Picker', 'Stock clerk'] },
  Operations: { edu: ['B.Com', 'BBA', 'MBA (Operations)'], skills: ['Route planning', 'Scheduling', 'Excel', 'Vendor coordination', 'Reporting', 'Fleet tracking'], certs: ['Supply Chain Foundations', 'Lean Yellow Belt', 'Logistics Management Diploma'], roles: ['Coordinator', 'Dispatch executive', 'Planner'] },
  Sales: { edu: ['BBA', 'B.Com', 'MBA (Marketing)'], skills: ['Negotiation', 'CRM', 'Lead generation', 'Presentations', 'Account management', 'Forecasting'], certs: ['Certified Sales Professional', 'CRM Administrator', 'Negotiation Essentials'], roles: ['Sales executive', 'Business associate', 'Account manager'] },
  Engineering: { edu: ['B.E. Computer Science', 'B.Tech IT', 'MCA', 'M.Tech'], skills: ['TypeScript', 'Python', 'SQL', 'Cloud basics', 'Testing', 'APIs', 'Embedded C'], certs: ['Cloud Practitioner (Northwind Academy)', 'Secure Coding Basics', 'Agile Practitioner'], roles: ['Developer', 'QA analyst', 'Systems engineer'] },
  'Customer Support': { edu: ['B.A.', 'B.Com', 'BBA'], skills: ['Ticketing tools', 'Phone support', 'Conflict handling', 'Typing', 'Hindi and English', 'Knowledge bases'], certs: ['Customer Service Excellence', 'Communication Skills', 'Helpdesk Fundamentals'], roles: ['Support agent', 'Helpdesk associate'] },
  Maintenance: { edu: ['ITI (Electrician)', 'Diploma (Mechanical)', 'ITI (Fitter)'], skills: ['Electrical repair', 'Preventive maintenance', 'Welding', 'Hydraulics', 'Safety audits', 'Generator care'], certs: ['Electrician Grade B', 'Welding Level 2', 'Industrial Safety Certificate'], roles: ['Technician', 'Fitter', 'Electrician'] },
  Finance: { edu: ['B.Com', 'M.Com', 'CA Inter'], skills: ['Tally', 'GST filing', 'Payroll', 'Reconciliation', 'Excel', 'Audit support'], certs: ['GST Practitioner', 'Advanced Excel', 'Payroll Administration'], roles: ['Accounts assistant', 'Payroll clerk', 'Analyst'] },
  HR: { edu: ['MBA (HR)', 'BBA', 'B.A. Psychology'], skills: ['Recruitment', 'Onboarding', 'Payroll basics', 'Labour law', 'Interviewing', 'Records'], certs: ['HR Practitioner', 'Labour Law Essentials', 'Interviewing Skills'], roles: ['HR executive', 'Recruiter'] },
}
// Monthly salary range per department, in rupees.
const PAY: Record<string, [number, number]> = {
  Warehouse: [16000, 26000], Operations: [24000, 52000], Sales: [26000, 62000], Engineering: [48000, 130000],
  'Customer Support': [20000, 38000], Maintenance: [20000, 36000], Finance: [30000, 70000], HR: [32000, 66000],
}
const NOW_YEAR = 2026
/** Days someone could have been in so far this year (weekdays up to early December). */
const WORK_DAYS_SO_FAR = 235

// About 7 in 10 confirmed, 2 in 10 still waiting, 1 in 10 that could not be confirmed.
const check = (r: () => number): Check => { const x = r(); return x < 0.7 ? 'Verified' : x < 0.88 ? 'Pending' : 'Could not verify' }

/** Everything about one person in the sample company. */
export function profileFor(id: number): Profile {
  const dept = SAMPLE_DEPT[id]
  const d = BY_DEPT[dept]
  const r = seeded(9000 + id * 7919)
  const years = Math.round(1 + r() * 13) // rough seniority; decides how many past jobs, the CV shows the real span
  const joined = NOW_YEAR - Math.round(r() * 8)
  const jobCount = years < 3 ? 1 : years < 8 ? 2 : 3
  const jobs: Job[] = []
  let end = joined
  for (let i = 0; i < jobCount; i++) {
    const len = 1 + Math.floor(r() * 4)
    jobs.unshift({ employer: pick(r, EMPLOYERS), role: pick(r, d.roles), from: end - len, to: end, check: check(r) })
    end -= len
  }
  const certCount = r() < 0.12 ? 0 : 1 + Math.floor(r() * 3) // some people have none
  const certificates: Certificate[] = sample(r, d.certs, certCount).map((title) => ({
    title, issuer: pick(r, ISSUERS), year: NOW_YEAR - 1 - Math.floor(r() * 9), check: check(r),
  }))
  const [lo, hi] = PAY[dept]
  const salary = Math.round((lo + r() * (hi - lo)) / 500) * 500

  // Time off comes from how often they really come in, so it agrees with the People dashboard.
  const away = Math.round((1 - SAMPLE_SHOW[id]) * WORK_DAYS_SO_FAR * (0.4 + r() * 0.5))
  const unapproved = Math.min(away, r() < 0.2 ? 1 + Math.floor(r() * 4) : 0) // about two in ten skipped days without approval
  const approved = away - unapproved
  const sick = Math.round(approved * 0.4)
  const earned = Math.round(approved * 0.2)
  const leave: LeaveTaken = { casual: approved - sick - earned, sick, earned, unapproved }

  return {
    cv: {
      headline: `${jobs[jobs.length - 1].role} · ${dept}`,
      education: pick(r, d.edu), years: joined - jobs[0].from, skills: sample(r, d.skills, 3 + Math.floor(r() * 3)), jobs,
    },
    certificates, leave, salary, joined,
  }
}

/** One line on how well the background checks stand: "All 4 checks done" or "2 of 5 still open". */
export function checkSummary(p: Pick<Profile, 'cv' | 'certificates'>): { total: number; open: number; text: string } {
  const all = [...p.cv.jobs.map((j) => j.check), ...p.certificates.map((c) => c.check)]
  const open = all.filter((c) => c !== 'Verified').length
  return { total: all.length, open, text: all.length === 0 ? 'Nothing to check' : open === 0 ? `All ${all.length} checks done` : `${open} of ${all.length} checks still open` }
}

/** Company-wide leave and pay figures for the People dashboard. `get` says where each profile comes from (edits included). */
export function companyLeave(ids: number[], get: (id: number) => Profile = profileFor) {
  let over = 0
  let total = 0
  let taken = 0
  for (const id of ids) {
    const p = get(id)
    const r = leaveResult(p.leave, p.salary)
    taken += r.approved + p.leave.unapproved
    if (r.deduct) { over++; total += r.deduction }
  }
  return { people: ids.length, avgTaken: ids.length ? taken / ids.length : 0, over, total }
}

/** What HR should look at first: the biggest pay deductions, and people with checks that could not be confirmed. */
export function attention(ids: number[], get: (id: number) => Profile = profileFor) {
  const deductions: { id: number; amount: number; days: number }[] = []
  const flagged: { id: number; count: number }[] = []
  for (const id of ids) {
    const p = get(id)
    const r = leaveResult(p.leave, p.salary)
    if (r.deduct) deductions.push({ id, amount: r.deduction, days: r.unpaidDays })
    const count = [...p.cv.jobs, ...p.certificates].filter((x) => x.check === 'Could not verify').length
    if (count) flagged.push({ id, count })
  }
  return {
    deductions: deductions.sort((a, b) => b.amount - a.amount).slice(0, 5),
    flagged: flagged.sort((a, b) => b.count - a.count || a.id - b.id).slice(0, 5),
  }
}
