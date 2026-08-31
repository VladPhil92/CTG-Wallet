export const PASSWORD_MIN_LENGTH = 16
export const PASSWORD_MAX_LENGTH = 128

export type PasswordPolicyResult = {
  valid: boolean
  message: string | null
}

export function validateAccountPassword(password: string): PasswordPolicyResult {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      message: `La contraseña debe contener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    }
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      message: `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`,
    }
  }

  if (password.trim().length === 0) {
    return {
      valid: false,
      message: 'La contraseña no puede estar compuesta únicamente por espacios.',
    }
  }

  const characterClasses = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9\s]/.test(password),
  ].filter(Boolean).length

  if (characterClasses < 3) {
    return {
      valid: false,
      message: 'Usa una combinación de al menos tres tipos: minúsculas, mayúsculas, números y símbolos.',
    }
  }

  return { valid: true, message: null }
}
