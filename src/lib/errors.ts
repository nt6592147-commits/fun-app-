export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

/**
 * Maps Supabase/PostgREST errors to safe, user-facing messages without exposing
 * internal schema names, constraint names, stack traces, or sensitive records.
 */
export function handleSupabaseError(
  error: unknown,
  operationType: OperationType,
  _resource: string
): never {
  const code =
    typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const message =
    typeof error === 'object' && error && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : '';
  const lower = message.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key')) {
    throw new Error('That value is already in use. Please try another.');
  }
  if (code === '42501' || lower.includes('permission denied') || lower.includes('row-level security')) {
    throw new Error('You do not have permission to perform this action.');
  }
  if (code === 'PGRST116' || lower.includes('not found')) {
    throw new Error('The requested item could not be found.');
  }
  if (lower.includes('jwt expired') || lower.includes('invalid jwt')) {
    throw new Error('You were signed out. Please log in again.');
  }

  throw new Error('We could not finish that right now. Please try again.');
}

export function toFriendlyAuthError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const lower = rawMessage.toLowerCase();

  if (lower.includes('not an email address')) {
    return 'Use your username, not your email address.';
  }
  if (lower.includes('already taken') || lower.includes('already exists') || lower.includes('23505')) {
    return 'That username is already taken. Try one of the suggestions below.';
  }
  if (lower.includes('reserved')) {
    return 'That username is reserved. Please pick another.';
  }
  if (lower.includes('at least 3 characters')) {
    return 'Username must be at least 3 characters.';
  }
  if (lower.includes('24 characters or fewer')) {
    return 'Username must be 24 characters or fewer.';
  }
  if (lower.includes('letters, numbers, and underscores')) {
    return 'Use only letters, numbers, and underscores.';
  }
  if (lower.includes('choose a valid username')) {
    return 'Please choose a valid username.';
  }
  if (lower.includes('invalid login') || lower.includes('incorrect') || lower.includes('invalid credentials')) {
    return 'That username or password does not match. Please try again.';
  }
  if (lower.includes('at least 6') || lower.includes('weak password')) {
    return 'Please choose a password with at least 6 characters.';
  }
  if (lower.includes('128 characters')) {
    return 'Your password must be 128 characters or fewer.';
  }
  if (lower.includes('too many')) {
    return 'You tried too many times in a row. Please wait a minute and try again.';
  }
  if (
    lower.includes('not ready yet') ||
    lower.includes('database setup') ||
    lower.includes('sql migrations') ||
    lower.includes('have not been created') ||
    lower.includes('table permissions') ||
    lower.includes('still being set up')
  ) {
    return 'Sign-in is still being set up. Please try again in a little while.';
  }
  if (lower.includes('temporarily unavailable')) {
    if (lower.includes('registration')) {
      return 'New sign-ups are paused for a moment. Please try again soon.';
    }
    if (lower.includes('recovery')) {
      return 'Password reset is paused for a moment. Please try again soon.';
    }
    return 'Log-in is paused for a moment. Please try again soon.';
  }
  if (lower.includes('not configured') || lower.includes('503')) {
    return 'Accounts are not ready yet. Please check back in a little while.';
  }
  if (lower.includes('could not create account')) {
    return 'Could not create your account right now. Please try again.';
  }
  if (lower.includes('could not update password') || lower.includes('could not reset password')) {
    return 'Could not reset your password right now. Please try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Could not connect. Check your internet and try again.';
  }

  return 'Something went wrong. Please try again.';
}
