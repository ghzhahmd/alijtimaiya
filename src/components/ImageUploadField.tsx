/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مكون اختيار ورفع الصور المتجاوب للهواتف والحواسيب مع السحب والإفلات وشريط التقدم - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import { Upload, X, CheckCircle2, Loader2, Camera } from 'lucide-react';
import { dbPhase2 } from '../services/db_phase2';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  UploadProgressInfo,
  validateMediaFileSelection,
} from '../utils/mediaProcessing';
import { MediaUploadProgressBar } from './MediaUploadProgressBar';

interface ImageUploadFieldProps {
  label?: string;
  value?: string;
  onChange: (url: string) => void;
  helperText?: string;
  required?: boolean;
  className?: string;
  strictCloudUpload?: boolean;
  allowCameraCapture?: boolean;
  maxSizeBytes?: number;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label = 'صورة مرفقة (اختياري)',
  value,
  onChange,
  helperText = 'اسحب الصورة وأفلتها هنا أو اختر من الهاتف/الجهاز (JPG, PNG, WebP, SVG) بحد أقصى 5MB.',
  required = false,
  className = '',
  strictCloudUpload = false,
  allowCameraCapture = false,
  maxSizeBytes = 5 * 1024 * 1024,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processSelectedFile = async (file: File) => {
    setError(null);

    const check = validateMediaFileSelection(file, {
      expectedKind: 'image',
      maxBytes: maxSizeBytes || DEFAULT_MAX_FILE_SIZE_BYTES,
    });
    if (!check.isValid) {
      setError(check.error || 'يرجى اختيار ملف صورة صالح.');
      return;
    }

    setUploading(true);
    setUploadProgress({
      percent: 2,
      loadedBytes: 0,
      totalBytes: file.size,
      stage: 'preparing',
      label: 'جاري تجهيز الصورة للرفع...',
    });

    try {
      const res = await dbPhase2.uploadMediaFile(file, {
        requireCloud: strictCloudUpload,
        preservePngTransparency: true,
        onProgress: (info) => setUploadProgress(info),
      });
      const uploadedUrl = String(res.url || '').trim();
      if (!res.success || !uploadedUrl || uploadedUrl.startsWith('blob:')) {
        setError(res.message || 'فشل رفع الصورة إلى التخزين السحابي، يرجى المحاولة مرة أخرى.');
      } else if (strictCloudUpload && uploadedUrl.startsWith('data:')) {
        setError('تعذر تأكيد الرفع السحابي للصورة؛ لم يتم اعتماد رابط محلي مؤقت.');
      } else {
        onChange(uploadedUrl);
      }
    } catch (err: any) {
      setError(err?.message || 'تعذر معالجة ورفع الصورة.');
    } finally {
      setUploading(false);
      window.setTimeout(() => setUploadProgress(null), 1600);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processSelectedFile(file);
    }
  };

  const handleRemove = () => {
    onChange('');
    setError(null);
    setUploadProgress(null);
  };

  return (
    <div
      className={`space-y-1.5 ${className}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!uploading) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {label && (
        <label className="block text-xs font-bold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {error && (
        <p className="text-[11px] text-rose-600 font-bold bg-rose-50 p-2 rounded-xl border border-rose-200">
          {error}
        </p>
      )}

      <MediaUploadProgressBar progress={uploadProgress} />

      {value ? (
        <div
          className={`relative group p-2.5 bg-slate-50 border rounded-2xl flex flex-wrap items-center justify-between gap-3 transition ${
            isDragging ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50/40' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-300 relative">
              <img
                src={value}
                alt="معاينة الصورة"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo-alijtimaiah.png';
                }}
              />
            </div>
            <div className="min-w-0 text-right">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>تم إرفاق الصورة بنجاح</span>
              </span>
              <p className="text-[10px] text-slate-400 truncate max-w-xs font-mono mt-0.5">
                {value.startsWith('data:') ? 'صورة مرفوعة (محلية)' : value}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <label className="min-h-[36px] inline-flex items-center px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer">
              <span>{uploading ? 'جاري الرفع...' : 'تغيير'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-1.5 text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer disabled:opacity-50"
              title="إزالة الصورة"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`p-4 border-2 border-dashed rounded-2xl transition text-center space-y-3 ${
            isDragging
              ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-200'
              : 'border-slate-200 hover:border-blue-400 bg-slate-50/70'
          }`}
        >
          {uploading ? (
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-blue-700 py-3">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري رفع ومعالجة الصورة سحابياً...</span>
            </div>
          ) : (
            <>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <Upload className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {isDragging ? 'أفلت الصورة هنا للرفع الفوري' : 'اسحب الصورة هنا أو اختر من الهاتف / الجهاز'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>اختيار من الاستوديو / الملفات</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
                {allowCameraCapture && (
                  <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-700 text-xs font-bold cursor-pointer transition">
                    <Camera className="w-3.5 h-3.5 text-blue-600" />
                    <span>التقاط بالكاميرا</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFileChange}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              <p className="text-[10px] text-slate-400">{helperText}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
