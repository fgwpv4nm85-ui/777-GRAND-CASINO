import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ClipboardList,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ClassroomApiError,
  clearCachedClassroomAccessToken,
  connectGoogleClassroom,
  createAnnouncement,
  createCourse,
  deleteAnnouncement,
  deleteCourse,
  isSafeExternalUrl,
  listAnnouncements,
  listCourses,
  listCourseStudents,
  listCourseTeachers,
  listCourseWork,
  listCourseWorkMaterials,
  listTopics,
  subscribeClassroomAuth,
  type ClassroomAnnouncement,
  type ClassroomCourse,
  type ClassroomCourseWork,
  type ClassroomMaterial,
  type ClassroomRosterMember,
  type ClassroomTopic,
} from '../lib/googleClassroom';

interface GoogleClassroomModalProps {
  open: boolean;
  onClose: () => void;
}

type CourseTab = 'stream' | 'classwork' | 'materials' | 'topics' | 'people';

type PendingAction =
  | {
      kind: 'create_course';
      name: string;
      section: string;
      descriptionHeading: string;
    }
  | {
      kind: 'delete_course';
      courseId: string;
      courseName: string;
    }
  | {
      kind: 'create_announcement';
      courseId: string;
      courseName: string;
      text: string;
    }
  | {
      kind: 'delete_announcement';
      courseId: string;
      announcementId: string;
      preview: string;
    };

function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDueDate(due?: { year?: number; month?: number; day?: number }): string {
  if (!due?.year || !due?.month || !due?.day) return '';
  return `${due.year}-${String(due.month).padStart(2, '0')}-${String(due.day).padStart(2, '0')}`;
}

export const GoogleClassroomModal: React.FC<GoogleClassroomModalProps> = ({ open, onClose }) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CourseTab>('stream');

  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [materials, setMaterials] = useState<ClassroomMaterial[]>([]);
  const [topics, setTopics] = useState<ClassroomTopic[]>([]);
  const [teachers, setTeachers] = useState<ClassroomRosterMember[]>([]);
  const [students, setStudents] = useState<ClassroomRosterMember[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  const [draftAnnouncement, setDraftAnnouncement] = useState('');
  const [showNewCourseForm, setShowNewCourseForm] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseSection, setNewCourseSection] = useState('');
  const [newCourseHeading, setNewCourseHeading] = useState('');

  const [apiError, setApiError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId]
  );

  useEffect(() => {
    const unsubscribe = subscribeClassroomAuth((user, accessToken) => {
      setUserEmail(user?.email ?? null);
      if (user && accessToken) {
        setToken(accessToken);
        setNeedsAuth(false);
      } else {
        setToken(null);
        setNeedsAuth(true);
        setCourses([]);
        setSelectedCourseId(null);
        setAnnouncements([]);
        setCourseWork([]);
        setMaterials([]);
        setTopics([]);
        setTeachers([]);
        setStudents([]);
      }
      setIsCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ClassroomApiError && err.isAuthError) {
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google Classroom session expired. Please sign in again.');
      setApiError(null);
      return;
    }
    setApiError(err instanceof Error ? err.message : 'Unable to reach Google Classroom.');
  }, []);

  const fetchCourses = useCallback(
    async (activeToken: string) => {
      setCoursesLoading(true);
      setApiError(null);
      try {
        const list = await listCourses(activeToken);
        setCourses(list);
        setSelectedCourseId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null
        );
      } catch (err) {
        handleApiError(err);
      } finally {
        setCoursesLoading(false);
      }
    },
    [handleApiError]
  );

  const fetchActiveTabData = useCallback(
    async (activeToken: string, courseId: string, tab: CourseTab) => {
      setTabLoading(true);
      setApiError(null);
      try {
        if (tab === 'stream') {
          setAnnouncements(await listAnnouncements(activeToken, courseId));
        } else if (tab === 'classwork') {
          setCourseWork(await listCourseWork(activeToken, courseId));
        } else if (tab === 'materials') {
          setMaterials(await listCourseWorkMaterials(activeToken, courseId));
        } else if (tab === 'topics') {
          setTopics(await listTopics(activeToken, courseId));
        } else if (tab === 'people') {
          const [tList, sList] = await Promise.all([
            listCourseTeachers(activeToken, courseId),
            listCourseStudents(activeToken, courseId),
          ]);
          setTeachers(tList);
          setStudents(sList);
        }
      } catch (err) {
        handleApiError(err);
      } finally {
        setTabLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (!open || !token || needsAuth) return;
    void fetchCourses(token);
  }, [open, token, needsAuth, fetchCourses]);

  useEffect(() => {
    if (!open || !token || !selectedCourseId || needsAuth) return;
    void fetchActiveTabData(token, selectedCourseId, activeTab);
  }, [open, token, selectedCourseId, activeTab, needsAuth, fetchActiveTabData]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthNotice(null);
    setApiError(null);
    try {
      const result = await connectGoogleClassroom();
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
    clearCachedClassroomAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setCourses([]);
    setSelectedCourseId(null);
    setApiError(null);
    setPendingAction(null);
  };

  const executePendingAction = async () => {
    if (!pendingAction || !token) return;
    setActionBusy(true);
    setApiError(null);
    try {
      if (pendingAction.kind === 'create_course') {
        const created = await createCourse(
          token,
          pendingAction.name,
          pendingAction.section,
          pendingAction.descriptionHeading
        );
        setShowNewCourseForm(false);
        setNewCourseName('');
        setNewCourseSection('');
        setNewCourseHeading('');
        await fetchCourses(token);
        if (created.id) setSelectedCourseId(created.id);
      } else if (pendingAction.kind === 'delete_course') {
        await deleteCourse(token, pendingAction.courseId);
        setSelectedCourseId(null);
        await fetchCourses(token);
      } else if (pendingAction.kind === 'create_announcement') {
        await createAnnouncement(token, pendingAction.courseId, pendingAction.text);
        setDraftAnnouncement('');
        await fetchActiveTabData(token, pendingAction.courseId, 'stream');
      } else if (pendingAction.kind === 'delete_announcement') {
        await deleteAnnouncement(token, pendingAction.courseId, pendingAction.announcementId);
        await fetchActiveTabData(token, pendingAction.courseId, 'stream');
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  if (!open) return null;

  const tabs: { id: CourseTab; label: string; icon: React.ReactNode }[] = [
    { id: 'stream', label: 'Stream', icon: <Megaphone className="w-3.5 h-3.5" /> },
    { id: 'classwork', label: 'Classwork', icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'materials', label: 'Materials', icon: <FolderOpen className="w-3.5 h-3.5" /> },
    { id: 'topics', label: 'Topics', icon: <Tag className="w-3.5 h-3.5" /> },
    { id: 'people', label: 'People', icon: <Users className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Classroom"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
    >
      <div className="relative w-full max-w-4xl h-[82vh] max-h-[680px] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-zinc-50 dark:bg-[#0d1016]">
          <div className="flex items-center gap-2.5 min-w-0">
            <GraduationCap className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-amber-300 truncate">
                Google Classroom
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {!needsAuth && userEmail
                  ? `Connected as ${userEmail}`
                  : 'Connect your Google account to view classes'}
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
              aria-label="Close Google Classroom"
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
            <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center mb-4">
              <GraduationCap className="w-7 h-7 text-sky-600 dark:text-sky-400" />
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              Connect Google Classroom
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mt-2 leading-relaxed">
              Sign in with Google to browse your courses, post and manage stream announcements,
              review coursework, open reference materials, view topics, and see class rosters.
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
            {/* Courses Sidebar */}
            <aside className="w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-white/10 flex flex-col bg-zinc-50/70 dark:bg-[#0e1118] max-h-48 sm:max-h-none">
              <div className="px-3 py-2.5 flex items-center justify-between border-b border-zinc-200 dark:border-white/10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Courses
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => token && void fetchCourses(token)}
                    disabled={coursesLoading}
                    aria-label="Refresh courses"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${coursesLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewCourseForm((v) => !v)}
                    aria-label="Create new course"
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showNewCourseForm && (
                <div className="p-2.5 border-b border-zinc-200 dark:border-white/10 space-y-2 bg-white dark:bg-[#141824]">
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    placeholder="Course name"
                    maxLength={120}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newCourseSection}
                    onChange={(e) => setNewCourseSection(e.target.value)}
                    placeholder="Section (optional)"
                    maxLength={80}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newCourseHeading}
                    onChange={(e) => setNewCourseHeading(e.target.value)}
                    placeholder="Heading (optional)"
                    maxLength={160}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0c0e14] focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowNewCourseForm(false)}
                      className="px-2 py-1 rounded text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newCourseName.trim()}
                      onClick={() =>
                        setPendingAction({
                          kind: 'create_course',
                          name: newCourseName.trim(),
                          section: newCourseSection.trim(),
                          descriptionHeading: newCourseHeading.trim(),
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
                {coursesLoading && courses.length === 0 ? (
                  <div className="space-y-2 p-2">
                    <div className="h-8 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                    <div className="h-8 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  </div>
                ) : courses.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 p-3 text-center">
                    No Google Classroom courses found.
                  </p>
                ) : (
                  courses.map((course) => {
                    const active = course.id === selectedCourseId;
                    return (
                      <button
                        key={course.id}
                        type="button"
                        onClick={() => setSelectedCourseId(course.id)}
                        className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                          active
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
                        <div className="min-w-0">
                          <div className="truncate">{course.name}</div>
                          {course.section && (
                            <div className="text-[10px] opacity-70 truncate">{course.section}</div>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Course Content Pane */}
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
                        (selectedCourseId
                          ? void fetchActiveTabData(token, selectedCourseId, activeTab)
                          : void fetchCourses(token))
                      }
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              {selectedCourse ? (
                <>
                  {/* Course Header */}
                  <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold truncate">{selectedCourse.name}</h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {[selectedCourse.section, selectedCourse.room, selectedCourse.enrollmentCode ? `Code: ${selectedCourse.enrollmentCode}` : '']
                          .filter(Boolean)
                          .join(' · ') || selectedCourse.courseState || 'Active course'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSafeExternalUrl(selectedCourse.alternateLink) && (
                        <a
                          href={selectedCourse.alternateLink}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-sky-600 dark:text-sky-400"
                          aria-label="Open course in Google Classroom"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          token && void fetchActiveTabData(token, selectedCourse.id, activeTab)
                        }
                        aria-label="Refresh course tab"
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${tabLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            kind: 'delete_course',
                            courseId: selectedCourse.id,
                            courseName: selectedCourse.name,
                          })
                        }
                        aria-label="Delete course"
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Tabs */}
                  <div className="px-3 py-2 border-b border-zinc-200 dark:border-white/10 flex items-center gap-1 overflow-x-auto shrink-0">
                    {tabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeTab === tab.id
                            ? 'bg-amber-500 text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {tab.icon}
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab Content */}
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                    {tabLoading ? (
                      <div className="space-y-2.5">
                        <div className="h-14 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse" />
                        <div className="h-14 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse w-4/5" />
                      </div>
                    ) : activeTab === 'stream' ? (
                      announcements.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                          No announcements in this course yet.
                        </p>
                      ) : (
                        announcements.map((a) => (
                          <div
                            key={a.id}
                            className="p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs leading-relaxed whitespace-pre-wrap break-words flex-1">
                                {a.text || '(No text)'}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'delete_announcement',
                                    courseId: selectedCourse.id,
                                    announcementId: a.id,
                                    preview: (a.text || '').slice(0, 80),
                                  })
                                }
                                aria-label="Delete announcement"
                                className="p-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="mt-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                              {formatDate(a.updateTime || a.creationTime)}
                              {a.state ? ` · ${a.state}` : ''}
                            </div>
                          </div>
                        ))
                      )
                    ) : activeTab === 'classwork' ? (
                      courseWork.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                          No classwork assignments found.
                        </p>
                      ) : (
                        courseWork.map((w) => (
                          <div
                            key={w.id}
                            className="p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-bold">{w.title}</h4>
                              {isSafeExternalUrl(w.alternateLink) && (
                                <a
                                  href={w.alternateLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-600 dark:text-sky-400"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                            {w.description && (
                              <p className="text-[11px] text-zinc-600 dark:text-zinc-300 line-clamp-2">
                                {w.description}
                              </p>
                            )}
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {[
                                w.workType,
                                typeof w.maxPoints === 'number' ? `${w.maxPoints} pts` : '',
                                w.dueDate ? `Due ${formatDueDate(w.dueDate)}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        ))
                      )
                    ) : activeTab === 'materials' ? (
                      materials.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                          No reference materials found.
                        </p>
                      ) : (
                        materials.map((m) => (
                          <div
                            key={m.id}
                            className="p-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-[#171b27] flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold truncate">{m.title}</h4>
                              {m.description && (
                                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5 line-clamp-2">
                                  {m.description}
                                </p>
                              )}
                            </div>
                            {isSafeExternalUrl(m.alternateLink) && (
                              <a
                                href={m.alternateLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-600 dark:text-sky-400 shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        ))
                      )
                    ) : activeTab === 'topics' ? (
                      topics.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                          No topics created in this course.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {topics.map((t) => (
                            <span
                              key={t.topicId}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#171b27] text-xs font-semibold"
                            >
                              <Tag className="w-3 h-3 text-amber-500" />
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="space-y-4">
                        <div>
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                            Teachers ({teachers.length})
                          </h4>
                          {teachers.length === 0 ? (
                            <p className="text-xs text-zinc-500">No teachers returned.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {teachers.map((t) => (
                                <div
                                  key={t.userId}
                                  className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#171b27] text-xs flex items-center justify-between"
                                >
                                  <span className="font-semibold">
                                    {t.profile?.name?.fullName || t.userId}
                                  </span>
                                  <span className="text-[11px] text-zinc-500">
                                    {t.profile?.emailAddress || ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                            Students ({students.length})
                          </h4>
                          {students.length === 0 ? (
                            <p className="text-xs text-zinc-500">No students returned.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {students.map((s) => (
                                <div
                                  key={s.userId}
                                  className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#171b27] text-xs flex items-center justify-between"
                                >
                                  <span className="font-semibold">
                                    {s.profile?.name?.fullName || s.userId}
                                  </span>
                                  <span className="text-[11px] text-zinc-500">
                                    {s.profile?.emailAddress || ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Announcement Composer on Stream Tab */}
                  {activeTab === 'stream' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draftAnnouncement.trim()) return;
                        setPendingAction({
                          kind: 'create_announcement',
                          courseId: selectedCourse.id,
                          courseName: selectedCourse.name,
                          text: draftAnnouncement.trim(),
                        });
                      }}
                      className="p-3 border-t border-zinc-200 dark:border-white/10 flex items-center gap-2 shrink-0 bg-zinc-50 dark:bg-[#0d1016]"
                    >
                      <input
                        type="text"
                        value={draftAnnouncement}
                        onChange={(e) => setDraftAnnouncement(e.target.value)}
                        placeholder={`Post announcement to ${selectedCourse.name}...`}
                        maxLength={4000}
                        className="flex-1 px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#171b27] focus:outline-none focus:border-amber-500"
                      />
                      <button
                        type="submit"
                        disabled={!draftAnnouncement.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white transition-colors shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Post
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400 text-center">
                  {coursesLoading
                    ? 'Loading Google Classroom courses...'
                    : 'Select a course on the left or create a new one.'}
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
                {pendingAction.kind === 'create_course' &&
                  `Create course "${pendingAction.name}"?`}
                {pendingAction.kind === 'delete_course' &&
                  `Delete course "${pendingAction.courseName}"?`}
                {pendingAction.kind === 'create_announcement' &&
                  `Post announcement to "${pendingAction.courseName}"?`}
                {pendingAction.kind === 'delete_announcement' &&
                  'Delete this announcement?'}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 break-words leading-relaxed">
                {pendingAction.kind === 'create_course' &&
                  'This creates a new Google Classroom course owned by your account.'}
                {pendingAction.kind === 'delete_course' &&
                  'This permanently deletes the course and cannot be undone.'}
                {pendingAction.kind === 'create_announcement' && `"${pendingAction.text}"`}
                {pendingAction.kind === 'delete_announcement' &&
                  `Preview: "${pendingAction.preview}". This action cannot be undone.`}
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
                    pendingAction.kind === 'delete_course' ||
                    pendingAction.kind === 'delete_announcement'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-sky-600 hover:bg-sky-500'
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
