import { describe, expect, it } from 'vitest'
import { describeParsed, parseCv } from './cvParse'

const ASHA = `Asha Kulkarni
Operations Coordinator
Phone: 98220 11223
Email: asha.kulkarni@example.com

EDUCATION
B.Com, Pune University, 2018

SKILLS
Excel, Route planning, Vendor coordination, Reporting

EXPERIENCE
Coordinator at Bluewater Freight, 2018-2021
Dispatch executive at Kestrel Couriers, 2021-Present

CERTIFICATES
Supply Chain Foundations - Northwind Academy, 2023
Lean Yellow Belt - Apex Skills Council, 2021
`

describe('parseCv', () => {
  it('reads a tidy CV', () => {
    const p = parseCv(ASHA)
    expect(p.name).toBe('Asha Kulkarni')
    expect(p.headline).toBe('Operations Coordinator')
    expect(p.email).toBe('asha.kulkarni@example.com')
    expect(p.phone).toBe('98220 11223')
    expect(p.education).toBe('B.Com, Pune University, 2018')
    expect(p.skills).toEqual(['Excel', 'Route planning', 'Vendor coordination', 'Reporting'])
    expect(p.jobs).toEqual([
      { role: 'Coordinator', employer: 'Bluewater Freight', from: 2018, to: 2021 },
      { role: 'Dispatch executive', employer: 'Kestrel Couriers', from: 2021, to: new Date().getFullYear() },
    ])
    expect(p.certificates).toEqual([
      { title: 'Supply Chain Foundations', issuer: 'Northwind Academy', year: 2023 },
      { title: 'Lean Yellow Belt', issuer: 'Apex Skills Council', year: 2021 },
    ])
    expect(p.years).toBe(new Date().getFullYear() - 2018)
  })

  it('copes with headings in capitals with colons, inline skills, bullets and "Employer - Role" order', () => {
    const p = parseCv(`RAHUL MEHTA
+91 90110 77889
Skills: Forklift • Inventory counting • Packing
WORK EXPERIENCE:
• Orbit Retail - Stock clerk (2019 to 2022)
• Atlas Packaging | Supervisor | 2022 - 2025
Certifications:
- First Aid at Work, 2024
- Forklift Operator Licence by Harbor Safety Institute (2020)
Education: ITI diploma, 2017
8+ years of experience in warehousing`)
    expect(p.name).toBe('RAHUL MEHTA')
    expect(p.phone).toBe('+91 90110 77889')
    expect(p.skills).toEqual(['Forklift', 'Inventory counting', 'Packing'])
    expect(p.jobs).toEqual([
      { role: 'Stock clerk', employer: 'Orbit Retail', from: 2019, to: 2022 },
      { role: 'Supervisor', employer: 'Atlas Packaging', from: 2022, to: 2025 },
    ])
    expect(p.certificates).toEqual([
      { title: 'First Aid at Work', issuer: '', year: 2024 },
      { title: 'Forklift Operator Licence', issuer: 'Harbor Safety Institute', year: 2020 },
    ])
    expect(p.education).toBe('ITI diploma, 2017')
    expect(p.years).toBe(8) // the CV says so, which wins over adding up the jobs
  })

  it('takes the job title from the line above when the years are on their own line', () => {
    const p = parseCv('Experience\nPayroll clerk, Brightpath Staffing\n2019 - 2022\n')
    expect(p.jobs).toEqual([{ role: 'Payroll clerk', employer: 'Brightpath Staffing', from: 2019, to: 2022 }])
  })

  it('does not mistake years or short numbers for a phone, and does not invent a name', () => {
    const p = parseCv('Curriculum Vitae of the applicant for the post of clerk\nExperience\nClerk at Acme 2019-2022')
    expect(p.phone).toBeUndefined()
    expect(p.name).toBeUndefined()
  })

  it('returns empty lists, not errors, for text with nothing useful', () => {
    expect(parseCv('')).toEqual({ skills: [], jobs: [], certificates: [] })
    expect(describeParsed(parseCv('1234 5678 9 // lorem ipsum dolor sit amet'))).toBe('Could not find any details in the text.')
  })

  it('says what it found', () => {
    expect(describeParsed(parseCv(ASHA))).toBe('Found name, phone, education, 4 skills, 2 jobs, 2 certificates.')
  })
})

import { cvLines, cvPdfUrl } from './cvDoc'
import { profileFor } from './profiles'

describe('generated CV pdf', () => {
  it('lays out the headings the parser reads, and parses back to the same record', () => {
    const p = profileFor(5)
    const text = cvLines('Test Person', p).map((l) => l.text).join('\n')
    const back = parseCv(text)
    expect(back.name).toBe('Test Person')
    expect(back.skills).toEqual(p.cv.skills)
    expect(back.jobs.map((j) => [j.employer, j.role, j.from, j.to])).toEqual(p.cv.jobs.map((j) => [j.employer, j.role, j.from, j.to]))
    expect(back.certificates.map((c) => c.title)).toEqual(p.certificates.map((c) => c.title))
  })
  it('is a PDF', () => {
    const url = cvPdfUrl('Test Person', profileFor(5))
    expect(url.startsWith('data:application/pdf;base64,')).toBe(true)
    expect(atob(url.split(',')[1]).startsWith('%PDF-1.4')).toBe(true)
  })
})
