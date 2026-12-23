import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase/config';

export const FORMS_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

const FORMS_API_BASE = 'https://forms.googleapis.com/v1';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';

// Reuse existing Firebase Auth instance with dedicated Forms provider
const formsProvider = new GoogleAuthProvider();
for (const scope of FORMS_SCOPES) {
  formsProvider.addScope(scope);
}
formsProvider.setCustomParameters({ prompt: 'consent' });

// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let cachedFormsAccessToken: string | null = null;
let cachedFormsUser: User | null = null;
let isSigningIn = false;

export interface DriveFormSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleFormItem {
  itemId?: string;
  title?: string;
  description?: string;
  questionItem?: {
    question?: {
      questionId?: string;
      required?: boolean;
      textQuestion?: { paragraph?: boolean };
      choiceQuestion?: {
        type?: string;
        options?: { value?: string }[];
      };
      scaleQuestion?: { low?: number; high?: number };
    };
  };
}

export interface GoogleFormDetail {
  formId: string;
  info?: {
    title?: string;
    documentTitle?: string;
    description?: string;
  };
  responderUri?: string;
  items?: GoogleFormItem[];
}

export interface GoogleFormResponseItem {
  responseId: string;
  createTime?: string;
  lastSubmittedTime?: string;
  respondentEmail?: string;
  answers?: Record<
    string,
    {
      questionId?: string;
      textAnswers?: {
        answers?: { value?: string }[];
      };
    }
  >;
}

export class FormsApiError extends Error {
  status: number;
  isAuthError: boolean;

  constructor(message: string, status: number, isAuthError = false) {
    super(message);
    this.name = 'FormsApiError';
    this.status = status;
    this.isAuthError = isAuthError;
  }
}

export function subscribeFormsAuth(
  onUpdate: (user: User | null, token: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedFormsAccessToken && cachedFormsUser?.uid === user.uid) {
        onUpdate(user, cachedFormsAccessToken);
      } else if (!isSigningIn) {
        cachedFormsAccessToken = null;
        cachedFormsUser = null;
        onUpdate(user, null);
      }
    } else {
      cachedFormsAccessToken = null;
      cachedFormsUser = null;
      onUpdate(null, null);
    }
  });
}

export function clearCachedFormsAccessToken(): void {
  cachedFormsAccessToken = null;
  cachedFormsUser = null;
}

export async function connectGoogleForms(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, formsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Forms access token. Please try signing in again.');
    }
    cachedFormsAccessToken = credential.accessToken;
    cachedFormsUser = result.user;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

async function authorizedJson<T>(
  token: string,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.ok) {
    if (res.status === 204) return {} as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  let message = `Google Forms API error (HTTP ${res.status})`;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body?.error?.message) message = body.error.message;
  } catch {
    // Keep fallback status message
  }

  const isAuthError = res.status === 401;
  if (isAuthError) {
    clearCachedFormsAccessToken();
  }
  throw new FormsApiError(message, res.status, isAuthError);
}

function encodeFormId(formId: string): string {
  return encodeURIComponent(formId.trim());
}

export async function listUserForms(token: string): Promise<DriveFormSummary[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.form' and trashed=false",
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
  });
  const data = await authorizedJson<{ files?: DriveFormSummary[] }>(
    token,
    `${DRIVE_API_BASE}/files?${params.toString()}`
  );
  return Array.isArray(data.files) ? data.files : [];
}

export async function getForm(token: string, formId: string): Promise<GoogleFormDetail> {
  const safeId = encodeFormId(formId);
  return authorizedJson<GoogleFormDetail>(token, `${FORMS_API_BASE}/forms/${safeId}`);
}

export async function createForm(token: string, title: string): Promise<GoogleFormDetail> {
  const safeTitle = title.trim().slice(0, 120);
  return authorizedJson<GoogleFormDetail>(token, `${FORMS_API_BASE}/forms`, {
    method: 'POST',
    body: JSON.stringify({
      info: {
        title: safeTitle,
        documentTitle: safeTitle,
      },
    }),
  });
}

export async function updateFormDescription(
  token: string,
  formId: string,
  description: string
): Promise<void> {
  const safeId = encodeFormId(formId);
  await authorizedJson<Record<string, unknown>>(
    token,
    `${FORMS_API_BASE}/forms/${safeId}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            updateFormInfo: {
              info: { description: description.trim().slice(0, 1000) },
              updateMask: 'description',
            },
          },
        ],
      }),
    }
  );
}

export async function addTextQuestion(
  token: string,
  formId: string,
  title: string,
  required: boolean,
  index: number
): Promise<void> {
  const safeId = encodeFormId(formId);
  await authorizedJson<Record<string, unknown>>(
    token,
    `${FORMS_API_BASE}/forms/${safeId}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            createItem: {
              item: {
                title: title.trim().slice(0, 200),
                questionItem: {
                  question: {
                    required,
                    textQuestion: { paragraph: false },
                  },
                },
              },
              location: { index: Math.max(0, index) },
            },
          },
        ],
      }),
    }
  );
}

export async function listFormResponses(
  token: string,
  formId: string
): Promise<GoogleFormResponseItem[]> {
  const safeId = encodeFormId(formId);
  const data = await authorizedJson<{ responses?: GoogleFormResponseItem[] }>(
    token,
    `${FORMS_API_BASE}/forms/${safeId}/responses?pageSize=50`
  );
  return Array.isArray(data.responses) ? data.responses : [];
}

export async function deleteFormFile(token: string, formId: string): Promise<void> {
  const safeId = encodeFormId(formId);
  await authorizedJson<Record<string, never>>(token, `${DRIVE_API_BASE}/files/${safeId}`, {
    method: 'DELETE',
  });
}

export function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
