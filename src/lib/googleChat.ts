import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase/config';
import firebaseConfig from '../../firebase-applet-config.json';

export const CHAT_PROJECT_ID = firebaseConfig.projectId;
export const CHAT_CONSOLE_CONFIG_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${CHAT_PROJECT_ID}`;

/**
 * User-delegated Google Chat OAuth scopes configured for this project.
 * (App-only `chat.app.*` scopes require bot/service-account auth, not user OAuth.)
 */
export const CHAT_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.reactions',
  'https://www.googleapis.com/auth/chat.messages.reactions.create',
  'https://www.googleapis.com/auth/chat.messages.reactions.readonly',
  'https://www.googleapis.com/auth/chat.memberships',
  'https://www.googleapis.com/auth/chat.memberships.app',
  'https://www.googleapis.com/auth/chat.memberships.readonly',
  'https://www.googleapis.com/auth/chat.delete',
  'https://www.googleapis.com/auth/chat.customemojis',
  'https://www.googleapis.com/auth/chat.customemojis.readonly',
  'https://www.googleapis.com/auth/chat.users.readstate',
  'https://www.googleapis.com/auth/chat.users.readstate.readonly',
  'https://www.googleapis.com/auth/chat.users.sections',
  'https://www.googleapis.com/auth/chat.users.sections.readonly',
  'https://www.googleapis.com/auth/chat.users.spacesettings',
];

const CHAT_API_BASE = 'https://chat.googleapis.com/v1';

// Dedicated provider reusing the app's existing Firebase Auth instance
const chatProvider = new GoogleAuthProvider();
for (const scope of CHAT_SCOPES) {
  chatProvider.addScope(scope);
}
chatProvider.setCustomParameters({ prompt: 'consent' });

// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let cachedChatAccessToken: string | null = null;
let cachedChatUser: User | null = null;
let isSigningIn = false;

export interface ChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
  type?: string;
  spaceDetails?: {
    description?: string;
  };
}

export interface ChatMessageReactionSummary {
  emoji?: {
    unicode?: string;
  };
  reactionCount?: number;
}

export interface ChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
  emojiReactionSummaries?: ChatMessageReactionSummary[];
}

export interface ChatMember {
  name: string;
  state?: string;
  role?: string;
  member?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
}

export class ChatApiError extends Error {
  status: number;
  isAuthError: boolean;
  isChatAppNotConfigured: boolean;
  isWorkspaceRequired: boolean;

  constructor(
    message: string,
    options: {
      status: number;
      isAuthError?: boolean;
      isChatAppNotConfigured?: boolean;
      isWorkspaceRequired?: boolean;
    }
  ) {
    super(message);
    this.name = 'ChatApiError';
    this.status = options.status;
    this.isAuthError = Boolean(options.isAuthError);
    this.isChatAppNotConfigured = Boolean(options.isChatAppNotConfigured);
    this.isWorkspaceRequired = Boolean(options.isWorkspaceRequired);
  }
}

export function subscribeChatAuth(
  onUpdate: (user: User | null, token: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedChatAccessToken && cachedChatUser?.uid === user.uid) {
        onUpdate(user, cachedChatAccessToken);
      } else if (!isSigningIn) {
        cachedChatAccessToken = null;
        cachedChatUser = null;
        onUpdate(user, null);
      }
    } else {
      cachedChatAccessToken = null;
      cachedChatUser = null;
      onUpdate(null, null);
    }
  });
}

export function getCachedChatAccessToken(): string | null {
  return cachedChatAccessToken;
}

export function clearCachedChatAccessToken(): void {
  cachedChatAccessToken = null;
  cachedChatUser = null;
}

export async function connectGoogleChat(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, chatProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Chat access token. Please try signing in again.');
    }
    cachedChatAccessToken = credential.accessToken;
    cachedChatUser = result.user;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

async function chatRequest<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${CHAT_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.ok) {
    if (res.status === 204) return {} as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  let errorMessage = `Google Chat API error (HTTP ${res.status})`;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body?.error?.message) {
      errorMessage = body.error.message;
    }
  } catch {
    // Keep generic HTTP error message
  }

  const lower = errorMessage.toLowerCase();
  const isAuthError = res.status === 401;
  const isChatAppNotConfigured =
    res.status === 404 &&
    (lower.includes('google chat app not found') ||
      lower.includes('configure the app') ||
      lower.includes('chat api'));
  const isWorkspaceRequired =
    res.status === 403 &&
    (lower.includes('workspace') ||
      lower.includes('consumer') ||
      lower.includes('insufficient') ||
      lower.includes('permission'));

  if (isAuthError) {
    clearCachedChatAccessToken();
  }

  throw new ChatApiError(errorMessage, {
    status: res.status,
    isAuthError,
    isChatAppNotConfigured,
    isWorkspaceRequired,
  });
}

export async function listChatSpaces(token: string): Promise<ChatSpace[]> {
  const data = await chatRequest<{ spaces?: ChatSpace[] }>(token, '/spaces?pageSize=50');
  return Array.isArray(data.spaces) ? data.spaces : [];
}

export async function createChatSpace(
  token: string,
  displayName: string,
  description?: string
): Promise<ChatSpace> {
  const payload: Record<string, unknown> = {
    spaceType: 'SPACE',
    displayName: displayName.trim().slice(0, 128),
  };
  if (description && description.trim()) {
    payload.spaceDetails = { description: description.trim().slice(0, 150) };
  }
  return chatRequest<ChatSpace>(token, '/spaces', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteChatSpace(token: string, spaceName: string): Promise<void> {
  await chatRequest<Record<string, never>>(token, `/${spaceName}`, {
    method: 'DELETE',
  });
}

export async function listSpaceMessages(token: string, spaceName: string): Promise<ChatMessage[]> {
  const data = await chatRequest<{ messages?: ChatMessage[] }>(
    token,
    `/${spaceName}/messages?pageSize=50`
  );
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function sendSpaceMessage(
  token: string,
  spaceName: string,
  text: string
): Promise<ChatMessage> {
  return chatRequest<ChatMessage>(token, `/${spaceName}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text: text.trim() }),
  });
}

export async function deleteSpaceMessage(token: string, messageName: string): Promise<void> {
  await chatRequest<Record<string, never>>(token, `/${messageName}`, {
    method: 'DELETE',
  });
}

export async function listSpaceMembers(token: string, spaceName: string): Promise<ChatMember[]> {
  const data = await chatRequest<{ memberships?: ChatMember[] }>(
    token,
    `/${spaceName}/members?pageSize=50`
  );
  return Array.isArray(data.memberships) ? data.memberships : [];
}

export async function createMessageReaction(
  token: string,
  messageName: string,
  unicode: string
): Promise<void> {
  await chatRequest<Record<string, unknown>>(token, `/${messageName}/reactions`, {
    method: 'POST',
    body: JSON.stringify({
      emoji: { unicode },
    }),
  });
}
