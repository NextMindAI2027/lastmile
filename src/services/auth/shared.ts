export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export async function getErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
    };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail)) {
      const messages = body.detail
        .map(error => error.msg)
        .filter((message): message is string => Boolean(message));
      if (messages.length) return messages.join('. ');
    }
    return `Error de API (${response.status})`;
  } catch {
    return `Error de API (${response.status})`;
  }
}
