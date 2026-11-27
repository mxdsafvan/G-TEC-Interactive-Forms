export function errorMessage(cause: unknown, fallback: string) {
  if (cause instanceof Error) return cause.message
  if (typeof cause === 'object' && cause !== null && 'message' in cause) {
    const message = cause.message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}
