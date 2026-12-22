const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

export type CoverValidationResult =
  | { valid: true; targetFile: string }
  | { valid: false; error: string };

/** Validates MangaDex cover proxy parameters to prevent SSRF and path traversal. */
export function validateCoverParams(
  mangaId: string,
  fileName: string,
  size?: string,
): CoverValidationResult {
  if (!UUID_REGEX.test(mangaId)) {
    return { valid: false, error: 'Invalid manga ID.' };
  }

  if (fileName.includes('..') || fileName.includes('/') || !SAFE_FILENAME_REGEX.test(fileName)) {
    return { valid: false, error: 'Invalid cover file name.' };
  }

  if (size !== undefined && size !== '') {
    if (size !== '256' && size !== '512') {
      return { valid: false, error: 'Invalid cover size.' };
    }
    return { valid: true, targetFile: `${fileName}.${size}.jpg` };
  }

  return { valid: true, targetFile: fileName };
}
