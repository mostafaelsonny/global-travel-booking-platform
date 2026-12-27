/**
 * Client-side input & URL sanitization utilities.
 * Defense-in-depth complement to Firestore Security Rules.
 */

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const MAX_URL_LENGTH = 1000;

function stripControlAndBidiChars(input, { allowNewlines = false } = {}) {
  let result = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    const isAllowedWhitespace = allowNewlines && (code === 10 || code === 9);
    const isControl = code < 32 || code === 127;
    const isBidiOverride =
      (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);

    if ((!isControl || isAllowedWhitespace) && !isBidiOverride) {
      result += input[i];
    }
  }
  return result;
}

/**
 * Sanitizes a URL to strictly allow only http:// and https:// protocols.
 * Blocks javascript:, data:, vbscript:, file:, and control-character bypasses.
 * Returns an empty string if the URL is invalid or uses a disallowed scheme.
 */
export function sanitizeUrl(url, maxLen = MAX_URL_LENGTH) {
  if (typeof url !== 'string') return '';

  const cleaned = stripControlAndBidiChars(url).trim();
  if (!cleaned) return '';

  const limit = Number.isFinite(maxLen) && maxLen > 0 ? Math.floor(maxLen) : MAX_URL_LENGTH;
  if (cleaned.length > limit) return '';

  // Explicitly block dangerous schemes even before URL parsing
  if (/^(javascript|data|vbscript|file|blob):/i.test(cleaned)) {
    return '';
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (!parsed.hostname) {
      return '';
    }
    return parsed.href.length <= limit ? parsed.href : '';
  } catch {
    return '';
  }
}

/**
 * Sanitizes plain text input by stripping control characters, bidi overrides,
 * and raw angle brackets, then enforcing a safe maximum length.
 */
export function sanitizeText(str, maxLen = 500, { allowNewlines = false } = {}) {
  if (typeof str !== 'string') return '';

  const cleaned = stripControlAndBidiChars(str, { allowNewlines })
    .replace(/[<>]/g, '')
    .trim();

  if (Number.isFinite(maxLen) && maxLen > 0) {
    return cleaned.slice(0, Math.floor(maxLen)).trim();
  }
  return cleaned;
}

/**
 * Validates an email address consistently with Firestore security rules.
 */
export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = stripControlAndBidiChars(email).trim();
  if (trimmed.length < 3 || trimmed.length > 200) return false;
  if (trimmed.includes('..')) return false;
  return EMAIL_REGEX.test(trimmed);
}
