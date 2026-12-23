import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  ExternalLink,
  FileText,
  Inbox,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  addTextQuestion,
  clearCachedFormsAccessToken,
  connectGoogleForms,
  createForm,
  deleteFormFile,
  FormsApiError,
  getForm,
  isSafeExternalUrl,
  listFormResponses,
  listUserForms,
  subscribeFormsAuth,
  updateFormDescription,
  type DriveFormSummary,
  type GoogleFormDetail,
  type GoogleFormItem,
  type GoogleFormResponseItem,
} from '../lib/googleForms';

interface GoogleFormsModalProps {
  open: boolean;
  onClose: () => void;
}

type FormsTab = 'questions' | 'responses';

type PendingAction =
  | { kind: 'create_form'; title: string }
  | { kind: 'update_description'; formId: string; formTitle: string; description: string }
  | { kind: 'add_question'; formId: string; formTitle: string; title: string; required: boolean; index: number }
  | { kind: 'delete_form'; formId: string; formTitle: string };

function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function questionTypeLabel(item: GoogleFormItem): string {
  const q = item.questionItem?.question;
  if (!q) return 'Section';
  if (q.textQuestion) return q.textQuestion.paragraph ? 'Paragraph' : 'Short answer';
  if (q.choiceQuestion) return q.choiceQuestion.type || 'Choice';
  if (q.scaleQuestion) return `Scale ${q.scaleQuestion.low ?? 1}–${q.scaleQuestion.high ?? 5}`;
  return 'Question';
}

export const GoogleFormsModal: React.FC<GoogleFormsModalProps> = ({ open, onClose }) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [forms, setForms] = useState<DriveFormSummary[]>([]);
  const [formsLoading, setFormsLoading] = useState(false);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FormsTab>('questions');

  const [formDetail, setFormDetail] = useState<GoogleFormDetail | null>(null);
  const [responses, setResponses] = useState<GoogleFormResponseItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [showNewForm, setShowNewForm] = useState(false);
  const [newFormTitle, setNewFormTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [newQuestionTitle, setNewQuestionTitle] = useState('');
  const [newQuestionRequired, setNewQuestionRequired] = useState(false);

  const [apiError, setApiError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedSummary = useMemo(
    () => forms.find((f) => f.id === selectedFormId) ?? null,
    [forms, selectedFormId]
  );

  const questionTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of formDetail?.items ?? []) {
      const qid = item.questionItem?.question?.questionId;
      if (qid) map.set(qid, item.title || 'Untitled question');
    }
    return map;
  }, [formDetail]);

  useEffect(() => {
    const unsubscribe = subscribeFormsAuth((user, accessToken) => {
      setUserEmail(user?.email ?? null);
      if (user && accessToken) {
        setToken(accessToken);
        setNeedsAuth(false);
      } else {
        setToken(null);
        setNeedsAuth(true);
        setForms([]);
        setSelectedFormId(null);
        setFormDetail(null);
        setResponses([]);
      }
      setIsCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof FormsApiError && err.isAuthError) {
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google Forms session expired. Please sign in again.');
      setApiError(null);
      return;
    }
    setApiError(err instanceof Error ? err.message : 'Unable to reach Google Forms.');
  }, []);

  const fetchFormsList = useCallback(
    async (activeToken: string) => {
      setFormsLoading(true);
      setApiError(null);
      try {
        const list = await listUserForms(activeToken);
        setForms(list);
        setSelectedFormId((prev) =>
          prev && list.some((f) => f.id === prev) ? prev : list[0]?.id ?? null
        );
      } catch (err) {
        handleApiError(err);
      } finally {
        setFormsLoading(false);
      }
    },
    [handleApiError]
  );

  const fetchFormData = useCallback(
    async (activeToken: string, formId: string, tab: FormsTab) => {
      setDetailLoading(true);
      setApiError(null);
      try {
        const detail = await getForm(activeToken, formId);
        setFormDetail(detail);
        setDraftDescription(detail.info?.description || '');
        if (tab === 'responses') {
          setResponses(await listFormResponses(activeToken, formId));
        }
      } catch (err) {
        handleApiError(err);
      } finally {
        setDetailLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (!open || !token || needsAuth) return;
    void fetchFormsList(token);
  }, [open, token, needsAuth, fetchFormsList]);

  useEffect(() => {
    if (!open || !token || !selectedFormId || needsAuth) return;
    void fetchFormData(token, selectedFormId, activeTab);
  }, [open, token, selectedFormId, activeTab, needsAuth, fetchFormData]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    setApiError(null);
    try {
      const result = await connectGoogleForms();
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

  const handleDisconnect = () => {
    clearCachedFormsAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setForms([]);
    setSelectedFormId(null);
    setFormDetail(null);
    setResponses([]);
    setApiError(null);
    setPendingAction(null);
  };

  const executePendingAction = async () => {
    if (!pendingAction || !token) return;
    setActionBusy(true);
    setApiError(null);
    try {
      if (pendingAction.kind === 'create_form') {
        const created = await createForm(token, pendingAction.title);
        setShowNewForm(false);
        setNewFormTitle('');
        await fetchFormsList(token);
        if (created.formId) {
          setSelectedFormId(created.formId);
          setActiveTab('questions');
        }
      } else if (pendingAction.kind === 'update_description') {
        await updateFormDescription(token, pendingAction.formId, pendingAction.description);
        await fetchFormData(token, pendingAction.formId, activeTab);
      } else if (pendingAction.kind === 'add_question') {
        await addTextQuestion(
          token,
          pendingAction.formId,
          pendingAction.title,
          pendingAction.required,
          pendingAction.index
        );
        setNewQuestionTitle('');
        setNewQuestionRequired(false);
        await fetchFormData(token, pendingAction.formId, 'questions');
      } else if (pendingAction.kind === 'delete_form') {
        await deleteFormFile(token, pendingAction.formId);
        setSelectedFormId(null);
        setFormDetail(null);
        setResponses([]);
        await fetchFormsList(token);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  if (!open) return null;

  const displayTitle =
    formDetail?.info?.title || selectedSummary?.name || 'Untitled Form';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Forms"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
    >
      <div className="relative w-full max-w-4xl h-[82vh] max-h-[680px] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-zinc-50 dark:bg-[#0d1016]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardList className="w-5 h-5 text-violet-600 dark:text-violet-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-amber-300 truncate">
                Google Forms
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {!needsAuth && userEmail
                  ? `Connected as ${userEmail}`
                  : 'Connect your Google account to manage forms'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!needsAuth && token && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Disconnect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google Forms"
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
          <div className="flex-1 overflow-y-auto p-6 sm:p-10 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-500/35 flex items-center justify-center mb-4">
              <ClipboardList className="w-7 h-7 text-violet-600 dark:text-violet-400" />
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              Connect Google Forms
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mt-2 leading-relaxed">
              Sign in with Google to browse your forms from Drive, create new forms, add questions,
              edit descriptions, and inspect live responses directly inside the app.
            </p>

            {/* Official-style Sign in with Google button */}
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
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
            {/* Forms Sidebar */}
            <aside className="w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-white/10 flex flex-col bg-zinc-50/70 dark:bg-[#0e1118] max-h-48 sm:max-h-none">
              <div className="px-3 py-2.5 flex items-center justify-between border-b border-zinc-200 dark:border-white/10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Your Forms
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => token && void fetchFormsList(token)}
                    disabled={formsLoading}
                    aria-label="Refresh forms"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${formsLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewForm((v) => !v)}
                    aria-label="Create new form"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showNewForm && (
                <div className="p-2.5 border-b border-zinc-200 dark:border-white/10 space-y-2 bg-white dark:bg-[#141824]">
                  <input
                    type="text"
                    value={newFormTitle}
                    onChange={(e) => setNewFormTitle(e.target.value)}
                    placeholder="Form title"
                    maxLength={120}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowNewForm(false)}
                      className="px-2 py-1 rounded text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newFormTitle.trim()}
                      onClick={() =>
                        setPendingAction({
                          kind: 'create_form',
                          title: newFormTitle.trim(),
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
                {formsLoading && forms.length === 0 ? (
                  <div className="space-y-2 p-2">
                    <div className="h-8 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                    <div className="h-8 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  </div>
                ) : forms.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 p-3 text-center">
                    No Google Forms found in Drive.
                  </p>
                ) : (
                  forms.map((f) => {
                    const active = f.id === selectedFormId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFormId(f.id)}
                        className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                          active
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
                        <div className="min-w-0">
                          <div className="truncate">{f.name}</div>
                          {f.modifiedTime && (
                            <div className="text-[10px] opacity-65 truncate">
                              {formatDate(f.modifiedTime)}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Detail Pane */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col">
              {apiError && (
                <div className="m-3 p-3 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <p className="font-semibold break-words">{apiError}</p>
                    <button
                      type="button"
                      onClick={() =>
                        token &&
                        (selectedFormId
                          ? void fetchFormData(token, selectedFormId, activeTab)
                          : void fetchFormsList(token))
                      }
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              {selectedFormId ? (
                <>
                  {/* Form Header */}
                  <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold truncate">{displayTitle}</h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {(formDetail?.items?.length ?? 0)} item
                        {(formDetail?.items?.length ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSafeExternalUrl(formDetail?.responderUri || selectedSummary?.webViewLink) && (
                        <a
                          href={formDetail?.responderUri || selectedSummary?.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Open form in Google Forms"
                          className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-violet-600 dark:text-violet-400"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          token && void fetchFormData(token, selectedFormId, activeTab)
                        }
                        aria-label="Refresh form"
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${detailLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            kind: 'delete_form',
                            formId: selectedFormId,
                            formTitle: displayTitle,
                          })
                        }
                        aria-label="Delete form"
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Tabs */}
                  <div className="px-3 py-2 border-b border-zinc-200 dark:border-white/10 flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('questions')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        activeTab === 'questions'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Questions
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('responses')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        activeTab === 'responses'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <Inbox className="w-3.5 h-3.5" />
                      Responses
                    </button>
                  </div>

                  {/* Content */}
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                    {detailLoading ? (
                      <div className="space-y-2.5">
                        <div className="h-14 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse" />
                        <div className="h-14 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse w-4/5" />
                      </div>
                    ) : activeTab === 'questions' ? (
                      <>
                        {/* Editable Description */}
                        <div className="p-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27] space-y-2">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Form Description
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={draftDescription}
                              onChange={(e) => setDraftDescription(e.target.value)}
                              placeholder="Add a description for respondents..."
                              maxLength={1000}
                              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0d1016] focus:outline-none focus:border-amber-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  kind: 'update_description',
                                  formId: selectedFormId,
                                  formTitle: displayTitle,
                                  description: draftDescription,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-600 hover:bg-violet-500 text-white shrink-0"
                            >
                              Save
                            </button>
                          </div>
                        </div>

                        {/* Questions List */}
                        {(formDetail?.items?.length ?? 0) === 0 ? (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                            No questions in this form yet. Add one below.
                          </p>
                        ) : (
                          formDetail?.items?.map((item, idx) => (
                            <div
                              key={item.itemId || idx}
                              className="p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-xs font-bold">
                                  {idx + 1}. {item.title || 'Untitled'}
                                  {item.questionItem?.question?.required && (
                                    <span className="text-rose-500 ml-1">*</span>
                                  )}
                                </h4>
                                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">
                                  {questionTypeLabel(item)}
                                </span>
                              </div>
                              {item.questionItem?.question?.choiceQuestion?.options && (
                                <ul className="text-[11px] text-zinc-600 dark:text-zinc-300 list-disc list-inside pt-0.5">
                                  {item.questionItem.question.choiceQuestion.options
                                    .slice(0, 6)
                                    .map((opt, oi) => (
                                      <li key={oi}>{opt.value}</li>
                                    ))}
                                </ul>
                              )}
                            </div>
                          ))
                        )}
                      </>
                    ) : responses.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                        No responses submitted to this form yet.
                      </p>
                    ) : (
                      responses.map((resp) => (
                        <div
                          key={resp.responseId}
                          className="p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                              {resp.respondentEmail || 'Anonymous respondent'}
                            </span>
                            <span className="shrink-0">
                              {formatDate(resp.lastSubmittedTime || resp.createTime)}
                            </span>
                          </div>
                          <div className="space-y-1.5 pt-1 border-t border-zinc-200/60 dark:border-white/5">
                            {Object.entries(resp.answers || {}).map(([qid, ans]) => {
                              const values = (ans.textAnswers?.answers || [])
                                .map((a) => a.value || '')
                                .filter(Boolean)
                                .join(', ');
                              return (
                                <div key={qid} className="text-xs">
                                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                                    {questionTitleById.get(qid) || 'Question'}:
                                  </span>{' '}
                                  <span className="text-zinc-800 dark:text-zinc-200">
                                    {values || '—'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Question Bar (Questions tab) */}
                  {activeTab === 'questions' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newQuestionTitle.trim()) return;
                        setPendingAction({
                          kind: 'add_question',
                          formId: selectedFormId,
                          formTitle: displayTitle,
                          title: newQuestionTitle.trim(),
                          required: newQuestionRequired,
                          index: formDetail?.items?.length ?? 0,
                        });
                      }}
                      className="p-3 border-t border-zinc-200 dark:border-white/10 flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 bg-zinc-50 dark:bg-[#0d1016]"
                    >
                      <input
                        type="text"
                        value={newQuestionTitle}
                        onChange={(e) => setNewQuestionTitle(e.target.value)}
                        placeholder="Add short-answer question..."
                        maxLength={200}
                        className="flex-1 min-w-[160px] px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#171b27] focus:outline-none focus:border-amber-500"
                      />
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={newQuestionRequired}
                          onChange={(e) => setNewQuestionRequired(e.target.checked)}
                          className="accent-amber-500 w-3.5 h-3.5"
                        />
                        Required
                      </label>
                      <button
                        type="submit"
                        disabled={!newQuestionTitle.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Question
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400 text-center">
                  {formsLoading
                    ? 'Loading Google Forms...'
                    : 'Select a form on the left or create a new one.'}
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
                {pendingAction.kind === 'create_form' &&
                  `Create Google Form "${pendingAction.title}"?`}
                {pendingAction.kind === 'update_description' &&
                  `Update description for "${pendingAction.formTitle}"?`}
                {pendingAction.kind === 'add_question' &&
                  `Add question to "${pendingAction.formTitle}"?`}
                {pendingAction.kind === 'delete_form' &&
                  `Delete form "${pendingAction.formTitle}"?`}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 break-words leading-relaxed">
                {pendingAction.kind === 'create_form' &&
                  'This creates a new Google Form in your Google Drive.'}
                {pendingAction.kind === 'update_description' &&
                  `New description: "${pendingAction.description || '(empty)'}"`}
                {pendingAction.kind === 'add_question' &&
                  `Question: "${pendingAction.title}"${pendingAction.required ? ' (Required)' : ' (Optional)'}`}
                {pendingAction.kind === 'delete_form' &&
                  'This permanently deletes this form from Google Drive and cannot be undone.'}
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
                    pendingAction.kind === 'delete_form'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-violet-600 hover:bg-violet-500'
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
