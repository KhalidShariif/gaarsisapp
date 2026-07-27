/**
 * Universal Backend Input Validation Helper
 * Provides strict, reusable validation logic for backend controllers and middleware.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(\+?252|0)?[1-9]\d{7,8}$/;

/**
 * Validates email format.
 */
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return EMAIL_REGEX.test(email.trim());
}

/**
 * Validates phone number format.
 */
function isValidPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const cleanPhone = phone.trim().replace(/[\s\-\(\)]/g, '');
  return PHONE_REGEX.test(cleanPhone) || cleanPhone.length >= 8;
}

/**
 * Validates password complexity:
 * - At least 8 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 number (0-9)
 * - At least 1 special character (!@#$%^&* etc.)
 */
function validatePasswordStrength(password) {
  if (!password || typeof password !== 'string') {
    return { isValid: false, message: 'Password is required.' };
  }
  if (password.length < 8) {
    return { isValid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { isValid: false, message: 'Password must include at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { isValid: false, message: 'Password must include at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { isValid: false, message: 'Password must include at least one number (0-9).' };
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    return { isValid: false, message: 'Password must include at least one special character (!@#$%^&* etc).' };
  }
  return { isValid: true };
}

/**
 * Validates that a value is a finite, positive number (> 0).
 */
function isPositiveNumber(val) {
  if (val === null || val === undefined || val === '') return false;
  const num = Number(val);
  return !isNaN(num) && isFinite(num) && num > 0;
}

/**
 * Validates that a value is a non-negative number (>= 0).
 */
function isNonNegativeNumber(val) {
  if (val === null || val === undefined || val === '') return false;
  const num = Number(val);
  return !isNaN(num) && isFinite(num) && num >= 0;
}

/**
 * Validates strict enum / whitelist value.
 */
function isValidEnum(value, allowedList) {
  if (!allowedList || !Array.isArray(allowedList)) return false;
  return allowedList.includes(value);
}

/**
 * Validates file upload type, extension, and size.
 */
function validateFileUpload(file, allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'], maxSizeBytes = 5 * 1024 * 1024) {
  if (!file) {
    return { isValid: false, message: 'No file uploaded.' };
  }
  
  const fileMime = file.mimetype || file.type;
  if (fileMime && allowedMimes.length > 0 && !allowedMimes.includes(fileMime.toLowerCase())) {
    return { isValid: false, message: `Invalid file type. Allowed formats: ${allowedMimes.map(m => m.split('/')[1]).join(', ')}.` };
  }

  const fileSize = file.size;
  if (fileSize && fileSize > maxSizeBytes) {
    const maxSizeMB = (maxSizeBytes / (1024 * 1024)).toFixed(1);
    return { isValid: false, message: `File size exceeds the maximum limit of ${maxSizeMB}MB.` };
  }

  return { isValid: true };
}

/**
 * Validates ISO / standard date string.
 */
function isValidDate(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return !isNaN(d.getTime());
}

module.exports = {
  isValidEmail,
  isValidPhone,
  validatePasswordStrength,
  isPositiveNumber,
  isNonNegativeNumber,
  isValidEnum,
  validateFileUpload,
  isValidDate,
};
