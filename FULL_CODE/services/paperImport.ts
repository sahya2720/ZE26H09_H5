import { API_BASE_URL } from '@/services/api';
import type { Referral, Visit } from '@/types';

export interface PaperExtractedFields {
  date: string;
  village: string;
  householdId: string;
  memberName: string;
  visitStatus: string;
  followupStatus: string;
  followupDate: string;
  referral: string;
  notes: string;
  emergencyFlag: boolean;
  rawText: string;
}

export interface PaperMatchResult {
  matched: boolean;
  confidence: 'high' | 'medium' | 'low';
  confidenceScore?: number;
  matchReason: string;
  householdId: string;
  householdName: string;
  village: string;
  memberId?: string | null;
  memberName: string;
  needsConfirmation: boolean;
}

export interface PaperExtractResponse {
  provider: string;
  extracted: PaperExtractedFields;
  match: PaperMatchResult;
  fingerprint: string;
}

export type PaperChangeType =
  | 'New record'
  | 'Visit completed'
  | 'Follow-up completed'
  | 'Follow-up date changed'
  | 'Referral update'
  | 'No change'
  | 'Needs review';

export interface PaperChangeDetection {
  changeType: PaperChangeType;
  summary: string;
  isDuplicate: boolean;
  targetVisitId?: string;
}

export interface PaperImportHistoryItem {
  id: string;
  fingerprint: string;
  importedAt: string;
  householdId: string;
  memberName: string;
  village: string;
  changeType: PaperChangeType;
  summary: string;
  emergencyFlag: boolean;
}

export async function extractPaperRecordOnline(
  imageBase64: string,
  mimeType = 'image/jpeg',
  rawTextOverride?: string
): Promise<PaperExtractResponse> {
  const res = await fetch(`${API_BASE_URL}/api/paper-import/extract`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64,
      mimeType,
      rawTextOverride,
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Extraction failed (${res.status})`);
  }
  return (await res.json()) as PaperExtractResponse;
}

export function detectPaperRecordChanges(
  extracted: PaperExtractedFields,
  match: PaperMatchResult,
  visits: Visit[],
  referrals: Referral[],
  history: PaperImportHistoryItem[],
  fingerprint: string
): PaperChangeDetection {
  if (history.some((h) => h.fingerprint === fingerprint)) {
    return {
      changeType: 'No change',
      summary: 'Duplicate paper record detected — already imported previously.',
      isDuplicate: true,
    };
  }

  if (match.needsConfirmation && !match.matched) {
    return {
      changeType: 'Needs review',
      summary: 'Low-confidence or unmatched record — ASHA confirmation required before updating.',
      isDuplicate: false,
    };
  }

  const hhId = (match.householdId || extracted.householdId || '').toUpperCase();
  const targetNames = [match.memberName, extracted.memberName]
    .map((s) => (s || '').trim().toLowerCase())
    .filter(Boolean);
  const hhVisits = visits.filter((v) => v.householdId.toUpperCase() === hhId);
  const matchingVisit =
    hhVisits.find((v) =>
      targetNames.some(
        (n) => v.patientName.toLowerCase().includes(n) || n.includes(v.patientName.toLowerCase())
      )
    ) || (hhVisits.length === 1 ? hhVisits[0] : hhVisits.find((v) => !v.completed));

  if (extracted.referral.trim()) {
    const dupRef = referrals.some(
      (r) =>
        (r.householdId || '').toUpperCase() === hhId.toUpperCase() &&
        r.reason.toLowerCase().includes(extracted.referral.toLowerCase())
    );
    if (!dupRef) {
      return {
        changeType: 'Referral update',
        summary: `New referral indication detected: ${extracted.referral}`,
        isDuplicate: false,
        targetVisitId: matchingVisit?.id,
      };
    }
  }

  if (matchingVisit) {
    const wantCompleted =
      /\b(completed|done|visited)\b/i.test(extracted.visitStatus) ||
      /\b(completed|done)\b/i.test(extracted.followupStatus);
    if (wantCompleted && !matchingVisit.completed) {
      return {
        changeType: /\b(completed|done)\b/i.test(extracted.followupStatus)
          ? 'Follow-up completed'
          : 'Visit completed',
        summary: `Visit Pending → Completed for ${matchingVisit.patientName} (${hhId}).`,
        isDuplicate: false,
        targetVisitId: matchingVisit.id,
      };
    }
    if (/completed|done/i.test(extracted.followupStatus)) {
      return {
        changeType: 'Follow-up completed',
        summary: `Record completed follow-up for ${matchingVisit.patientName} (${hhId}).`,
        isDuplicate: false,
        targetVisitId: matchingVisit.id,
      };
    }
    if (extracted.followupDate && matchingVisit.due_date && extracted.followupDate !== matchingVisit.due_date) {
      return {
        changeType: 'Follow-up date changed',
        summary: `Update follow-up date from ${matchingVisit.due_date} to ${extracted.followupDate}.`,
        isDuplicate: false,
        targetVisitId: matchingVisit.id,
      };
    }
    if (match.needsConfirmation) {
      return {
        changeType: 'Needs review',
        summary: 'Partial match — please confirm household/member before saving.',
        isDuplicate: false,
        targetVisitId: matchingVisit.id,
      };
    }
    return {
      changeType: 'No change',
      summary: `Visit for ${matchingVisit.patientName} (${hhId}) is already up to date.`,
      isDuplicate: false,
      targetVisitId: matchingVisit.id,
    };
  }

  return {
    changeType: 'New record',
    summary: `Create new completed field visit record for ${match.memberName || extracted.memberName || hhId}.`,
    isDuplicate: false,
  };
}
