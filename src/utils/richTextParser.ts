/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * محلل النصوص الغنية (الروابط الخارجية/الويب والوسوم #hashtag)
 */

export interface RichTextToken {
  type: 'text' | 'url' | 'hashtag';
  value: string;
  href?: string;
}

const TRAILING_PUNCTUATION_RE = /[.,،؛:!?)}\]»"'’”]+$/;
const COMBINED_TOKEN_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+|#[\u0600-\u06FF\w_]+)/gi;

export function normalizeUrlHref(rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }
  return `https://${rawUrl}`;
}

export function tokenizeRichText(input: string): RichTextToken[] {
  if (!input) return [];

  const tokens: RichTextToken[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += value;
    } else {
      tokens.push({ type: 'text', value });
    }
  };

  let lastIndex = 0;
  COMBINED_TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = COMBINED_TOKEN_RE.exec(input)) !== null) {
    const start = match.index;
    const rawToken = match[0];

    if (start > lastIndex) {
      pushText(input.slice(lastIndex, start));
    }

    if (/^(?:https?:\/\/|www\.)/i.test(rawToken)) {
      const trailingMatch = rawToken.match(TRAILING_PUNCTUATION_RE);
      const trailing = trailingMatch ? trailingMatch[0] : '';
      const cleanUrl = trailing ? rawToken.slice(0, -trailing.length) : rawToken;

      if (cleanUrl && cleanUrl.length > (cleanUrl.startsWith('www.') ? 4 : 8)) {
        tokens.push({
          type: 'url',
          value: cleanUrl,
          href: normalizeUrlHref(cleanUrl),
        });
        if (trailing) {
          pushText(trailing);
        }
      } else {
        pushText(rawToken);
      }
    } else if (rawToken.startsWith('#') && rawToken.length > 1) {
      const charBefore = start > 0 ? input[start - 1] : '';
      const isAttachedToWord = Boolean(charBefore && /[\u0600-\u06FF\w/]/.test(charBefore));
      if (isAttachedToWord) {
        pushText(rawToken);
      } else {
        tokens.push({
          type: 'hashtag',
          value: rawToken,
        });
      }
    } else {
      pushText(rawToken);
    }

    lastIndex = start + rawToken.length;
  }

  if (lastIndex < input.length) {
    pushText(input.slice(lastIndex));
  }

  return tokens;
}
