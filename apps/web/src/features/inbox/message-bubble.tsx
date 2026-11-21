import { PREVIEWABLE_ATTACHMENT_KINDS } from '@repix/contracts';
import type { MessageAttachmentDto, MessageDeliveryStatus, MessageDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import {
  CheckIcon,
  CheckReadIcon,
  ClockCircleIcon,
  DangerCircleIcon,
  GalleryIcon,
  RestartIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { UserAvatar } from '@/components/ui/avatar';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { attachmentMeta } from './attachment-meta';
import { formatMessageTime } from './inbox-format';

const DELIVERY: Record<MessageDeliveryStatus, { labelKey: MessageKey; icon: typeof CheckIcon }> = {
  pending: { labelKey: 'deliveryPending', icon: ClockCircleIcon },
  sent: { labelKey: 'deliverySent', icon: CheckIcon },
  delivered: { labelKey: 'deliveryDelivered', icon: CheckReadIcon },
  read: { labelKey: 'deliveryRead', icon: CheckReadIcon },
  failed: { labelKey: 'deliveryFailed', icon: DangerCircleIcon },
};

function ImagePreview({
  src,
  sticker,
  onLoad,
}: {
  src: string;
  sticker: boolean;
  onLoad: () => void;
}): ReactElement {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <GalleryIcon aria-hidden="true" className="size-4 shrink-0" />
        <span>{t('attachmentUnavailable')}</span>
      </span>
    );
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label={t('attachmentOpen')}
      className="block overflow-hidden rounded-sm"
    >
      <img
        src={src}
        alt={t(sticker ? 'attachmentSticker' : 'attachmentImage')}
        loading="lazy"
        onLoad={onLoad}
        onError={() => setFailed(true)}
        className={cn('object-contain', sticker ? 'size-32' : 'max-h-72 w-full max-w-72')}
      />
    </a>
  );
}

function Attachment({
  attachment,
  src,
  onMediaLoad,
}: {
  attachment: MessageAttachmentDto;
  src: string;
  onMediaLoad: () => void;
}): ReactElement {
  const { t } = useLocale();
  if (PREVIEWABLE_ATTACHMENT_KINDS.some((kind) => kind === attachment.kind)) {
    return <ImagePreview src={src} sticker={attachment.kind === 'sticker'} onLoad={onMediaLoad} />;
  }
  const meta = attachmentMeta(attachment.kind);
  const Icon = meta.icon;
  return (
    <span className="flex items-center gap-2 text-sm font-medium">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span>{t(meta.labelKey)}</span>
    </span>
  );
}

export function MessageBubble({
  message,
  attachmentUrl,
  onMediaLoad,
  retrying,
  onRetry,
}: {
  message: MessageDto;
  attachmentUrl: (index: number) => string;
  /** Images grow the thread after layout; the thread uses this to stay pinned to the bottom. */
  onMediaLoad: () => void;
  retrying: boolean;
  onRetry: () => void;
}): ReactElement {
  const { locale, t } = useLocale();
  const outbound = message.direction === 'outbound';
  const delivery = message.deliveryStatus ? DELIVERY[message.deliveryStatus] : null;
  const DeliveryIcon = delivery?.icon;
  const failed = message.deliveryStatus === 'failed';
  const sender =
    message.source === 'agent'
      ? message.sentByName
      : message.source === 'ai'
        ? t('inboxSentByAi')
        : message.source === 'external'
          ? t('inboxSentOutside')
          : null;

  return (
    <li className={cn('flex flex-col gap-1', outbound ? 'items-end' : 'items-start')}>
      {outbound && sender ? (
        <span className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          {message.source === 'agent' && message.sentByName ? (
            <UserAvatar
              fullName={message.sentByName}
              avatarUrl={message.sentByAvatarUrl}
              size="sm"
              className="size-5 text-[0.625rem]"
            />
          ) : message.source === 'ai' ? (
            <StarsMinimalisticIcon aria-hidden="true" className="size-3.5 text-primary" />
          ) : null}
          <span>{sender}</span>
        </span>
      ) : null}
      <div
        className={cn(
          'max-w-[85%] space-y-1.5 rounded-md px-3.5 py-2.5 text-sm sm:max-w-[70%]',
          outbound
            ? 'bg-secondary text-secondary-foreground'
            : 'border border-border/70 bg-background text-foreground',
          failed && 'border border-error/60',
        )}
      >
        {message.attachments.map((attachment, index) => (
          <Attachment
            key={`${attachment.kind}-${String(index)}`}
            attachment={attachment}
            src={attachmentUrl(index)}
            onMediaLoad={onMediaLoad}
          />
        ))}
        {message.text ? (
          <p className="break-words whitespace-pre-wrap" dir="auto">
            {message.text}
          </p>
        ) : message.type === 'unsupported' ? (
          <p className="text-muted-foreground italic">{t('messageUnsupported')}</p>
        ) : null}
      </div>
      <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <time dateTime={message.occurredAt} className="tabular-nums">
          {formatMessageTime(message.occurredAt, locale)}
        </time>
        {delivery && DeliveryIcon ? (
          <span className={cn('inline-flex items-center gap-1', failed && 'text-foreground')}>
            <DeliveryIcon
              aria-hidden="true"
              className={cn(
                'size-3.5',
                failed && 'text-error',
                message.deliveryStatus === 'read' && 'text-primary',
              )}
            />
            <span>{t(delivery.labelKey)}</span>
          </span>
        ) : null}
        {failed && message.source === 'agent' ? (
          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="repix-press inline-flex items-center gap-1 rounded-2xs font-semibold text-primary hover:underline disabled:opacity-50"
          >
            {retrying ? <Spinner /> : <RestartIcon aria-hidden="true" className="size-3.5" />}
            <span>{t('inboxRetrySend')}</span>
          </button>
        ) : null}
      </div>
    </li>
  );
}
