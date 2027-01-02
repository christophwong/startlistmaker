export interface PersonName {
  firstName: string;
  lastName: string;
}

/** Written only in Chinese characters, so there's no space between its parts: "陳大文". */
const isHan = (s: string) => /^[\p{Script=Han}·\s]+$/u.test(s);

/** "Tai Man Chan", but "陳大文": a name in Chinese characters has the surname first and no space. */
export function displayName({ firstName, lastName }: PersonName): string {
  const first = firstName.trim();
  const last = lastName.trim();
  if (first && last && isHan(first) && isHan(last)) return `${last}${first}`;
  return `${first} ${last}`.trim();
}

/**
 * Splits a full name at its last space. A Chinese one stays whole, as the last
 * name so it sorts by surname: where it splits is a guess (歐陽 is a surname too).
 */
export function splitFullName(full: string): PersonName {
  const name = full.trim();
  if (isHan(name)) return { firstName: "", lastName: name.replace(/\s+/g, "") };
  const parts = name.split(/\s+/);
  const lastName = parts.length > 1 ? parts.pop()! : "";
  return { firstName: parts.join(" "), lastName };
}
