import { useRef } from 'react';
import { App, Button, Upload as AntUpload } from 'antd';
import { DeleteOutlined, FileImageOutlined, FileTextOutlined, UploadOutlined } from '@ant-design/icons';

const MAX_FILES = 10;
const MAX_SIZE_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf',
]);
const ACCEPT = Array.from(ALLOWED_EXTENSIONS).map((ext) => `.${ext}`).join(',');
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']);

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  hint?: string;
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

export default function AttachmentPicker({ files, onChange, disabled, hint }: Props) {
  const { message } = App.useApp();
  // 一次多选时 AntD 会连续同步调用 beforeUpload，使用 ref 累积本轮已选文件，避免后一个覆盖前一个
  const filesRef = useRef(files);
  filesRef.current = files;

  const beforeUpload = (file: File) => {
    const current = filesRef.current;
    const ext = fileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      message.warning(`「${file.name}」格式不支持，请上传图片或常用文档`);
      return AntUpload.LIST_IGNORE;
    }
    if (file.size > MAX_SIZE_BYTES) {
      message.warning(`「${file.name}」超过 20MB，请压缩后重新选择`);
      return AntUpload.LIST_IGNORE;
    }
    if (current.length >= MAX_FILES) {
      message.warning(`最多上传 ${MAX_FILES} 个附件`);
      return AntUpload.LIST_IGNORE;
    }
    const duplicated = current.some(
      (item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified,
    );
    if (duplicated) {
      return AntUpload.LIST_IGNORE;
    }
    const next = [...current, file];
    filesRef.current = next;
    onChange(next);
    return false;
  };

  return (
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
          {hint ?? '支持图片与文档（PNG/JPG/PDF/Word/Excel/PPT/TXT 等），单个不超过 20MB，最多 10 个'}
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
  );
}