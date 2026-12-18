// Mirrors backend/app/verification.py `password_problem`, so the form can explain a
// weak password before submitting. The server still decides.
const COMMON = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  '11111111',
  '00000000',
  'abc12345',
  'abcd1234',
  'letmein1',
  'welcome1',
  'admin123',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'monkey123',
  'dragon123',
  'passw0rd',
  'p@ssw0rd',
  'p@ssword',
  'trustno1',
  'superman',
  'starwars',
  'whatever',
  'computer',
  'demo1234',
  'michael1',
  'pakistan',
  'pakistan1',
  'asdfghjk',
  'zxcvbnm1',
  '1q2w3e4r',
  'qazwsx123',
  'changeme',
])

function classes(password: string): number {
  return [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
}

export function passwordProblem(password: string, name = '', email = ''): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (password.trim() !== password) return 'Password cannot start or end with a space.'
  const lowered = password.toLowerCase()
  if (COMMON.has(lowered) || new Set(lowered).size < 4) return 'This password is too common or easy to guess.'
  if (password.length < 12 && classes(password) < 3)
    return 'Use 12 or more characters, or mix upper and lower case letters, numbers and symbols.'
  const personal = [email.split('@')[0].toLowerCase(), ...name.toLowerCase().split(/\s+/)]
  if (personal.some((p) => p.length >= 3 && lowered.includes(p))) return 'Password must not contain your name or email.'
  return null
}

/** 0 (empty) to 4 (strong), for the meter. Anything with a problem is at most 1. */
export function passwordScore(password: string, name = '', email = ''): number {
  if (!password) return 0
  if (passwordProblem(password, name, email)) return 1
  const points = (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0) + (classes(password) >= 3 ? 1 : 0)
  return Math.min(4, 2 + Math.floor(points / 1.5))
}
