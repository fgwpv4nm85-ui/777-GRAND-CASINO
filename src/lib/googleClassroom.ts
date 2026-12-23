import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase/config';

export const CLASSROOM_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/classroom.addons.student',
  'https://www.googleapis.com/auth/classroom.addons.teacher',
  'https://www.googleapis.com/auth/classroom.announcements',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.me.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
  'https://www.googleapis.com/auth/classroom.profile.photos',
  'https://www.googleapis.com/auth/classroom.push-notifications',
  'https://www.googleapis.com/auth/classroom.rosters',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.students.readonly',
  'https://www.googleapis.com/auth/classroom.topics',
  'https://www.googleapis.com/auth/classroom.topics.readonly',
];

const CLASSROOM_API_BASE = 'https://classroom.googleapis.com/v1';

// Reuse existing Firebase Auth instance with dedicated Classroom provider
const classroomProvider = new GoogleAuthProvider();
for (const scope of CLASSROOM_SCOPES) {
  classroomProvider.addScope(scope);
}
classroomProvider.setCustomParameters({ prompt: 'consent' });

// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let cachedClassroomAccessToken: string | null = null;
let cachedClassroomUser: User | null = null;
let isSigningIn = false;

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  room?: string;
  courseState?: string;
  enrollmentCode?: string;
  alternateLink?: string;
}

export interface ClassroomAnnouncement {
  id: string;
  text?: string;
  state?: string;
  creationTime?: string;
  updateTime?: string;
  alternateLink?: string;
}

export interface ClassroomCourseWork {
  id: string;
  title: string;
  description?: string;
  workType?: string;
  state?: string;
  maxPoints?: number;
  alternateLink?: string;
  dueDate?: { year?: number; month?: number; day?: number };
}

export interface ClassroomMaterial {
  id: string;
  title: string;
  description?: string;
  state?: string;
  alternateLink?: string;
  updateTime?: string;
}

export interface ClassroomTopic {
  topicId: string;
  name: string;
  updateTime?: string;
}

export interface ClassroomRosterMember {
  userId: string;
  profile?: {
    id?: string;
    name?: { fullName?: string };
    emailAddress?: string;
  };
}

export class ClassroomApiError extends Error {
  status: number;
  isAuthError: boolean;

  constructor(message: string, status: number, isAuthError = false) {
    super(message);
    this.name = 'ClassroomApiError';
    this.status = status;
    this.isAuthError = isAuthError;
  }
}

export function subscribeClassroomAuth(
  onUpdate: (user: User | null, token: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedClassroomAccessToken && cachedClassroomUser?.uid === user.uid) {
        onUpdate(user, cachedClassroomAccessToken);
      } else if (!isSigningIn) {
        cachedClassroomAccessToken = null;
        cachedClassroomUser = null;
        onUpdate(user, null);
      }
    } else {
      cachedClassroomAccessToken = null;
      cachedClassroomUser = null;
      onUpdate(null, null);
    }
  });
}

export function clearCachedClassroomAccessToken(): void {
  cachedClassroomAccessToken = null;
  cachedClassroomUser = null;
}

export async function connectGoogleClassroom(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, classroomProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Could not obtain a Google Classroom access token. Please try signing in again.'
      );
    }
    cachedClassroomAccessToken = credential.accessToken;
    cachedClassroomUser = result.user;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

async function classroomRequest<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${CLASSROOM_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.ok) {
    if (res.status === 204) return {} as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  let errorMessage = `Google Classroom API error (HTTP ${res.status})`;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body?.error?.message) {
      errorMessage = body.error.message;
    }
  } catch {
    // Keep generic HTTP error message
  }

  const isAuthError = res.status === 401;
  if (isAuthError) {
    clearCachedClassroomAccessToken();
  }
  throw new ClassroomApiError(errorMessage, res.status, isAuthError);
}

export async function listCourses(token: string): Promise<ClassroomCourse[]> {
  const data = await classroomRequest<{ courses?: ClassroomCourse[] }>(
    token,
    '/courses?pageSize=50'
  );
  return Array.isArray(data.courses) ? data.courses : [];
}

export async function createCourse(
  token: string,
  name: string,
  section?: string,
  descriptionHeading?: string
): Promise<ClassroomCourse> {
  return classroomRequest<ClassroomCourse>(token, '/courses', {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim().slice(0, 120),
      section: section?.trim().slice(0, 80) || undefined,
      descriptionHeading: descriptionHeading?.trim().slice(0, 160) || undefined,
      ownerId: 'me',
    }),
  });
}

export async function deleteCourse(token: string, courseId: string): Promise<void> {
  await classroomRequest<Record<string, never>>(
    token,
    `/courses/${encodeURIComponent(courseId)}`,
    { method: 'DELETE' }
  );
}

export async function listAnnouncements(
  token: string,
  courseId: string
): Promise<ClassroomAnnouncement[]> {
  const data = await classroomRequest<{ announcements?: ClassroomAnnouncement[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/announcements?pageSize=30`
  );
  return Array.isArray(data.announcements) ? data.announcements : [];
}

export async function createAnnouncement(
  token: string,
  courseId: string,
  text: string
): Promise<ClassroomAnnouncement> {
  return classroomRequest<ClassroomAnnouncement>(
    token,
    `/courses/${encodeURIComponent(courseId)}/announcements`,
    {
      method: 'POST',
      body: JSON.stringify({ text: text.trim() }),
    }
  );
}

export async function deleteAnnouncement(
  token: string,
  courseId: string,
  announcementId: string
): Promise<void> {
  await classroomRequest<Record<string, never>>(
    token,
    `/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseWork(
  token: string,
  courseId: string
): Promise<ClassroomCourseWork[]> {
  const data = await classroomRequest<{ courseWork?: ClassroomCourseWork[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=30`
  );
  return Array.isArray(data.courseWork) ? data.courseWork : [];
}

export async function listCourseWorkMaterials(
  token: string,
  courseId: string
): Promise<ClassroomMaterial[]> {
  const data = await classroomRequest<{ courseWorkMaterial?: ClassroomMaterial[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials?pageSize=30`
  );
  return Array.isArray(data.courseWorkMaterial) ? data.courseWorkMaterial : [];
}

export async function listTopics(token: string, courseId: string): Promise<ClassroomTopic[]> {
  const data = await classroomRequest<{ topic?: ClassroomTopic[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/topics?pageSize=30`
  );
  return Array.isArray(data.topic) ? data.topic : [];
}

export async function listCourseStudents(
  token: string,
  courseId: string
): Promise<ClassroomRosterMember[]> {
  const data = await classroomRequest<{ students?: ClassroomRosterMember[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/students?pageSize=50`
  );
  return Array.isArray(data.students) ? data.students : [];
}

export async function listCourseTeachers(
  token: string,
  courseId: string
): Promise<ClassroomRosterMember[]> {
  const data = await classroomRequest<{ teachers?: ClassroomRosterMember[] }>(
    token,
    `/courses/${encodeURIComponent(courseId)}/teachers?pageSize=20`
  );
  return Array.isArray(data.teachers) ? data.teachers : [];
}

export function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
