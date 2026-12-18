import { Card, PrimaryButton, ScreenHeader, SectionTitle } from '@/components/ui';
import {
  detectPaperRecordChanges,
  extractPaperRecordOnline,
  type PaperChangeDetection,
  type PaperExtractedFields,
  type PaperMatchResult,
} from '@/services/paperImport';
import { useAppStore } from '@/store/appStore';
import { palette, radius, spacing } from '@/theme';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  History,
  Upload,
  WifiOff,
  XCircle,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function PaperImportScreen() {
  const {
    isOnline,
    visits,
    referrals,
    toggleVisitCompleted,
    updateVisitNotes,
    addVisit,
    addReferral,
    paperImportHistory,
    addPaperImportHistory,
  } = useAppStore();

  const [imageName, setImageName] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [extracted, setExtracted] = useState<PaperExtractedFields | null>(null);
  const [match, setMatch] = useState<PaperMatchResult | null>(null);
  const [fingerprint, setFingerprint] = useState<string>('');
  const [lowConfConfirmed, setLowConfConfirmed] = useState(false);

  const changeInfo: PaperChangeDetection | null = useMemo(() => {
    if (!extracted || !match || !fingerprint) return null;
    return detectPaperRecordChanges(extracted, match, visits, referrals, paperImportHistory, fingerprint);
  }, [extracted, match, fingerprint, visits, referrals, paperImportHistory]);

  const handlePickWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      setErrorMsg('Camera/file upload is available on web browser in this build.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      setImageName(file.name);
      setMimeType(file.type || 'image/jpeg');
      setErrorMsg(null);
      setStatusMsg(null);
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        setImageBase64(res);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const handleExtract = async () => {
    if (!isOnline) {
      setErrorMsg('Online mode is required for Paper-to-Digital OCR extraction.');
      return;
    }
    if (!imageBase64) {
      setErrorMsg('Please take or upload a photo of the paper record first.');
      return;
    }
    setIsExtracting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setLowConfConfirmed(false);
    try {
      const res = await extractPaperRecordOnline(imageBase64, mimeType);
      setExtracted(res.extracted);
      setMatch(res.match);
      setFingerprint(res.fingerprint);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extract paper record.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleCancel = () => {
    setExtracted(null);
    setMatch(null);
    setFingerprint('');
    setLowConfConfirmed(false);
    setStatusMsg('Import cancelled — no records were modified.');
  };

  const handleConfirmUpdate = () => {
    if (!extracted || !match || !changeInfo) return;
    if (changeInfo.isDuplicate) {
      setErrorMsg('Duplicate record prevented — this paper record was already imported.');
      return;
    }
    if (match.needsConfirmation && !lowConfConfirmed) {
      setErrorMsg('Low-confidence match: please check the confirmation box before updating.');
      return;
    }

    const hhId = match.householdId || extracted.householdId || 'HH-PAPER';
    const member = match.memberName || extracted.memberName || 'Household Member';
    const village = match.village || extracted.village || 'Chandrapuri';

    if (changeInfo.targetVisitId) {
      if (changeInfo.changeType === 'Visit completed' || changeInfo.changeType === 'Follow-up completed') {
        toggleVisitCompleted(changeInfo.targetVisitId, extracted.notes || 'Updated via Paper Import');
      } else if (extracted.notes) {
        updateVisitNotes(changeInfo.targetVisitId, extracted.notes);
      }
    } else if (changeInfo.changeType === 'New record' || changeInfo.changeType === 'Needs review') {
      addVisit({
        id: `vis-paper-${Date.now()}`,
        householdId: hhId,
        householdName: match.householdName || member,
        village,
        patientName: member,
        type: 'ANC Checkup',
        priority: extracted.emergencyFlag ? 'high' : 'medium',
        time: extracted.date || 'Paper Import',
        completed: /completed|done|visited/i.test(extracted.visitStatus),
        notes: extracted.notes || 'Imported from paper record',
        due_date: extracted.followupDate || undefined,
      });
    }

    if (extracted.referral.trim()) {
      addReferral({
        id: `ref-paper-${Date.now()}`,
        patientName: member,
        age: 25,
        category: 'ANC',
        householdId: hhId,
        village,
        reason: extracted.referral.trim(),
        priority: extracted.emergencyFlag ? 'high' : 'medium',
        destination: 'Chandrapuri District Hospital',
        status: 'pending',
        createdAt: extracted.date || new Date().toISOString().slice(0, 10),
        notes: extracted.notes,
      });
    }

    addPaperImportHistory({
      id: `imp-${Date.now()}`,
      fingerprint,
      importedAt: new Date().toLocaleString(),
      householdId: hhId,
      memberName: member,
      village,
      changeType: changeInfo.changeType,
      summary: changeInfo.summary,
      emergencyFlag: extracted.emergencyFlag,
    });

    setExtracted(null);
    setMatch(null);
    setFingerprint('');
    setImageBase64(null);
    setImageName(null);
    setLowConfConfirmed(false);
    setStatusMsg(`Confirmed & updated (${changeInfo.changeType}) for ${member} (${hhId}).`);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        title="Import Paper Record"
        subtitle="Online OCR extraction · Review & confirm before updating"
      />

      {!isOnline ? (
        <Card style={styles.offlineBanner}>
          <WifiOff size={18} color="#B45309" />
          <Text style={styles.offlineText}>
            Online mode required for Paper-to-Digital OCR import. Switch to Online in Profile to extract paper records.
          </Text>
        </Card>
      ) : null}

      {errorMsg ? (
        <Card style={styles.errorBanner}>
          <XCircle size={16} color="#DC2626" />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </Card>
      ) : null}

      {statusMsg ? (
        <Card style={styles.successBanner}>
          <CheckCircle2 size={16} color="#0F766E" />
          <Text style={styles.successText}>{statusMsg}</Text>
        </Card>
      ) : null}

      <Card style={styles.uploadCard}>
        <Text style={styles.cardTitle}>1. Take or Upload Paper Photo</Text>
        <View style={styles.uploadActions}>
          <TouchableOpacity style={styles.pickBtn} onPress={handlePickWebFile} activeOpacity={0.85}>
            <Camera size={16} color={palette.primary} />
            <Text style={styles.pickBtnText}>{imageName ? `Selected: ${imageName}` : 'Take / Upload Photo'}</Text>
            <Upload size={14} color={palette.primary} />
          </TouchableOpacity>
        </View>
        <PrimaryButton
          label={isExtracting ? 'Extracting via Online OCR…' : 'Extract Information'}
          onPress={() => {
            if (!isOnline || !imageBase64 || isExtracting) return;
            void handleExtract();
          }}
          style={!isOnline || !imageBase64 || isExtracting ? { opacity: 0.5 } : undefined}
        />
      </Card>

      {extracted && match && changeInfo ? (
        <Card style={styles.reviewCard}>
          <Text style={styles.cardTitle}>2. Review Extracted Information</Text>

          {extracted.emergencyFlag ? (
            <View style={styles.emergFlag}>
              <AlertTriangle size={16} color="#FFFFFF" />
              <Text style={styles.emergFlagText}>
                Emergency-related sign detected in paper note! Review urgently and use Emergency / 108 if needed.
              </Text>
            </View>
          ) : null}

          <View style={styles.matchBox}>
            <Text style={styles.matchTitle}>
              Register Match: {match.confidence.toUpperCase()} CONFIDENCE
              {typeof match.confidenceScore === 'number' ? ` (${match.confidenceScore}%)` : ''}
            </Text>
            <Text style={styles.matchSub}>
              Extracted: {extracted.memberName || '—'} · {extracted.village || '—'} · {extracted.householdId || '—'}
            </Text>
            <Text style={styles.matchSub}>
              Matched: {match.memberName || '—'} — {match.village || '—'} — {match.householdId || 'Unmatched'}
            </Text>
            <Text style={styles.matchSub}>{match.matchReason}</Text>
          </View>

          <View style={styles.changeBox}>
            <Text style={styles.changeTitle}>Change: {changeInfo.changeType}</Text>
            <Text style={styles.changeSub}>{changeInfo.summary}</Text>
          </View>

          <Text style={styles.fieldLabel}>Household ID</Text>
          <TextInput
            style={styles.input}
            value={extracted.householdId}
            onChangeText={(v) => setExtracted({ ...extracted, householdId: v })}
          />
          <Text style={styles.fieldLabel}>Member Name</Text>
          <TextInput
            style={styles.input}
            value={extracted.memberName}
            onChangeText={(v) => setExtracted({ ...extracted, memberName: v })}
          />
          <Text style={styles.fieldLabel}>Village</Text>
          <TextInput
            style={styles.input}
            value={extracted.village}
            onChangeText={(v) => setExtracted({ ...extracted, village: v })}
          />
          <Text style={styles.fieldLabel}>Visit Status / Follow-up Date</Text>
          <TextInput
            style={styles.input}
            value={`${extracted.visitStatus}${extracted.followupDate ? ` · Next: ${extracted.followupDate}` : ''}`}
            onChangeText={(v) => setExtracted({ ...extracted, visitStatus: v })}
          />
          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput
            style={[styles.input, { minHeight: 54 }]}
            multiline
            value={extracted.notes}
            onChangeText={(v) => setExtracted({ ...extracted, notes: v })}
          />

          {match.needsConfirmation ? (
            <TouchableOpacity
              style={styles.confirmCheckRow}
              onPress={() => setLowConfConfirmed((v) => !v)}
              activeOpacity={0.85}
            >
              <View style={[styles.checkbox, lowConfConfirmed && styles.checkboxChecked]} />
              <Text style={styles.confirmCheckText}>
                I confirm this low-confidence match is correct for updating.
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.85}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Confirm & Update"
                onPress={() => {
                  if (changeInfo.isDuplicate) return;
                  handleConfirmUpdate();
                }}
                style={changeInfo.isDuplicate ? { opacity: 0.5 } : undefined}
              />
            </View>
          </View>
        </Card>
      ) : null}

      <SectionTitle>Import History</SectionTitle>
      {paperImportHistory.length === 0 ? (
        <Card style={styles.emptyCard}>
          <History size={18} color={palette.textTertiary} />
          <Text style={styles.emptyText}>No paper records imported yet.</Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {paperImportHistory.map((h) => (
            <Card key={h.id} style={styles.historyCard}>
              <View style={styles.historyTop}>
                <FileText size={14} color={palette.primary} />
                <Text style={styles.historyTitle}>
                  {h.memberName} ({h.householdId}) · {h.village}
                </Text>
              </View>
              <Text style={styles.historySub}>
                {h.changeType} — {h.summary}
              </Text>
              <Text style={styles.historyTime}>{h.importedAt}</Text>
            </Card>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  offlineBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, backgroundColor: '#FEF3C7' },
  offlineText: { flex: 1, fontSize: 13, color: '#92400E', fontWeight: '600' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.sm, backgroundColor: '#FEE2E2' },
  errorText: { flex: 1, fontSize: 13, color: '#991B1B', fontWeight: '600' },
  successBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.sm, backgroundColor: '#CCFBF1' },
  successText: { flex: 1, fontSize: 13, color: '#0F766E', fontWeight: '600' },
  uploadCard: { padding: spacing.md, gap: spacing.sm },
  cardTitle: { fontSize: 15, fontWeight: '700', color: palette.textPrimary },
  uploadActions: { flexDirection: 'row', gap: spacing.xs },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.primary,
    backgroundColor: '#EEF2FF',
  },
  pickBtnText: { fontSize: 13, fontWeight: '700', color: palette.primary },
  reviewCard: { padding: spacing.md, gap: spacing.xs },
  emergFlag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  emergFlagText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  matchBox: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: palette.border },
  matchTitle: { fontSize: 12, fontWeight: '700', color: palette.primary },
  matchSub: { fontSize: 12, color: palette.textSecondary, marginTop: 2 },
  changeBox: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: '#EEF2FF' },
  changeTitle: { fontSize: 13, fontWeight: '700', color: palette.primaryDark },
  changeSub: { fontSize: 12, color: palette.textPrimary, marginTop: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: palette.textSecondary, marginTop: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: palette.textPrimary,
  },
  confirmCheckRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 2, borderColor: palette.primary },
  checkboxChecked: { backgroundColor: palette.primary },
  confirmCheckText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#B45309' },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: palette.textPrimary },
  emptyCard: { padding: spacing.lg, alignItems: 'center', gap: 6 },
  emptyText: { fontSize: 13, color: palette.textSecondary },
  list: { gap: spacing.xs },
  historyCard: { padding: spacing.sm, gap: 3 },
  historyTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyTitle: { fontSize: 13, fontWeight: '700', color: palette.textPrimary, flex: 1 },
  historySub: { fontSize: 12, color: palette.textSecondary },
  historyTime: { fontSize: 11, color: palette.textTertiary },
});
