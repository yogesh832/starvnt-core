const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

export function externalBookingUploadError(files, { queuedCount = 0, existingCount = 0 } = {}) {
  if (files.some(file => file.size > 10 * 1024 * 1024 || !allowedTypes.has(file.type))) {
    return 'Choose PDF, JPEG, PNG or WebP files up to 10 MB each.';
  }
  if (queuedCount + existingCount + files.length > 20) {
    return 'A booking supports up to 20 private documents.';
  }
  return '';
}
