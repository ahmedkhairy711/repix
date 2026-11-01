import {
  DocumentIcon,
  GalleryIcon,
  MicrophoneIcon,
  PaperclipIcon,
  VideocameraIcon,
} from '@/components/ui/icons';
import type { MessageKey } from '@/lib/i18n/messages';

export interface AttachmentMeta {
  labelKey: MessageKey;
  icon: typeof PaperclipIcon;
}

const ATTACHMENTS: Record<string, AttachmentMeta> = {
  image: { labelKey: 'attachmentImage', icon: GalleryIcon },
  sticker: { labelKey: 'attachmentSticker', icon: GalleryIcon },
  video: { labelKey: 'attachmentVideo', icon: VideocameraIcon },
  audio: { labelKey: 'attachmentAudio', icon: MicrophoneIcon },
  document: { labelKey: 'attachmentDocument', icon: DocumentIcon },
};

const FALLBACK: AttachmentMeta = { labelKey: 'attachmentOther', icon: PaperclipIcon };

/** Icon and label for an attachment kind, shared by the thread and the conversation list. */
export function attachmentMeta(kind: string | null | undefined): AttachmentMeta {
  return (kind ? ATTACHMENTS[kind] : undefined) ?? FALLBACK;
}
