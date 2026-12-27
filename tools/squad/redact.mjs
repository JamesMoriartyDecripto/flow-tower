// Takes known kinds of secrets and the name of the user's folder out of a text, before it is stored or shared. It cannot know them all.
// Every repetition has a limit: without one, a long text without spaces would take minutes.
const PEM = /-----BEGIN [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----[\s\S]{0,8000}?(?:-----END [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----|$)/g;
const SECRET = /\b(?:sk-[\w-]{12,200}|[srp]k_(?:live|test)_\w{10,200}|gh[pousr]_\w{20,255}|github_pat_\w{20,255}|glpat-[\w-]{16,100}|AIza[\w-]{30,60}|A[KS]IA[A-Z0-9]{16}|xox\w-[\w-]{10,200}|npm_\w{30,60}|eyJ[\w-]{15,2000}\.[\w-]{10,4000}\.[\w-]{1,1000}|ft_[a-z0-9-]{1,32}_[\w-]{16,200}|hf_\w{20,255}|gsk_\w{20,255}|xai-[\w-]{20,255}|whsec_\w{20,255}|tskey-[\w-]{20,255}|SG\.[\w-]{16,100}\.[\w-]{16,100}|GOCSPX-[\w-]{20,100}|pypi-[\w-]{30,255})/g;
const BEARER = /\b(Bearer|Basic|(?<=Authorization:\s{1,4})token)(\s{1,4})[\w\-.~+/]{16,2000}={0,2}/gi;
// api_key=…, AWS_SECRET_ACCESS_KEY: "…", and the same inside JSON kept as text, where the quotes are escaped.
const NAMED = /((?:api[_-]?key|access[_-]?key|token|secret|[\w-]{0,40}_(?:key|pass))[\w-]{0,40}\\{0,3}["']?\s{0,4}[:=]\s{0,4}\\{0,3}["']?)([\w\-+/]{20,400})/gi;
const PASSWORD = /((?:password|passwd|passphrase|[\w-]{0,40}_pass)\\{0,3}["']?\s{0,4}[:=]\s{0,4})(\\{0,3}["'])([^"'\\\n]{4,200})|((?:password|passwd|passphrase|[\w-]{0,40}_pass)=)([^\s"'\\&;]{6,200})/gi;
const UNQUOTED_PASSWORD = /((?:password|passwd|passphrase|[\w-]{0,40}_pass) {0,4}[:=] {0,4})(?=[^\s"'\\]{6,200}(?![^\s"'\\]))(?=[^\s"'\\]*\d)[^\s"'\\]+/gi;
const IN_URL = /(\b[a-z][\w+.-]{0,20}:\/\/[^\s:/@]{0,100}:)[^\s@/]{1,300}@/gi;
const HOME = /(?:(?<![\w.~/-])|(?<=file:\/\/|\\[ntr]|-[IL]))(?:\/var|\/mnt\/[A-Za-z])?\/(?:home|Users)\/[^/\\\s"'`:<>|]{1,100}|\b[A-Za-z]:\\{1,4}Users\\{1,4}[^\\"'`:<>|\n]{1,100}(?=\\)|\b[A-Za-z]:[/\\]{1,4}Users[/\\]{1,4}[^/\\\s"'`:<>|]{1,100}/g;
const FOLDER = /(^|[\s/"'`])-(?:home|Users)-[A-Za-z0-9_]{1,60}(?=-)/g;

/** Returns the text with known secret kinds replaced by `[redacted]` and the user's home folder by `~`. */
export const redact = (text) => text.replace(PEM, '[redacted]').replace(HOME, '~').replace(FOLDER, '$1-~').replace(SECRET, '[redacted]').replace(BEARER, '$1$2[redacted]').replace(NAMED, '$1[redacted]')
  .replace(PASSWORD, (all, a, quote, _, plain) => (plain ? `${plain}[redacted]` : `${a}${quote}[redacted]`))
  .replace(UNQUOTED_PASSWORD, '$1[redacted]').replace(IN_URL, '$1[redacted]@');

/** Applies `redact` to every string inside arrays and plain objects; keys and other values are kept. */
export const redactAll = (value) => {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map(redactAll);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactAll(v)]));
  }
  return value;
};
