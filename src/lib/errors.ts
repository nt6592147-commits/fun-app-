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
    throw new Error('Your session expired. Please log in again.');
  }

  throw new Error(`Could not ${operationType} right now. Please try again.`);
}

export function toFriendlyAuthError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const lower = rawMessage.toLowerCase();

  if (lower.includes('already taken') || lower.includes('already exists') || lower.includes('23505')) {
    return 'That username is already taken. Try one of the suggestions below.';
  }
  if (lower.includes('invalid login') || lower.includes('incorrect') || lower.includes('invalid credentials')) {
    return 'Username or password is incorrect.';
  }
  if (lower.includes('at least 6') || lower.includes('weak password')) {
    return 'Choose a password with at least 6 characters.';
  }
  if (lower.includes('128 characters')) {
    return 'Password must be 128 characters or fewer.';
  }
  if (lower.includes('too many')) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (
    lower.includes('database setup') ||
    lower.includes('sql migrations') ||
    lower.includes('have not been created') ||
    lower.includes('table permissions')
  ) {
    return rawMessage;
  }
  if (lower.includes('temporarily unavailable')) {
    if (lower.includes('registration')) {
      return 'Account registration is temporarily unavailable. Please try again in a moment.';
    }
    if (lower.includes('recovery')) {
      return 'Recovery service is temporarily unavailable. Please try again in a moment.';
    }
    return 'Authentication service is temporarily unavailable. Please try again in a moment.';
  }
  if (lower.includes('not configured') || lower.includes('503')) {
    return 'Supabase is not configured yet. Add your project URL and keys in .env to enable live accounts.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.';
  }

  return 'Something went wrong. Please try again.';
}
