// Pulls the useful parts out of the plain text of a CV: name, contact, education,
// skills, past jobs and certificates. Rule-based, not AI: it finds the usual
// headings ("Education", "Skills", "Experience", "Certifications") and reads the
// lines under them. It will miss unusual layouts, so whatever it finds is shown
// for checking before it is saved.

export interface ParsedJob { employer: string; role: string; from: number; to: number }
export interface ParsedCertificate { title: string; issuer: string; year: number }
export interface ParsedCv {
  name?: string
  headline?: string
  email?: string
  phone?: string
  education?: string
  years?: number
  skills: string[]
  jobs: ParsedJob[]
  certificates: ParsedCertificate[]
}

const THIS_YEAR = new Date().getFullYear()

type Section = 'education' | 'skills' | 'experience' | 'certificates' | 'other'
const HEADINGS: [Section, RegExp][] = [
  ['education', /^(education(al)?( background| qualifications?)?|academics?( background)?|qualifications?)$/i],
  ['skills', /^((technical|key|core|professional|top) )?(skills?|competenc(y|ies)|expertise)( summary)?$/i],
  ['experience', /^((work|professional|employment|relevant) )?(experience|history)|^employment( history)?|^career( history)?$/i],
  ['certificates', /^(certifications?|certificates?|licen[cs]es?( (and|&) certifications?)?|courses|training|professional development)$/i],
  ['other', /^(projects?|summary|professional summary|objective|career objective|profile|about( me)?|languages?|interests|hobbies|references?|achievements|awards|declaration|personal (details|information|profile)|contact)$/i],
]
const DEGREE = /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?com|b\.?\s?sc|b\.?\s?a\.?|b\.?\s?b\.?\s?a|bca|mba|m\.?\s?tech|m\.?\s?e\.?|m\.?\s?com|m\.?\s?sc|m\.?\s?a\.?|mca|ph\.?\s?d|diploma|iti|bachelor|master|higher secondary|hsc|ssc|12th|10th|ca inter|graduat)/i
const ROLE = /\b(manager|engineer|developer|analyst|executive|officer|clerk|assistant|associate|supervisor|technician|driver|loader|picker|packer|coordinator|lead|intern|agent|operator|electrician|mechanic|fitter|accountant|recruiter|planner|dispatcher|administrator|consultant|designer|tester|specialist|head|director|trainee)\b/i
const RANGE = /((?:19|20)\d{2})\s*(?:-|–|—|to|until)\s*((?:19|20)\d{2}|present|current|till date|now|ongoing)/i
const YEAR = /\b((?:19|20)\d{2})\b/
const BULLET = /^[\s•·▪●○◦*\-–—>]+/

const clean = (s: string) => s.replace(BULLET, '').replace(/\s+/g, ' ').trim()

/** Which section a line starts, and any text after a colon on the same line ("Skills: Excel, Tally"). */
function heading(line: string): { section: Section; rest: string } | null {
  const [head, ...tail] = line.split(/[:：]/)
  const rest = tail.join(':').trim()
  const h = head.replace(/[_=\-–—•·]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (h.length > 40) return null
  for (const [section, re] of HEADINGS) if (re.test(h) && (rest === '' || section !== 'other')) return { section, rest }
  return null
}

function yearOf(s: string): number {
  return /present|current|till date|now|ongoing/i.test(s) ? THIS_YEAR : +s
}

/** "Loader at Bluewater Freight" / "Bluewater Freight - Loader" / "Loader, Bluewater Freight": which part is the job title? */
function roleAndEmployer(text: string): { role: string; employer: string } {
  const parts = text.split(/\s+at\s+|\s*[|@]\s*|\s+[-–—]\s+|,\s*/i).map(clean).filter(Boolean)
  if (parts.length === 0) return { role: '', employer: '' }
  if (parts.length === 1) return ROLE.test(parts[0]) ? { role: parts[0], employer: '' } : { role: '', employer: parts[0] }
  const [a, b] = parts
  return ROLE.test(a) || !ROLE.test(b) ? { role: a, employer: parts.slice(1).join(', ') } : { role: b, employer: a }
}

export function parseCv(text: string): ParsedCv {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const out: ParsedCv = { skills: [], jobs: [], certificates: [] }

  // Split into sections. Everything before the first heading is the top of the CV (name, contact).
  const top: string[] = []
  const body: Record<Section, string[]> = { education: [], skills: [], experience: [], certificates: [], other: [] }
  let current: Section | null = null
  for (const line of lines) {
    const h = heading(line)
    if (h) { current = h.section; if (h.rest) body[current].push(h.rest); continue }
    if (current) body[current].push(line)
    else top.push(line)
  }

  // Contact details can be anywhere.
  out.email = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(text)?.[0]
  const phone = [...text.matchAll(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}/g)].map((m) => m[0].trim()).find((p) => {
    const digits = p.replace(/\D/g, '')
    return digits.length >= 10 && digits.length <= 13 && !/^(19|20)\d{2}/.test(digits)
  })
  if (phone) out.phone = phone

  // Name and headline: the first lines of the CV that look like them.
  const label = /^(phone|mobile|tel|email|e-mail|address|employee|code|dob|date of birth|linkedin)/i
  const plain = top.filter((l) => !label.test(l) && !/@|\d{5}/.test(l))
  if (plain[0] && /^[A-Za-z][A-Za-z.'’\- ]{2,40}$/.test(plain[0]) && plain[0].split(' ').length <= 4) out.name = plain[0]
  const head = out.name ? plain[1] : plain[0]
  if (head && head.length <= 80) out.headline = head

  // Education: the line with a degree on it, else the first line.
  const edu = body.education.map(clean).filter(Boolean)
  out.education = edu.find((l) => DEGREE.test(l)) ?? edu[0]

  // Skills: comma, bullet, pipe or semicolon separated.
  const seen = new Set<string>()
  for (const l of body.skills) {
    for (const part of l.split(/[,;|•·▪●]|\s{2,}/)) {
      const skill = clean(part)
      if (skill.length >= 2 && skill.length <= 40 && !seen.has(skill.toLowerCase())) { seen.add(skill.toLowerCase()); out.skills.push(skill) }
    }
  }
  out.skills = out.skills.slice(0, 20)

  // Jobs: every line with a year range. The title and employer are on that line, or on the line above it.
  const exp = body.experience.map(clean).filter(Boolean)
  exp.forEach((line, i) => {
    const m = RANGE.exec(line)
    if (!m) return
    let rest = line.replace(m[0], ' ').replace(/[()[\]]/g, ' ').replace(/^[\s,|:–—-]+|[\s,|:–—-]+$/g, '').trim()
    if (!rest && i > 0 && !RANGE.test(exp[i - 1])) rest = exp[i - 1]
    const { role, employer } = roleAndEmployer(rest)
    if (!role && !employer) return
    out.jobs.push({ role, employer, from: +m[1], to: yearOf(m[2]) })
  })

  // Years of experience: stated, or the span of the jobs found.
  const said = /(\d{1,2})\+?\s*(?:years?|yrs?)\b(?:\s+of)?\s+(?:\w+\s+)?(?:experience|exp)/i.exec(text)
  if (said) out.years = +said[1]
  else if (out.jobs.length) out.years = Math.max(...out.jobs.map((j) => j.to)) - Math.min(...out.jobs.map((j) => j.from))

  // Certificates: one per line, "Title - Issuer, 2024".
  for (const raw of body.certificates) {
    const line = clean(raw)
    if (line.length < 4) continue
    const year = YEAR.exec(line)?.[1]
    const noYear = line.replace(/[()[\]]/g, ' ').replace(YEAR, ' ').replace(/\s+/g, ' ').replace(/[\s,|:–—-]+$/g, '').trim()
    const [title, ...issuer] = noYear.split(/\s+[-–—|]\s+|\s+by\s+|\s+from\s+|,\s+(?=[A-Z])/)
    if (title.length >= 3) out.certificates.push({ title: title.trim(), issuer: issuer.join(', ').trim(), year: year ? +year : 0 })
  }
  return out
}

/** Short plain-words summary of what was found, for telling the user. */
export function describeParsed(p: ParsedCv): string {
  const found = [
    p.name && 'name', p.phone && 'phone', p.education && 'education', p.skills.length && `${p.skills.length} skills`,
    p.jobs.length && `${p.jobs.length} ${p.jobs.length === 1 ? 'job' : 'jobs'}`, p.certificates.length && `${p.certificates.length} ${p.certificates.length === 1 ? 'certificate' : 'certificates'}`,
  ].filter(Boolean)
  return found.length ? `Found ${found.join(', ')}.` : 'Could not find any details in the text.'
}
