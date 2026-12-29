/** 与后端约定的统一响应结构：{ code, message, data, timestamp }。 */

export interface ApiResponse<T> {
  code: string;
  message: string;
  data: T;
  timestamp: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(message: string, code: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const STORAGE_KEY = 'manager.employeeNo';
const DEFAULT_USER = 'ADMIN';

let currentEmployeeNo: string = localStorage.getItem(STORAGE_KEY) || DEFAULT_USER;
let currentViewEmployeeNo = '';

export function getDevUser(): string {
  return currentEmployeeNo;
}

export function setDevUser(employeeNo: string) {
  currentEmployeeNo = employeeNo;
  localStorage.setItem(STORAGE_KEY, employeeNo);
}

export function clearDevUser() {
  currentEmployeeNo = '';
  currentViewEmployeeNo = '';
  localStorage.removeItem(STORAGE_KEY);
}

export function setViewUser(employeeNo: string) {
  currentViewEmployeeNo = employeeNo === currentEmployeeNo ? '' : employeeNo;
}

export function clearViewUser() {
  currentViewEmployeeNo = '';
}

type QueryValue = string | number | boolean | undefined | null | Array<string | number>;

export interface RequestOptions {
  params?: Record<string, QueryValue>;
  body?: unknown;
  /** 覆盖本次请求的 X-Dev-User（用于消息/资料始终按登录账号读取，不受右上角筛选身份影响）。 */
  devUser?: string;
}

function buildUrl(path: string, params?: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        value.forEach((item) => search.append(key, String(item)));
      } else {
        search.append(key, String(value));
      }
    });
  }
  const qs = search.toString();
  return `/api${path}${qs ? `?${qs}` : ''}`;
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const requestUser = options.devUser || currentEmployeeNo;
  if (requestUser) {
    headers['X-Dev-User'] = requestUser;
  }
  if (!options.devUser && currentViewEmployeeNo && currentViewEmployeeNo !== currentEmployeeNo) {
    headers['X-View-User'] = currentViewEmployeeNo;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError('无法连接后端服务，请确认后端已启动（http://localhost:8080）', 'NETWORK_ERROR', 0);
  }

  const text = await response.text();
  let payload: Partial<ApiResponse<T>> & { code?: string; message?: string; details?: Record<string, unknown> } | null = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const message = payload?.message || `请求失败（HTTP ${response.status}）`;
    throw new ApiError(message, payload?.code || `HTTP_${response.status}`, response.status, payload?.details);
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data as T;
  }
  return payload as unknown as T;
}

async function uploadRequest<T>(path: string, formData: FormData, params?: Record<string, QueryValue>): Promise<T> {
  const headers: Record<string, string> = {};
  if (currentEmployeeNo) {
    headers['X-Dev-User'] = currentEmployeeNo;
  }
  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), { method: 'POST', headers, body: formData });
  } catch {
    throw new ApiError('无法连接后端服务，请确认后端已启动（http://localhost:8080）', 'NETWORK_ERROR', 0);
  }
  const text = await response.text();
  let payload: Partial<ApiResponse<T>> & { code?: string; message?: string; details?: Record<string, unknown> } | null = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const message = payload?.message || `上传失败（HTTP ${response.status}）`;
    throw new ApiError(message, payload?.code || `HTTP_${response.status}`, response.status, payload?.details);
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data as T;
  }
  return payload as unknown as T;
}

export interface BlobResult {
  blob: Blob;
  filename: string;
  contentType: string;
}

function filenameFromDisposition(value: string | null): string {
  if (!value) return '附件';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(value);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].replace(/["']/g, ''));
    } catch {
      // fall through to plain filename
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(value);
  return plain ? plain[1] : '附件';
}

async function blobRequest(path: string): Promise<BlobResult> {
  const headers: Record<string, string> = {};
  if (currentEmployeeNo) {
    headers['X-Dev-User'] = currentEmployeeNo;
  }
  let response: Response;
  try {
    response = await fetch(buildUrl(path), { method: 'GET', headers });
  } catch {
    throw new ApiError('无法连接后端服务，请确认后端已启动（http://localhost:8080）', 'NETWORK_ERROR', 0);
  }
  if (!response.ok) {
    let payload: { code?: string; message?: string; details?: Record<string, unknown> } | null = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw new ApiError(payload?.message || `下载失败（HTTP ${response.status}）`, payload?.code || `HTTP_${response.status}`,
      response.status, payload?.details);
  }
  const blob = await response.blob();
  return {
    blob,
    filename: filenameFromDisposition(response.headers.get('Content-Disposition')),
    contentType: response.headers.get('Content-Type') || blob.type,
  };
}

export const http = {
  get: <T>(path: string, params?: Record<string, QueryValue>, devUser?: string) =>
    request<T>('GET', path, { params, devUser }),
  post: <T>(path: string, body?: unknown, params?: Record<string, QueryValue>, devUser?: string) =>
    request<T>('POST', path, { body, params, devUser }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
  upload: <T>(path: string, formData: FormData, params?: Record<string, QueryValue>) =>
    uploadRequest<T>(path, formData, params),
  blob: (path: string) => blobRequest(path),
};

/** 把任意异常转成用户可读的提示文本（含字段校验详情）。 */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const fields = error.details?.fields as Record<string, string> | undefined;
    if (fields && typeof fields === 'object') {
      const parts = Object.values(fields).filter(Boolean);
      if (parts.length > 0) return `${error.message}：${parts.join('；')}`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return '操作失败，请稍后重试';
}