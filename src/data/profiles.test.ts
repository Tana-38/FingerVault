import { describe, expect, it } from 'vitest'
import { PAID_ALLOWANCE, checkSummary, companyLeave, leaveResult, profileFor, rupees } from './profiles'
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

  it('give everyone a CV, a certificate, a salary and sensible leave', () => {
    for (const id of ids) {
      const p = profileFor(id)
      expect(p.certificates.length).toBeGreaterThan(0)
      expect(p.cv.jobs.length).toBeGreaterThan(0)
      expect(p.cv.skills.length).toBeGreaterThanOrEqual(3)
      expect(p.salary).toBeGreaterThanOrEqual(16000)
      expect(Object.values(p.leave).every((n) => n >= 0 && Number.isInteger(n))).toBe(true)
      expect(p.cv.years).toBe(p.joined - p.cv.jobs[0].from) // years of experience match the job history
      for (const j of p.cv.jobs) expect(j.to).toBeGreaterThan(j.from) // each past job has a real span
      for (let i = 1; i < p.cv.jobs.length; i++) expect(p.cv.jobs[i].from).toBeGreaterThanOrEqual(p.cv.jobs[i - 1].to)
    }
  })

  it('mix people within and over the allowance, so the demo has both', () => {
    const c = companyLeave(ids)
    expect(c.over).toBeGreaterThan(0)
    expect(c.over).toBeLessThan(ids.length * 0.3) // a minority, not half the company
    expect(c.avgTaken).toBeGreaterThan(3)
    expect(c.avgTaken).toBeLessThan(PAID_ALLOWANCE)
    expect(c.total).toBeGreaterThan(0)
  })

  it('summarises background checks', () => {
    const base = profileFor(1)
    const allOk = { cv: { ...base.cv, jobs: [{ ...base.cv.jobs[0], check: 'Verified' as const }] }, certificates: [] }
    expect(checkSummary(allOk).text).toBe('All 1 checks done')
    expect(checkSummary({ ...allOk, certificates: [{ ...base.certificates[0], check: 'Pending' }] }).text).toBe('1 of 2 checks still open')
  })
})
