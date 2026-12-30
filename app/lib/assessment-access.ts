export const ASSESSMENT_SESSION_KEY = 'freedomAuditSession';

export type AssessmentSession = {
  assessmentId: string;
  accessToken: string;
  email: string;
  clientName: string;
};

export function readAssessmentSession(): AssessmentSession | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(ASSESSMENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AssessmentSession>;
    if (!parsed.assessmentId || !parsed.accessToken || !parsed.email) return null;
    return {
      assessmentId: parsed.assessmentId,
      accessToken: parsed.accessToken,
      email: parsed.email,
      clientName: parsed.clientName || '',
    };
  } catch {
    return null;
  }
}

export function writeAssessmentSession(session: AssessmentSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ASSESSMENT_SESSION_KEY, JSON.stringify(session));
}

export function clearAssessmentSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ASSESSMENT_SESSION_KEY);
}
