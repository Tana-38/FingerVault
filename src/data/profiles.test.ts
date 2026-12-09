import { describe, expect, it } from 'vitest'
import { attention, checkSummary, companyLeave, leaveResult, profileFor, rupees } from './profiles'
import { SAMPLE_PEOPLE } from '../pages/peopleStats'

const ids = Object.keys(SAMPLE_PEOPLE).map(Number)
const none = { casual: 0, sick: 0, earned: 0, unapproved: 0 }

describe('leave and pay rule', () => {
  it('does not deduct within the paid allowance', () => {
    const r = leaveResult({ ...none, casual: 10, sick: 8 }, 26000)
    expect(r).toMatchObject({ approved: 18, left: 6, unpaidDays: 0, deduction: 0, deduct: false })
  })

  it('warns when almost out of paid days, still no deduction', () => {
    expect(leaveResult({ ...none, casual: 22 }, 26000).verdict).toMatch(/only 2 paid days left/)
  })

  it('deducts days past the allowance and days nobody approved, at salary / 26 a day', () => {
    const r = leaveResult({ casual: 20, sick: 6, earned: 0, unapproved: 2 }, 26000) // 26 approved: 2 over, plus 2 unapproved
    expect(r).toMatchObject({ unpaidDays: 4, deduction: 4000, deduct: true, left: 0 })
    expect(r.verdict).toBe('Deduct ₹4,000 for 4 unpaid days.')
  })

  it('counts unpaid days but cannot price them without a salary', () => {
    const r = leaveResult({ ...none, unapproved: 3 }, 0)
    expect(r).toMatchObject({ unpaidDays: 3, deduction: 0, deduct: false })
    expect(r.verdict).toMatch(/Add a salary/)
  })

  it('formats rupees the Indian way', () => {
    expect(rupees(125000)).toBe('₹1,25,000')
  })
})

describe('sample profiles', () => {
  it('are identical every time', () => {
    expect(profileFor(150)).toEqual(profileFor(150))
  })

  it('give everyone a CV, a salary and sensible leave', () => {
    for (const id of ids) {
      const p = profileFor(id)
            expect(p.cv.jobs.length).toBeGreaterThan(0)
      expect(p.cv.skills.length).toBeGreaterThanOrEqual(3)
      expect(p.salary).toBeGreaterThanOrEqual(16000)
      expect(Object.values(p.leave).every((n) => n >= 0 && Number.isInteger(n))).toBe(true)
      expect(p.cv.years).toBe(p.joined - p.cv.jobs[0].from) // years of experience match the job history
      for (const j of p.cv.jobs) expect(j.to).toBeGreaterThan(j.from) // each past job has a real span
      for (let i = 1; i < p.cv.jobs.length; i++) expect(p.cv.jobs[i].from).toBeGreaterThanOrEqual(p.cv.jobs[i - 1].to)
    }
  })

  it('is a real mix: many deductions, some near the limit, some clean', () => {
    const c = companyLeave(ids)
    const results = ids.map((id) => { const p = profileFor(id); return leaveResult(p.leave, p.salary) })
    expect(c.over).toBeGreaterThan(ids.length * 0.25) // plenty of people get a deduction...
    expect(c.over).toBeLessThan(ids.length * 0.5)     // ...but not most of the company
    expect(results.filter((r) => !r.deduct && r.left <= 4).length).toBeGreaterThan(10) // near the limit
    expect(results.filter((r) => !r.deduct && r.left > 4).length).toBeGreaterThan(ids.length * 0.3) // and a good number comfortable
    expect(c.total).toBeGreaterThan(300000)
  })

  it('has verified, pending and unverifiable checks, and not everyone is clean', () => {
    const items = (id: number) => { const p = profileFor(id); return [...p.cv.jobs, ...p.certificates] }
    const has = (c: string) => ids.filter((id) => items(id).some((x) => x.check === c)).length
    const clean = ids.filter((id) => items(id).every((x) => x.check === 'Verified')).length
    expect(has('Pending')).toBeGreaterThan(ids.length * 0.2)
    expect(has('Could not verify')).toBeGreaterThan(ids.length * 0.2)
    expect(clean).toBeGreaterThan(10)
    expect(clean).toBeLessThan(ids.length * 0.5)
    expect(ids.some((id) => profileFor(id).certificates.length === 0)).toBe(true)
  })

  it('summarises background checks', () => {
    const base = profileFor(1)
    const allOk = { cv: { ...base.cv, jobs: [{ ...base.cv.jobs[0], check: 'Verified' as const }] }, certificates: [] }
    expect(checkSummary(allOk).text).toBe('All 1 checks done')
    expect(checkSummary({ ...allOk, certificates: [{ ...base.certificates[0], check: 'Pending' }] }).text).toBe('1 of 2 checks still open')
  })

  it('lists what HR should look at first, worst first, and can use edited profiles', () => {
    const a = attention(ids)
    expect(a.deductions).toHaveLength(5)
    expect(a.deductions.every((d, i) => i === 0 || a.deductions[i - 1].amount >= d.amount)).toBe(true)
    expect(a.flagged.length).toBeGreaterThan(0)
    const edited = (id: number) => (id === 1 ? { ...profileFor(1), salary: 1_000_000, leave: { casual: 0, sick: 0, earned: 0, unapproved: 30 } } : profileFor(id))
    expect(attention(ids, edited).deductions[0]).toMatchObject({ id: 1, days: 30 }) // an edit to one person moves them to the top
    expect(companyLeave(ids, edited).total).toBeGreaterThan(companyLeave(ids).total)
  })
})
