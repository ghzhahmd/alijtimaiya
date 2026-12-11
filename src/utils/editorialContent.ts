/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * محلل ومحرك التنسيق التحريري للمقالات والمواد الإعلامية (al_editorial_v1 & Plain Text & Markdown)
 * يدعم:
 * - هياكل JSON (blocks / al_editorial_v1) والنصوص المهربة (\n)
 * - العناوين الفرعية (# / ## / ### والعناوين العربية المستقلة)
 * - الاقتباسات التحريرية (> و [quote]...[/quote] والفقرات المستقلة المحصورة بين «...» أو "...")
 * - حساب وقت القراءة الفعلي بناءً على عدد كلمات المقال
 */

export type EditorialBlockKind = 'paragraph' | 'heading' | 'quote' | 'list' | 'divider';

export interface EditorialBlock {
  id?: string;
  kind: EditorialBlockKind;
  text: string;
  level?: 1 | 2 | 3;
  items?: string[];
}

export interface ReadingTimeEstimate {
  wordCount: number;
  minutes: number;
  label: string;
}

function unescapeText(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '  ')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .trim();
}

function tryParseJsonRecursive(raw: unknown, depth = 0): unknown {
  if (depth > 3 || raw == null) return raw;
  if (typeof raw !== 'string') return raw;

  const trimmed = raw.trim();
  if (!trimmed) return '';

  const looksLikeJson =
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'));

  if (!looksLikeJson) {
    return raw;
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === 'string') {
      return tryParseJsonRecursive(parsed, depth + 1);
    }
    return parsed;
  } catch {
    return raw;
  }
}

function extractStandaloneQuotedText(paragraph: string): string | null {
  const trimmed = paragraph.trim();
  if (trimmed.length < 8) return null;

  const pairs: Array<[string, string]> = [
    ['«', '»'],
    ['"', '"'],
    ['“', '”'],
  ];

  for (const [open, close] of pairs) {
    if (trimmed.startsWith(open) && trimmed.endsWith(close)) {
      const inner = trimmed.slice(open.length, trimmed.length - close.length).trim();
      if (!inner) return null;
      // تأكد أن علامة الإغلاق ليست في منتصف فقرة طويلة تفصل بين جملتين منفصلتين خارج الاقتباس
      const firstCloseIdx = inner.indexOf(close);
      if (open === close && firstCloseIdx !== -1) {
        continue;
      }
      if (open !== close && firstCloseIdx !== -1 && inner.indexOf(open) === -1) {
        continue;
      }
      return inner;
    }
  }

  return null;
}

function isStandaloneArabicSubheading(line: string, hasFollowingContent: boolean): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.includes('\n')) return false;
  if (trimmed.length < 4 || trimmed.length > 80) return false;
  if (/^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed)) return false;
  if (/^#[^\s#]+$/.test(trimmed)) return false;
  if (/^[•\-*>]/.test(trimmed)) return false;

  // استبعاد الفقرات التي تنتهي بعلامات الترقيم الاعتيادية للجمل
  if (/[.،؛!؟?]$/.test(trimmed)) return false;

  // 1. عناوين تبدأ بصيغ ترتيبية أو محاور واضحة مع نقطتين
  if (
    /^(?:أولاً|أولا|ثانياً|ثانيا|ثالثاً|ثالثا|رابعاً|رابعا|خامساً|خامسا|سادساً|سادسا|ختاماً|ختاما|مقدمة|خاتمة|المحور\s+[^\n:]+|الفصل\s+[^\n:]+)\s*[:：\-–]/.test(
      trimmed
    )
  ) {
    return true;
  }

  // 2. سطر قصير ينتهي بنقطتين رئيسيتين (مثل: "مرتكزات العمران الأخلاقي:")
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (/[:：]$/.test(trimmed) && words.length >= 2 && words.length <= 10 && trimmed.length <= 68) {
    return true;
  }

  // 3. عنوان فرعي مستقل مختصر يسبق فقرة أخرى بدون فواصل أو روابط
  if (
    hasFollowingContent &&
    words.length >= 2 &&
    words.length <= 8 &&
    trimmed.length <= 54 &&
    !/[،,;()«»"“”]/.test(trimmed)
  ) {
    return true;
  }

  return false;
}

function parseMarkdownAndPlainChunk(chunk: string, idPrefix: string): EditorialBlock[] {
  const cleanChunk = chunk.trim();
  if (!cleanChunk) return [];

  const lines = cleanChunk.split('\n');
  const rawTokens: Array<
    | { type: 'divider' }
    | { type: 'heading'; level: 1 | 2 | 3; text: string }
    | { type: 'quote'; text: string }
    | { type: 'list'; items: string[] }
    | { type: 'paragraph'; text: string }
  > = [];

  let paragraphBuf: string[] = [];
  let quoteBuf: string[] = [];
  let listBuf: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = paragraphBuf.join('\n').trim();
    paragraphBuf = [];
    if (!joined) return;
    rawTokens.push({ type: 'paragraph', text: joined });
  };

  const flushQuote = () => {
    if (quoteBuf.length === 0) return;
    const joined = quoteBuf.join('\n').trim();
    quoteBuf = [];
    if (!joined) return;
    rawTokens.push({ type: 'quote', text: joined });
  };

  const flushList = () => {
    if (listBuf.length === 0) return;
    rawTokens.push({ type: 'list', items: [...listBuf] });
    listBuf = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushQuote();
      flushList();
      continue;
    }

    if (/^(?:[-*_—]{3,})$/.test(line)) {
      flushParagraph();
      flushQuote();
      flushList();
      rawTokens.push({ type: 'divider' });
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushQuote();
      flushList();
      rawTokens.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2].trim(),
      });
      continue;
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      const qLine = quoteMatch[1].trim();
      if (qLine) {
        quoteBuf.push(qLine);
      }
      continue;
    }

    const bulletMatch = line.match(/^(?:•|-|\*|\d+[.)-])\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      flushQuote();
      const itemText = bulletMatch[1].trim();
      if (itemText) {
        listBuf.push(itemText);
      }
      continue;
    }

    flushQuote();
    flushList();
    paragraphBuf.push(line);
  }

  flushParagraph();
  flushQuote();
  flushList();

  return rawTokens.map((tok, idx): EditorialBlock => {
    const id = `${idPrefix}-${idx}`;
    if (tok.type === 'divider') {
      return { id, kind: 'divider', text: '' };
    }
    if (tok.type === 'heading') {
      return { id, kind: 'heading', level: tok.level, text: tok.text };
    }
    if (tok.type === 'quote') {
      const stripped = extractStandaloneQuotedText(tok.text);
      return { id, kind: 'quote', text: stripped || tok.text };
    }
    if (tok.type === 'list') {
      return { id, kind: 'list', text: tok.items.join('\n'), items: tok.items };
    }

    const quotedInner = extractStandaloneQuotedText(tok.text);
    if (quotedInner) {
      return { id, kind: 'quote', text: quotedInner };
    }

    const hasFollowingContent = idx < rawTokens.length - 1;
    if (isStandaloneArabicSubheading(tok.text, hasFollowingContent)) {
      return {
        id,
        kind: 'heading',
        level: 2,
        text: tok.text.replace(/[:：]$/, '').trim(),
      };
    }

    return { id, kind: 'paragraph', text: tok.text };
  });
}

function splitTaggedQuotesAndParsePlain(text: string, idPrefix: string): EditorialBlock[] {
  const normalized = unescapeText(text);
  if (!normalized) return [];

  const blocks: EditorialBlock[] = [];
  const quoteTagRegex = /\[quote\]([\s\S]*?)\[\/quote\]/gi;
  let lastIndex = 0;
  let seq = 0;

  for (const match of normalized.matchAll(quoteTagRegex)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      const before = normalized.slice(lastIndex, matchIndex);
      blocks.push(...parseMarkdownAndPlainChunk(before, `${idPrefix}-pre-${seq++}`));
    }
    const rawInner = unescapeText(match[1] || '');
    if (rawInner) {
      const cleanedQuote = extractStandaloneQuotedText(rawInner) || rawInner;
      blocks.push({
        id: `${idPrefix}-qtag-${seq++}`,
        kind: 'quote',
        text: cleanedQuote,
      });
    }
    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < normalized.length) {
    const tail = normalized.slice(lastIndex);
    blocks.push(...parseMarkdownAndPlainChunk(tail, `${idPrefix}-tail-${seq++}`));
  }

  return blocks;
}

function mapRawBlock(block: any, index: number): EditorialBlock | null {
  if (!block) return null;

  if (typeof block === 'string') {
    const cleaned = unescapeText(block);
    if (!cleaned) return null;
    return { id: `p-${index}`, kind: 'paragraph', text: cleaned };
  }

  if (typeof block !== 'object') return null;

  const rawKind = String(block.kind || block.type || 'paragraph').toLowerCase();

  if (rawKind === 'divider' || rawKind === 'hr') {
    return { id: block.id || `div-${index}`, kind: 'divider', text: '' };
  }

  if (rawKind === 'list' || rawKind === 'ul' || rawKind === 'ol' || rawKind === 'bullet') {
    const rawItems = Array.isArray(block.items)
      ? block.items
      : typeof block.text === 'string'
        ? unescapeText(block.text).split('\n')
        : [];
    const items = rawItems
      .map((item: any) => unescapeText(typeof item === 'string' ? item : String(item?.text ?? item ?? '')))
      .filter(Boolean);
    if (items.length === 0) return null;
    return {
      id: block.id || `list-${index}`,
      kind: 'list',
      text: items.join('\n'),
      items,
    };
  }

  const rawText =
    typeof block.text === 'string'
      ? block.text
      : typeof block.content === 'string'
        ? block.content
        : typeof block.body === 'string'
          ? block.body
          : typeof block.value === 'string'
            ? block.value
            : '';

  const cleaned = unescapeText(rawText);
  if (!cleaned) return null;

  let kind: EditorialBlockKind = 'paragraph';
  let level: 1 | 2 | 3 | undefined = undefined;
  if (rawKind === 'heading' || rawKind === 'h1' || rawKind === 'h2' || rawKind === 'h3' || rawKind === 'title' || rawKind === 'subtitle') {
    kind = 'heading';
    level = rawKind === 'h1' ? 1 : rawKind === 'h3' ? 3 : 2;
  } else if (rawKind === 'quote' || rawKind === 'blockquote') {
    kind = 'quote';
  }

  return {
    id: block.id || `blk-${index}`,
    kind,
    level,
    text: cleaned,
  };
}

function extractFallbackFromCorruptedEditorialJson(raw: string): EditorialBlock[] {
  const blocks: EditorialBlock[] = [];
  const textMatches = raw.matchAll(/"text"\s*:\s*"((?:\\.|[^"\\])*)"/g);
  let idx = 0;

  for (const match of textMatches) {
    const extracted = unescapeText(match[1] || '');
    if (extracted) {
      blocks.push(...splitTaggedQuotesAndParsePlain(extracted, `fallback-${idx++}`));
    }
  }

  if (blocks.length > 0) {
    return blocks;
  }

  const stripped = unescapeText(
    raw
      .replace(/"format"\s*:\s*"al_editorial_v1"/g, '')
      .replace(/"blocks"\s*:\s*\[/g, '')
      .replace(/"id"\s*:\s*"[^"]*"/g, '')
      .replace(/"kind"\s*:\s*"[^"]*"/g, '')
      .replace(/"text"\s*:\s*"/g, '')
      .replace(/[{}[\]]+/g, ' ')
      .replace(/\s*,\s*/g, '\n')
  );

  return splitTaggedQuotesAndParsePlain(stripped, 'clean');
}

function expandEditorialBlocks(blocks: EditorialBlock[]): EditorialBlock[] {
  const result: EditorialBlock[] = [];
  let seq = 0;

  for (const blk of blocks) {
    if (blk.kind === 'paragraph') {
      const sub = splitTaggedQuotesAndParsePlain(blk.text, blk.id || `p-${seq++}`);
      result.push(...sub);
    } else if (blk.kind === 'quote') {
      const inner = extractStandaloneQuotedText(blk.text) || blk.text;
      result.push({ ...blk, text: inner });
    } else {
      result.push(blk);
    }
  }

  return result;
}

/**
 * تحليل محتوى المقال سواء أكان JSON بصيغة al_editorial_v1 أو مصفوفة blocks أو نصاً عادياً أو Markdown
 */
export function parseEditorialContent(rawContent?: unknown): EditorialBlock[] {
  if (rawContent == null) return [];

  if (typeof rawContent === 'object') {
    const obj = rawContent as any;
    const rawArr = Array.isArray(obj) ? obj : Array.isArray(obj.blocks) ? obj.blocks : null;
    if (rawArr) {
      const mapped = rawArr.map(mapRawBlock).filter(Boolean) as EditorialBlock[];
      return expandEditorialBlocks(mapped);
    }
    if (typeof obj.text === 'string') {
      return parseEditorialContent(obj.text);
    }
    return [];
  }

  const str = String(rawContent).trim();
  if (!str) return [];

  const parsed = tryParseJsonRecursive(str);
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as any;
    const rawArr = Array.isArray(obj) ? obj : Array.isArray(obj.blocks) ? obj.blocks : null;
    if (rawArr) {
      const mapped = rawArr.map(mapRawBlock).filter(Boolean) as EditorialBlock[];
      if (mapped.length > 0) {
        return expandEditorialBlocks(mapped);
      }
    }
    if (typeof obj.text === 'string') {
      return parseEditorialContent(obj.text);
    }
  }

  // احتياطي في حال كان نص JSON مقصوصاً أو غير صالح تركيبياً
  if (
    str.includes('"al_editorial_v1"') ||
    str.includes('"blocks"') ||
    str.includes('"legacy-p-') ||
    (str.includes('"kind"') && str.includes('"text"'))
  ) {
    const fallback = extractFallbackFromCorruptedEditorialJson(str);
    if (fallback.length > 0) return fallback;
  }

  return splitTaggedQuotesAndParsePlain(str, 'plain');
}

/**
 * استخراج نص نظيف قابل للتحرير (لشاشة التعديل في لوحة الإدارة والملخصات)
 */
export function extractPlainTextFromEditorial(
  rawContent?: unknown,
  options?: { preserveMarkup?: boolean }
): string {
  const preserveMarkup = Boolean(options?.preserveMarkup);
  const blocks = parseEditorialContent(rawContent);
  return blocks
    .map((b) => {
      if (b.kind === 'divider') return '---';
      if (b.kind === 'heading' && preserveMarkup) {
        const prefix = '#'.repeat(b.level || 2);
        return `${prefix} ${b.text}`;
      }
      if (b.kind === 'quote' && preserveMarkup) {
        return b.text
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
      }
      if (b.kind === 'list' && b.items && b.items.length > 0) {
        return b.items.map((item) => `• ${item}`).join('\n');
      }
      return b.text;
    })
    .filter(Boolean)
    .join('\n\n');
}

/**
 * تنظيف الموجز أو المقدمة من أي رموز هروب أو JSON عالق دون إعادة تفكيك الفقرة
 */
export function normalizePlainExcerpt(rawExcerpt?: unknown): string {
  if (!rawExcerpt) return '';
  if (typeof rawExcerpt === 'string') {
    const trimmed = rawExcerpt.trim();
    if (!trimmed) return '';
    if (
      trimmed.startsWith('{') ||
      trimmed.startsWith('[') ||
      trimmed.includes('"al_editorial_v1"') ||
      trimmed.includes('"blocks"')
    ) {
      return extractPlainTextFromEditorial(rawExcerpt);
    }
    return unescapeText(trimmed);
  }
  return extractPlainTextFromEditorial(rawExcerpt);
}

/**
 * حساب وقت القراءة الفعلي المقدر للمقال بناءً على عدد الكلمات في المحتوى والموجز
 */
export function estimateEditorialReadingMinutes(
  rawContent?: unknown,
  rawExcerpt?: unknown
): ReadingTimeEstimate {
  const blocksText = extractPlainTextFromEditorial(rawContent);
  const excerptText = normalizePlainExcerpt(rawExcerpt);
  const combined = `${excerptText} ${blocksText}`
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[>#•\-*_]/g, ' ')
    .trim();

  const words = combined ? combined.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const minutes = Math.max(1, Math.ceil(wordCount / 180));

  let label = 'دقيقة واحدة للقراءة';
  if (minutes === 2) {
    label = 'دقيقتان للقراءة';
  } else if (minutes >= 3 && minutes <= 10) {
    label = `${minutes.toLocaleString('ar-SA')} دقائق للقراءة`;
  } else if (minutes > 10) {
    label = `${minutes.toLocaleString('ar-SA')} دقيقة للقراءة`;
  }

  return { wordCount, minutes, label };
}

export function isSafeMediaUrl(url?: string | null): boolean {
  const val = (url || '').trim();
  if (!val) return false;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(val)) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeEmbedUrl(url?: string | null): string | null {
  const raw = (url || '').trim();
  if (!raw) return null;
  const match = raw.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/i
  );
  return match?.[1] ? `https://www.youtube.com/embed/${match[1]}` : null;
}

export function extractVimeoEmbedUrl(url?: string | null): string | null {
  const raw = (url || '').trim();
  if (!raw) return null;
  const match = raw.match(/vimeo\.com\/(?:video\/)?(\d{5,12})/i);
  return match?.[1] ? `https://player.vimeo.com/video/${match[1]}` : null;
}

export function getEditorialSectionMeta(article: { type?: string; category?: string }): {
  key: string;
  label: string;
} {
  const t = String(article?.type || '').toLowerCase();
  if (t === 'video' || t === 'livestream') return { key: 'videos', label: 'فيديو' };
  if (t === 'podcast') return { key: 'podcasts', label: 'بودكاست' };
  if (t === 'infographic') return { key: 'infographics', label: 'إنفوجرافيك' };
  return { key: 'articles', label: article?.category || 'كتابات' };
}

export function normalizeEditorialHashtags(input: unknown): string[] {
  if (!input) return [];
  const rawList: string[] = Array.isArray(input)
    ? input.map((v) => String(v ?? ''))
    : typeof input === 'string'
      ? input.split(/[\n,،]+/)
      : [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of rawList) {
    const cleaned = item.trim().replace(/^#+/, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function resolveArticleCoverImage(article: {
  thumbnail_url?: string;
  image_url?: string;
  media_url?: string;
}): string {
  const img = (article?.image_url || '').trim();
  if (img && img !== '/logo-reform.svg') {
    const ytImgMatch = img.match(/^https?:\/\/img\.youtube\.com\/vi\/([^/?#]+)\/(hqdefault|sddefault|default)\.jpg/i);
    if (ytImgMatch?.[1]) {
      return `https://img.youtube.com/vi/${ytImgMatch[1]}/maxresdefault.jpg`;
    }
    return img;
  }
  const thumb = (article?.thumbnail_url || '').trim();
  if (thumb && thumb !== '/logo-reform.svg') {
    const ytThumbMatch = thumb.match(/^https?:\/\/img\.youtube\.com\/vi\/([^/?#]+)\/(hqdefault|sddefault|default)\.jpg/i);
    if (ytThumbMatch?.[1]) {
      return `https://img.youtube.com/vi/${ytThumbMatch[1]}/maxresdefault.jpg`;
    }
    return thumb;
  }
  const media = (article?.media_url || '').trim();
  const ytMatch = media.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/i
  );
  if (ytMatch?.[1]) {
    return `https://img.youtube.com/vi/${ytMatch[1]}/maxresdefault.jpg`;
  }
  return '';
}
