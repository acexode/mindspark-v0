/**
 * Passwords so common that guessing them is the first thing anyone tries. Short on purpose: it blocks the obvious
 * ones without turning sign-up into a puzzle. Compared after lowercasing. Only entries of 8+ characters matter,
 * because shorter ones already fail the length rule.
 */
const COMMON = [
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword",
  "12345678", "123456789", "1234567890", "12341234", "11111111", "00000000", "88888888", "87654321", "123123123",
  "qwertyui", "qwerty123", "qwertyuiop", "1q2w3e4r", "1qaz2wsx", "zaq12wsx", "asdfghjk", "asdf1234", "abcd1234",
  "abc12345", "abcdefgh", "iloveyou", "iloveyou1", "sunshine", "princess", "football", "football1", "baseball",
  "superman", "starwars", "whatever", "trustno1", "welcome1", "welcome123", "letmein1", "letmein123", "computer",
  "michelle", "jennifer", "babygirl", "mindspark", "mindspark1", "mindspark123", "jesus123", "godisgood",
  "blessing", "blessing1", "chelsea1", "arsenal1", "liverpool", "manchester", "barcelona", "nigeria1",
  "nigeria123", "lagos123", "abuja123", "naija123", "student1", "student123", "school123", "teacher1",
  "chemistry", "mathematics", "physics1", "password!", "changeme", "default1", "secret123", "monkey123",
  "dragon123", "master123", "shadow123", "qwerty12", "a1b2c3d4", "aa123456", "q1w2e3r4", "11223344",
];

const COMMON_SET = new Set(COMMON);

export function isCommonPassword(password: string): boolean {
  return COMMON_SET.has(password.trim().toLowerCase());
}
