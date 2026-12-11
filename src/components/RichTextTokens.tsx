/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * عرض آمن ومنسق للنصوص الغنية (الروابط والوسوم #hashtag) باللون الأزرق المعتمد
 */

import React from 'react';
import { normalizePlainExcerpt } from '../utils/editorialContent';
import { tokenizeRichText } from '../utils/richTextParser';

interface RichTextTokensProps {
  text?: string | null;
  onNavigate?: (path: string) => void;
  variant?: 'light' | 'dark';
}

export const RichTextTokens: React.FC<RichTextTokensProps> = ({
  text,
  onNavigate,
  variant = 'light',
}) => {
  const cleanText = normalizePlainExcerpt(text || '');
  if (!cleanText) return null;

  const tokens = tokenizeRichText(cleanText);

  const linkCls =
    variant === 'dark'
      ? 'text-sky-300 hover:text-sky-200 underline underline-offset-2 font-semibold break-all [unicode-bidi:isolate]'
      : 'text-[#0956e8] hover:text-blue-800 underline underline-offset-2 font-semibold break-all [unicode-bidi:isolate]';

  const hashtagCls =
    variant === 'dark'
      ? 'text-sky-300 hover:text-white hover:underline font-bold cursor-pointer inline'
      : 'text-[#0956e8] hover:text-blue-800 hover:underline font-bold cursor-pointer inline';

  return (
    <>
      {tokens.map((token, index) => {
        if (!token.value) return null;

        if (token.type === 'url' && token.href) {
          return (
            <a
              key={`url-${index}`}
              href={token.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={linkCls}
              dir="ltr"
            >
              {token.value}
            </a>
          );
        }

        if (token.type === 'hashtag') {
          return (
            <button
              key={`tag-${index}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onNavigate) {
                  onNavigate(`/search?q=${encodeURIComponent(token.value)}`);
                } else if (typeof window !== 'undefined') {
                  window.dispatchEvent(
                    new CustomEvent('open_unified_search', {
                      detail: { query: token.value },
                    })
                  );
                }
              }}
              className={hashtagCls}
            >
              {token.value}
            </button>
          );
        }

        return <React.Fragment key={`txt-${index}`}>{token.value}</React.Fragment>;
      })}
    </>
  );
};
