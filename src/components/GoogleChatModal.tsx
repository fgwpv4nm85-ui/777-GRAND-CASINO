import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Hash,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CHAT_CONSOLE_CONFIG_URL,
  CHAT_PROJECT_ID,
  ChatApiError,
  clearCachedChatAccessToken,
  connectGoogleChat,
  createChatSpace,
  createMessageReaction,
  deleteChatSpace,
  deleteSpaceMessage,
  listChatSpaces,
  listSpaceMembers,
  listSpaceMessages,
  sendSpaceMessage,
  subscribeChatAuth,
  type ChatMember,
  type ChatMessage,
  type ChatSpace,
} from '../lib/googleChat';

interface GoogleChatModalProps {
  open: boolean;
  onClose: () => void;
}

type PendingAction =
  | {
      kind: 'send_message';
      spaceName: string;
      spaceLabel: string;
      text: string;
    }
  | {
      kind: 'create_space';
      displayName: string;
      description: string;
    }
  | {
      kind: 'delete_space';
      spaceName: string;
      spaceLabel: string;
    }
  | {
      kind: 'delete_message';
      messageName: string;
      spaceLabel: string;
      preview: string;
    }
  | {
      kind: 'add_reaction';
      messageName: string;
      unicode: string;
    };

const QUICK_REACTIONS = ['👍', '❤️', '🎉'];

function spaceTitle(space: ChatSpace): string {
  if (space.displayName && space.displayName.trim()) return space.displayName;
  if (space.spaceType === 'DIRECT_MESSAGE' || space.type === 'DM') return 'Direct Message';
  return space.name.replace(/^spaces\//, 'Space ');
}

function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const GoogleChatModal: React.FC<GoogleChatModalProps> = ({ open, onClose }) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [spaces, setSpaces] = useState<ChatSpace[]>([]);
  const [spacesLoading, setSpacesLoading] = useState(false);
  const [selectedSpaceName, setSelectedSpaceName] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [members, setMembers] = useState<ChatMember[]>([]);
  const [showMembers, setShowMembers] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);

  const [draftMessage, setDraftMessage] = useState('');
  const [showNewSpaceForm, setShowNewSpaceForm] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceDescription, setNewSpaceDescription] = useState('');

  const [apiError, setApiError] = useState<{
    message: string;
    isChatAppNotConfigured: boolean;
    isWorkspaceRequired: boolean;
  } | null>(null);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedSpace = useMemo(
    () => spaces.find((s) => s.name === selectedSpaceName) ?? null,
    [spaces, selectedSpaceName]
  );

  // Sync in-memory auth listener
  useEffect(() => {
    const unsubscribe = subscribeChatAuth((user, accessToken) => {
      setUserEmail(user?.email ?? null);
      if (user && accessToken) {
        setToken(accessToken);
        setNeedsAuth(false);
      } else {
        setToken(null);
        setNeedsAuth(true);
        setSpaces([]);
        setMessages([]);
        setMembers([]);
        setSelectedSpaceName(null);
      }
      setIsCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ChatApiError) {
      if (err.isAuthError) {
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice('Your Google Chat session expired. Please sign in again to continue.');
        setApiError(null);
        return;
      }
      setApiError({
        message: err.message,
        isChatAppNotConfigured: err.isChatAppNotConfigured,
        isWorkspaceRequired: err.isWorkspaceRequired,
      });
      return;
    }
    setApiError({
      message: err instanceof Error ? err.message : 'Unable to reach Google Chat.',
      isChatAppNotConfigured: false,
      isWorkspaceRequired: false,
    });
  }, []);

  const fetchSpaces = useCallback(
    async (activeToken: string) => {
      setSpacesLoading(true);
      setApiError(null);
      try {
        const list = await listChatSpaces(activeToken);
        setSpaces(list);
        setSelectedSpaceName((prev) =>
          prev && list.some((s) => s.name === prev) ? prev : list[0]?.name ?? null
        );
      } catch (err) {
        handleApiError(err);
      } finally {
        setSpacesLoading(false);
      }
    },
    [handleApiError]
  );

  const fetchMessages = useCallback(
    async (activeToken: string, spaceName: string) => {
      setMessagesLoading(true);
      setApiError(null);
      try {
        const list = await listSpaceMessages(activeToken, spaceName);
        setMessages(list);
      } catch (err) {
        handleApiError(err);
      } finally {
        setMessagesLoading(false);
      }
    },
    [handleApiError]
  );

  const fetchMembers = useCallback(
    async (activeToken: string, spaceName: string) => {
      setMembersLoading(true);
      try {
        const list = await listSpaceMembers(activeToken, spaceName);
        setMembers(list);
      } catch (err) {
        handleApiError(err);
      } finally {
        setMembersLoading(false);
      }
    },
    [handleApiError]
  );

  // Load spaces when modal opens with an active token
  useEffect(() => {
    if (!open || !token || needsAuth) return;
    void fetchSpaces(token);
  }, [open, token, needsAuth, fetchSpaces]);

  // Load messages whenever selected space changes
  useEffect(() => {
    if (!open || !token || !selectedSpaceName || needsAuth) {
      setMessages([]);
      setMembers([]);
      return;
    }
    void fetchMessages(token, selectedSpaceName);
    if (showMembers) {
      void fetchMembers(token, selectedSpaceName);
    }
  }, [open, token, selectedSpaceName, needsAuth, showMembers, fetchMessages, fetchMembers]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    setApiError(null);
    try {
      const result = await connectGoogleChat();
      setUserEmail(result.user.email ?? null);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectChat = () => {
    clearCachedChatAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setSpaces([]);
    setMessages([]);
    setMembers([]);
    setSelectedSpaceName(null);
    setApiError(null);
    setPendingAction(null);
  };

  const executePendingAction = async () => {
    if (!pendingAction || !token) return;
    setActionBusy(true);
    setApiError(null);
    try {
      if (pendingAction.kind === 'send_message') {
        await sendSpaceMessage(token, pendingAction.spaceName, pendingAction.text);
        setDraftMessage('');
        await fetchMessages(token, pendingAction.spaceName);
      } else if (pendingAction.kind === 'create_space') {
        const created = await createChatSpace(
          token,
          pendingAction.displayName,
          pendingAction.description
        );
        setShowNewSpaceForm(false);
        setNewSpaceName('');
        setNewSpaceDescription('');
        await fetchSpaces(token);
        if (created.name) setSelectedSpaceName(created.name);
      } else if (pendingAction.kind === 'delete_space') {
        await deleteChatSpace(token, pendingAction.spaceName);
        setSelectedSpaceName(null);
        setMessages([]);
        setMembers([]);
        await fetchSpaces(token);
      } else if (pendingAction.kind === 'delete_message') {
        await deleteSpaceMessage(token, pendingAction.messageName);
        if (selectedSpaceName) await fetchMessages(token, selectedSpaceName);
      } else if (pendingAction.kind === 'add_reaction') {
        await createMessageReaction(token, pendingAction.messageName, pendingAction.unicode);
        if (selectedSpaceName) await fetchMessages(token, selectedSpaceName);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Chat"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
    >
      <div className="relative w-full max-w-4xl h-[82vh] max-h-[680px] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-zinc-50 dark:bg-[#0d1016]">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-amber-300 truncate">
                Google Chat
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {!needsAuth && userEmail
                  ? `Connected as ${userEmail}`
                  : 'Connect your Google Workspace account'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!needsAuth && token && (
              <button
                type="button"
                onClick={handleDisconnectChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Disconnect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google Chat"
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {isCheckingAuth ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
          </div>
        ) : needsAuth ? (
          /* Signed-Out / Connect Landing Screen (no mocked data) */
          <div className="flex-1 overflow-y-auto p-6 sm:p-10 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center mb-4">
              <MessageSquare className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              Connect Google Chat
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mt-2 leading-relaxed">
              Sign in with Google to browse your spaces, read and send messages, create or remove
              spaces, add emoji reactions, and view space members directly inside the app.
            </p>

            {/* Official-style Google Sign-In Button */}
            <button
              type="button"
              disabled={isConnecting}
              onClick={handleConnect}
              className="mt-6 inline-flex items-center gap-3 px-5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white hover:bg-zinc-50 text-zinc-800 text-sm font-semibold shadow-sm transition-colors disabled:opacity-55 cursor-pointer"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>

            {authNotice && (
              <p className="mt-4 text-xs font-medium text-rose-600 dark:text-rose-400 max-w-md">
                {authNotice}
              </p>
            )}

            {/* Honest Google Chat Prerequisites */}
            <div className="mt-7 w-full max-w-md rounded-xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 text-left text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300 space-y-1.5">
              <p className="font-bold text-amber-800 dark:text-amber-300">
                Before you connect
              </p>
              <p>
                1. Requires a <strong>Business or Enterprise Google Workspace</strong> account
                (consumer <code className="font-mono">@gmail.com</code> accounts are not supported
                by Google Chat API).
              </p>
              <p>
                2. Complete the one-time Chat app setup (app name, avatar URL, and description) in{' '}
                <a
                  href={CHAT_CONSOLE_CONFIG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-amber-700 dark:text-amber-300 underline"
                >
                  Google Cloud Console ({CHAT_PROJECT_ID})
                  <ExternalLink className="w-3 h-3" />
                </a>
                .
              </p>
            </div>
          </div>
        ) : (
          /* Authenticated Live Google Chat Workspace */
          <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
            {/* Spaces Sidebar */}
            <aside className="w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-white/10 flex flex-col bg-zinc-50/70 dark:bg-[#0e1118] max-h-48 sm:max-h-none">
              <div className="px-3 py-2.5 flex items-center justify-between border-b border-zinc-200 dark:border-white/10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Spaces
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => token && void fetchSpaces(token)}
                    disabled={spacesLoading}
                    aria-label="Refresh spaces"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${spacesLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewSpaceForm((v) => !v)}
                    aria-label="Create new space"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showNewSpaceForm && (
                <div className="p-2.5 border-b border-zinc-200 dark:border-white/10 space-y-2 bg-white dark:bg-[#141824]">
                  <input
                    type="text"
                    value={newSpaceName}
                    onChange={(e) => setNewSpaceName(e.target.value)}
                    placeholder="Space name"
                    maxLength={128}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newSpaceDescription}
                    onChange={(e) => setNewSpaceDescription(e.target.value)}
                    placeholder="Description (optional)"
                    maxLength={150}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowNewSpaceForm(false)}
                      className="px-2 py-1 rounded text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newSpaceName.trim()}
                      onClick={() =>
                        setPendingAction({
                          kind: 'create_space',
                          displayName: newSpaceName.trim(),
                          description: newSpaceDescription.trim(),
                        })
                      }
                      className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-45"
                    >
                      Create
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {spacesLoading && spaces.length === 0 ? (
                  <div className="space-y-2 p-2">
                    <div className="h-7 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                    <div className="h-7 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                    <div className="h-7 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  </div>
                ) : spaces.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 p-3 text-center">
                    No Google Chat spaces found.
                  </p>
                ) : (
                  spaces.map((space) => {
                    const active = space.name === selectedSpaceName;
                    return (
                      <button
                        key={space.name}
                        type="button"
                        onClick={() => setSelectedSpaceName(space.name)}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors truncate ${
                          active
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <Hash className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span className="truncate">{spaceTitle(space)}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Messages & Members Pane */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col">
              {/* API Error Banner */}
              {apiError && (
                <div className="m-3 p-3 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <p className="font-semibold break-words">{apiError.message}</p>
                    {apiError.isChatAppNotConfigured && (
                      <p className="text-[11px] leading-relaxed">
                        Open{' '}
                        <a
                          href={CHAT_CONSOLE_CONFIG_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold underline inline-flex items-center gap-0.5"
                        >
                          Google Chat API Configuration ({CHAT_PROJECT_ID})
                          <ExternalLink className="w-3 h-3" />
                        </a>{' '}
                        to set your App name, Avatar URL, and Description, then click Refresh.
                      </p>
                    )}
                    {apiError.isWorkspaceRequired && (
                      <p className="text-[11px] leading-relaxed">
                        Google Chat API requires a Business or Enterprise Google Workspace account
                        with Chat enabled.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => token && void fetchSpaces(token)}
                      className="mt-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              {selectedSpace ? (
                <>
                  {/* Selected Space Header */}
                  <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold truncate">{spaceTitle(selectedSpace)}</h3>
                      {selectedSpace.spaceDetails?.description && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {selectedSpace.spaceDetails.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowMembers((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          showMembers
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                            : 'hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        Members
                      </button>
                      <button
                        type="button"
                        onClick={() => token && void fetchMessages(token, selectedSpace.name)}
                        aria-label="Refresh messages"
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${messagesLoading ? 'animate-spin' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            kind: 'delete_space',
                            spaceName: selectedSpace.name,
                            spaceLabel: spaceTitle(selectedSpace),
                          })
                        }
                        aria-label="Delete space"
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Members Panel */}
                  {showMembers && (
                    <div className="px-4 py-2 border-b border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0e1118] text-xs">
                      {membersLoading ? (
                        <span className="text-zinc-500">Loading members...</span>
                      ) : members.length === 0 ? (
                        <span className="text-zinc-500">No members returned.</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {members.map((m) => (
                            <span
                              key={m.name}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 border border-zinc-200 dark:border-white/10 text-[11px]"
                            >
                              {m.member?.displayName || m.member?.name || 'Member'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                    {messagesLoading && messages.length === 0 ? (
                      <div className="space-y-3">
                        <div className="h-12 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse" />
                        <div className="h-12 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse w-4/5" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
                        No messages in this space yet.
                      </div>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.name}
                          className="group p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27]"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-bold text-amber-700 dark:text-amber-300 truncate">
                              {msg.sender?.displayName || msg.sender?.name || 'Member'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                {formatMessageTime(msg.createTime)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'delete_message',
                                    messageName: msg.name,
                                    spaceLabel: spaceTitle(selectedSpace),
                                    preview: (msg.text || '(No text)').slice(0, 80),
                                  })
                                }
                                aria-label="Delete message"
                                className="opacity-60 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                            {msg.text || '(Attachment or card message)'}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {msg.emojiReactionSummaries?.map((r, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-black/40 border border-zinc-200 dark:border-white/10 text-[11px]"
                              >
                                <span>{r.emoji?.unicode}</span>
                                <span className="font-mono-num text-[10px]">
                                  {r.reactionCount ?? 1}
                                </span>
                              </span>
                            ))}
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'add_reaction',
                                    messageName: msg.name,
                                    unicode: emoji,
                                  })
                                }
                                className="px-1.5 py-0.5 rounded text-[11px] hover:bg-black/10 dark:hover:bg-white/10 opacity-70 hover:opacity-100"
                                aria-label={`React with ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Composer */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draftMessage.trim()) return;
                      setPendingAction({
                        kind: 'send_message',
                        spaceName: selectedSpace.name,
                        spaceLabel: spaceTitle(selectedSpace),
                        text: draftMessage.trim(),
                      });
                    }}
                    className="p-3 border-t border-zinc-200 dark:border-white/10 flex items-center gap-2 shrink-0 bg-zinc-50 dark:bg-[#0d1016]"
                  >
                    <input
                      type="text"
                      value={draftMessage}
                      onChange={(e) => setDraftMessage(e.target.value)}
                      placeholder={`Message ${spaceTitle(selectedSpace)}...`}
                      maxLength={4000}
                      className="flex-1 px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#171b27] focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={!draftMessage.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white transition-colors shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400 text-center">
                  {spacesLoading
                    ? 'Loading Google Chat spaces...'
                    : 'Select a space on the left or create a new one.'}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Explicit Confirmation Overlay for All Mutating / Destructive Operations */}
        {pendingAction && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-black/70">
            <div className="w-full max-w-md rounded-2xl border border-zinc-300 dark:border-amber-500/40 bg-white dark:bg-[#161a26] p-5 shadow-2xl space-y-3">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-amber-300">
                {pendingAction.kind === 'send_message' &&
                  `Send message to "${pendingAction.spaceLabel}"?`}
                {pendingAction.kind === 'create_space' &&
                  `Create Google Chat space "${pendingAction.displayName}"?`}
                {pendingAction.kind === 'delete_space' &&
                  `Delete space "${pendingAction.spaceLabel}"?`}
                {pendingAction.kind === 'delete_message' &&
                  `Delete this message from "${pendingAction.spaceLabel}"?`}
                {pendingAction.kind === 'add_reaction' &&
                  `Add reaction ${pendingAction.unicode} to this message?`}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 break-words leading-relaxed">
                {pendingAction.kind === 'send_message' && `"${pendingAction.text}"`}
                {pendingAction.kind === 'create_space' &&
                  (pendingAction.description || 'This creates a new space in your Google Chat.')}
                {pendingAction.kind === 'delete_space' &&
                  'This permanently deletes the space and removes access to its messages and files.'}
                {pendingAction.kind === 'delete_message' &&
                  `Message preview: "${pendingAction.preview}". This action cannot be undone.`}
                {pendingAction.kind === 'add_reaction' &&
                  'This adds your emoji reaction to the selected Google Chat message.'}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setPendingAction(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-200 dark:bg-white/10 hover:bg-zinc-300 dark:hover:bg-white/20"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void executePendingAction()}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50 ${
                    pendingAction.kind === 'delete_space' ||
                    pendingAction.kind === 'delete_message'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {actionBusy ? 'Processing...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
