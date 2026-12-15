import { SESSION_KEY } from './session';

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/select-profile',
  '/auth/forgot-password',
  '/auth/reset-password',
];
let handlingUnauthorized = false;

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function isPublicAuthRequest(input: RequestInfo | URL): boolean {
  const url = requestUrl(input);
  return PUBLIC_AUTH_PATHS.some(path => url.includes(path));
}

export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);

  if (response.status === 401 && !isPublicAuthRequest(input) && !handlingUnauthorized) {
    handlingUnauthorized = true;
    sessionStorage.removeItem(SESSION_KEY);
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
    window.setTimeout(() => {
      handlingUnauthorized = false;
    }, 1000);
  }

  return response;
}
