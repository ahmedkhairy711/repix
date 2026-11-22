import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { CopyIcon, GlobalIcon } from '@/components/ui/icons';
import { CHROME_EXTENSION_STORE_URL } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

interface ChromeExtensionDownloadCardProps {
  compact?: boolean;
  onCopy?: (value: string) => Promise<void>;
}

const LOCAL_ZIP_PATH = '/downloads/repix-chrome-extension.zip';

export function ChromeExtensionDownloadCard({
  compact = false,
  onCopy,
}: ChromeExtensionDownloadCardProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyExtensionsUrl = async (): Promise<void> => {
    try {
      if (onCopy) {
        await onCopy('chrome://extensions');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText('chrome://extensions');
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (CHROME_EXTENSION_STORE_URL) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/[0.03] p-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-foreground">
            {isAr
              ? 'إضافة Chrome الرسمية (المساعد + مسجّل الأفعال)'
              : 'Official Chrome Extension (Copilot + Action Recorder)'}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {isAr
              ? 'ثبّتها بضغطة واحدة لتسجيل أفعال نظامك أو تشغيل المساعد على أي CRM.'
              : 'Install in 1 click to record CRM actions or run the Copilot on any web app.'}
          </p>
        </div>
        <a
          href={CHROME_EXTENSION_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }))}
        >
          <GlobalIcon aria-hidden="true" className="size-3.5" />
          <span>{isAr ? 'تثبيت من Chrome Web Store' : 'Add to Chrome'}</span>
        </a>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-lg border border-primary/25 bg-primary/[0.03]',
        compact ? 'p-3' : 'p-4',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-xs font-semibold text-foreground">
              {isAr
                ? 'إضافة Chrome (المساعد + مسجّل الأفعال التلقائي)'
                : 'Chrome Extension (Copilot + Zero-Code Action Recorder)'}
            </p>
            <Badge variant="outline">{isAr ? 'نسخة جاهزة .zip' : 'Direct .zip'}</Badge>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {isAr
              ? 'حمّل الإضافة وثبّتها في 30 ثانية لتسجيل أفعال نظام الـ CRM تلقائياً أثناء عملك بدون كود.'
              : 'Download & load in 30 seconds to auto-record CRM API actions while you click—zero coding.'}
          </p>
        </div>

        <a
          href={LOCAL_ZIP_PATH}
          download="repix-chrome-extension.zip"
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'shrink-0')}
        >
          <GlobalIcon aria-hidden="true" className="size-3.5" />
          <span>{isAr ? 'تحميل إضافة Chrome (.zip)' : 'Download Extension (.zip)'}</span>
        </a>
      </div>

      <details className="rounded-md border border-border/80 bg-card/80 px-3 py-2 text-[11px]">
        <summary className="cursor-pointer font-medium text-foreground select-none">
          {isAr
            ? 'طريقة التثبيت في 30 ثانية (3 خطوات بسيطة)'
            : 'How to install in 30 seconds (3 quick steps)'}
        </summary>
        <ol className="mt-2 list-decimal space-y-1.5 ps-4 leading-relaxed text-muted-foreground">
          <li>
            {isAr
              ? 'فك ضغط الملف repix-chrome-extension.zip في مجلد على جهازك.'
              : 'Unzip repix-chrome-extension.zip into a folder on your computer.'}
          </li>
          <li className="flex flex-wrap items-center gap-1.5">
            <span>
              {isAr
                ? 'افتح تبويب جديد في Chrome أو Edge والصق'
                : 'Open a new tab in Chrome/Edge and paste'}
            </span>
            <code dir="ltr" className="rounded-xs bg-muted px-1.5 py-0.5 font-mono text-foreground">
              chrome://extensions
            </code>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onClick={() => void handleCopyExtensionsUrl()}
            >
              <CopyIcon aria-hidden="true" className="size-3" />
              <span>
                {copiedUrl ? (isAr ? 'تم النسخ!' : 'Copied!') : isAr ? 'نسخ الرابط' : 'Copy URL'}
              </span>
            </Button>
            <span>
              {isAr
                ? 'ثم فعّل «وضع المطوّر / Developer mode» أعلى الصفحة.'
                : 'and turn on "Developer mode" at the top-right.'}
            </span>
          </li>
          <li>
            {isAr
              ? 'اضغط «تحميل إضافة غير مضغوطة / Load unpacked» واختر المجلد — ثم افتح نظام الـ CRM واضغط «ابدأ تسجيل أفعال النظام».'
              : 'Click "Load unpacked" and pick the unzipped folder — then open your CRM and click "Start Recording".'}
          </li>
        </ol>
      </details>
    </div>
  );
}
