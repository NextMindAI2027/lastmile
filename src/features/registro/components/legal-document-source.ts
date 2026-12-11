export interface LegalDocumentSource {
  css: string;
  markup: string;
}

export function parseLegalDocumentSource(raw: string): LegalDocumentSource {
  const style = raw.match(/<style[^>]*>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  const body = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '';
  const markup = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<div\s+class="bg-blob\b[^"]*"[^>]*>\s*<\/div>/gi, '');
  const css = style
    .replace(/:root/g, ':host')
    .replace(/\bhtml\b/g, '.legal-doc')
    .replace(/\bbody\b/g, '.legal-doc');

  return { css, markup };
}
