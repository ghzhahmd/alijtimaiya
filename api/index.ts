// ضبط بيئة التشغيل لـ Vercel لمنع أي تهيئة غير ضرورية لسيرفر التطوير
process.env.VERCEL = process.env.VERCEL || '1';

import type { Request, Response } from 'express';
import app from '../server.js';

export const config = {
  supportsResponseStreaming: true,
};

export default async function handler(req: Request, res: Response) {
  // ضبط الرابط إذا أعيد توجيهه من قبل محرك Vercel
  if (req.url && !req.url.startsWith('/api')) {
    req.url = '/api' + (req.url.startsWith('/') ? req.url : '/' + req.url);
  }

  // في بيئة Vercel Serverless، يجب انتظار انتهاء كتابة الاستجابة في Express عبر Promise
  // لتفادي إغلاق الدالة السحابية مبكراً والتسبب في خطأ 500 FUNCTION_INVOCATION_FAILED
  return new Promise((resolve) => {
    res.on('finish', () => resolve(undefined));
    res.on('close', () => resolve(undefined));
    app(req, res, (err: any) => {
      if (err) {
        console.error('[Vercel Serverless Handler Error]:', err);
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            error: 'خطأ داخلي في استجابة الخادم السحابي',
            details: err?.message || String(err),
          });
        }
      }
      resolve(undefined);
    });
  });
}

