import { useEffect, useRef, useState } from 'react';
import { App, Button, Modal, Upload as AntUpload } from 'antd';
import { DeleteOutlined, EyeOutlined, FileImageOutlined, FileTextOutlined, UploadOutlined } from '@ant-design/icons';
import ImageViewer from './ImageViewer';

const MAX_FILES = 10;
const MAX_SIZE_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf',
]);
const ACCEPT = Array.from(ALLOWED_EXTENSIONS).map((ext) => `.${ext}`).join(',');
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']);
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv']);
const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/csv': 'csv',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
};

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  hint?: string;
}

interface LocalPreview {
  file: File;
  url: string;
  mode: 'image' | 'frame';
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageAttachment(name: string, contentType?: string): boolean {
  return (contentType?.startsWith('image/') ?? false) || IMAGE_EXTENSIONS.has(fileExtension(name));
}

function getPreviewMode(file: File): LocalPreview['mode'] | null {
  if (isImageAttachment(file.name, file.type)) return 'image';
  const ext = fileExtension(file.name);
  if (ext === 'pdf' || file.type === 'application/pdf') return 'frame';
  if (TEXT_EXTENSIONS.has(ext) || file.type.startsWith('text/')) return 'frame';
  return null;
}

function createPreviewUrl(file: File, mode: LocalPreview['mode']): string {
  if (mode === 'image') return URL.createObjectURL(file);
  const ext = fileExtension(file.name);
  const isPdf = ext === 'pdf' || file.type === 'application/pdf';
  return URL.createObjectURL(new Blob([file], { type: isPdf ? 'application/pdf' : 'text/plain;charset=utf-8' }));
}

function pasteStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function normalizePastedFile(file: File, takenNames: Set<string>, stamp: string): File {
  const rawName = file.name?.trim() ?? '';
  const ext = fileExtension(rawName) || MIME_EXTENSIONS[file.type.toLowerCase()] || '';
  const genericName = !rawName || /^(image|blob)(\.[a-z0-9]+)?$/i.test(rawName);
  if (!genericName && ALLOWED_EXTENSIONS.has(ext)) return file;
  const base = file.type.startsWith('image/') ? `粘贴图片-${stamp}` : `粘贴文件-${stamp}`;
  let name = `${base}.${ext || 'bin'}`;
  let seq = 2;
  while (takenNames.has(name)) {
    name = `${base}-${seq}.${ext || 'bin'}`;
    seq += 1;
  }
  takenNames.add(name);
  return new File([file], name, { type: file.type || 'application/octet-stream', lastModified: Date.now() });
}

function extractClipboardFiles(clipboard: DataTransfer): File[] {
  if (clipboard.files?.length) return Array.from(clipboard.files);
  return Array.from(clipboard.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

function triggerBlobDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function AttachmentPicker({ files, onChange, disabled, hint }: Props) {
  const { message } = App.useApp();
  // 一次多选或连续粘贴时同步累积当前文件，避免后一个覆盖前一个
  const filesRef = useRef(files);
  filesRef.current = files;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [preview, setPreview] = useState<LocalPreview | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const addFile = (file: File, warningName?: string): boolean => {
    const current = filesRef.current;
    const ext = fileExtension(file.name);
    const displayName = warningName || file.name;
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      message.warning(`「${displayName}」格式不支持，请上传图片或常用文档`);
      return false;
    }
    if (file.size > MAX_SIZE_BYTES) {
      message.warning(`「${displayName}」超过 20MB，请压缩后重新选择`);
      return false;
    }
    if (current.length >= MAX_FILES) {
      message.warning(`最多上传 ${MAX_FILES} 个附件`);
      return false;
    }
    const duplicated = current.some(
      (item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified,
    );
    if (duplicated) {
      return false;
    }
    const next = [...current, file];
    filesRef.current = next;
    onChangeRef.current(next);
    return true;
  };

  const beforeUpload = (file: File) => {
    addFile(file);
    return AntUpload.LIST_IGNORE;
  };

  const addPastedFiles = (rawFiles: File[]) => {
    const stamp = pasteStamp(new Date());
    for (const rawFile of rawFiles) {
      const takenNames = new Set(filesRef.current.map((file) => file.name));
      const file = normalizePastedFile(rawFile, takenNames, stamp);
      addFile(file, rawFile.name || '粘贴的内容');
    }
  };

  useEffect(() => {
    if (disabled) return undefined;
    const handlePaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const pastedFiles = extractClipboardFiles(clipboard);
      if (pastedFiles.length === 0) return;
      const target = event.target as HTMLElement | null;
      const editable = !!target?.closest('input, textarea, [contenteditable="true"]');
      const hasText = Array.from(clipboard.types ?? []).some((type) => type === 'text/plain' || type === 'text/html');
      if (editable && hasText) return;
      event.preventDefault();
      addPastedFiles(pastedFiles);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [disabled]);

  const openPreview = (file: File) => {
    const mode = getPreviewMode(file);
    if (!mode) {
      message.info('该格式暂不支持在线预览，提交后可下载查看');
      return;
    }
    setPreview({ file, url: createPreviewUrl(file, mode), mode });
  };

  return (
    <>
      <div className={`attachment-picker${disabled ? ' disabled' : ''}`}>
        <div className="attachment-picker-head">
          <AntUpload
            accept={ACCEPT}
            multiple
            showUploadList={false}
            fileList={[]}
            beforeUpload={beforeUpload}
            disabled={disabled}
          >
            <Button icon={<UploadOutlined />} disabled={disabled} size="small">
              选择文件
            </Button>
          </AntUpload>
          <span className="attachment-picker-hint">
            {hint ?? '支持点击选择或按 Ctrl+V 粘贴图片/文件，图片/PDF/TXT 可预览，单个不超过 20MB，最多 10 个'}
          </span>
        </div>
        {files.length > 0 && (
          <div className="attachment-picker-list">
            {files.map((file, index) => (
              <div className="attachment-chip" key={`${file.name}-${file.size}-${file.lastModified}-${index}`}>
                <span className="attachment-chip-icon">
                  {isImageAttachment(file.name, file.type) ? <FileImageOutlined /> : <FileTextOutlined />}
                </span>
                <span className="attachment-chip-name" title={file.name}>{file.name}</span>
                <span className="attachment-chip-size">{formatFileSize(file.size)}</span>
                {getPreviewMode(file) && (
                  <button
                    type="button"
                    className="attachment-chip-preview"
                    aria-label={`预览 ${file.name}`}
                    disabled={disabled}
                    onClick={() => openPreview(file)}
                  >
                    <EyeOutlined />
                  </button>
                )}
                <button
                  type="button"
                  className="attachment-chip-remove"
                  aria-label={`移除 ${file.name}`}
                  disabled={disabled}
                  onClick={() => onChange(files.filter((_, i) => i !== index))}
                >
                  <DeleteOutlined />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {preview?.mode === 'image' && (
        <ImageViewer
          open
          src={preview.url}
          title={preview.file.name}
          onClose={() => setPreview(null)}
          onDownload={() => triggerBlobDownload(preview.url, preview.file.name)}
        />
      )}
      <Modal
        open={preview?.mode === 'frame'}
        title={preview?.file.name}
        onCancel={() => setPreview(null)}
        footer={null}
        width={860}
        destroyOnHidden
      >
        {preview?.mode === 'frame' ? (
          <iframe className="attachment-preview-frame" title={preview.file.name} src={preview.url} />
        ) : null}
      </Modal>
    </>
  );
}