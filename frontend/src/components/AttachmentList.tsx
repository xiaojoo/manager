import { useEffect, useState } from 'react';
import { App, Button, Modal } from 'antd';
import {
  DownloadOutlined,
  FileImageOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { attachmentApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { AttachmentResponse } from '../api/types';
import { formatFileSize, isImageAttachment } from './AttachmentPicker';
import ImageViewer from './ImageViewer';

interface Props {
  attachments: AttachmentResponse[];
  compact?: boolean;
  emptyText?: string;
}

interface PreviewState {
  attachment: AttachmentResponse;
  url: string;
  mode: 'image' | 'frame';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AttachmentList({ attachments, compact, emptyText }: Props) {
  const { message } = App.useApp();
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const downloadAttachment = async (attachment: AttachmentResponse) => {
    setBusyId(attachment.id);
    try {
      const result = await attachmentApi.content(attachment.id);
      triggerDownload(result.blob, result.filename || attachment.originalName);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setBusyId(null);
    }
  };

  const openAttachment = async (attachment: AttachmentResponse) => {
    const image = isImageAttachment(attachment.originalName, attachment.contentType);
    const textLike = attachment.contentType.startsWith('text/');
    const pdf = attachment.contentType === 'application/pdf';
    if (!image && !textLike && !pdf) {
      await downloadAttachment(attachment);
      return;
    }
    setBusyId(attachment.id);
    try {
      const result = await attachmentApi.content(attachment.id);
      const url = URL.createObjectURL(result.blob);
      setPreview({ attachment, url, mode: image ? 'image' : 'frame' });
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setBusyId(null);
    }
  };

  if (attachments.length === 0) {
    return emptyText ? <div className="muted" style={{ fontSize: 12 }}>{emptyText}</div> : null;
  }

  return (
    <>
      <div className={`attachment-list${compact ? ' compact' : ''}`}>
        {attachments.map((attachment) => {
          const image = isImageAttachment(attachment.originalName, attachment.contentType);
          return (
            <div className="attachment-row" key={attachment.id}>
              <span className="attachment-row-icon">
                {image ? <FileImageOutlined /> : <FileTextOutlined />}
              </span>
              <button
                type="button"
                className="attachment-row-name"
                title={attachment.originalName}
                onClick={() => void openAttachment(attachment)}
              >
                {attachment.originalName}
              </button>
              <span className="attachment-row-size">{formatFileSize(attachment.sizeBytes)}</span>
              <button
                type="button"
                className="attachment-row-download"
                aria-label={`下载 ${attachment.originalName}`}
                disabled={busyId === attachment.id}
                onClick={() => void downloadAttachment(attachment)}
              >
                <DownloadOutlined />
              </button>
            </div>
          );
        })}
      </div>
      {preview?.mode === 'image' && (
        <ImageViewer
          open
          src={preview.url}
          title={preview.attachment.originalName}
          onClose={() => setPreview(null)}
          onDownload={() => void downloadAttachment(preview.attachment)}
        />
      )}
      <Modal
        open={preview?.mode === 'frame'}
        title={preview?.attachment.originalName}
        onCancel={() => setPreview(null)}
        footer={preview ? [
          <Button key="download" icon={<DownloadOutlined />} onClick={() => void downloadAttachment(preview.attachment)}>
            下载
          </Button>,
        ] : null}
        width={860}
        destroyOnHidden
      >
        {preview?.mode === 'frame' ? (
          <iframe className="attachment-preview-frame" title={preview.attachment.originalName} src={preview.url} />
        ) : null}
      </Modal>
    </>
  );
}