import { Card, ScreenHeader, SectionTitle } from '@/components/ui';
import { useAppStore } from '@/store/appStore';
import { palette, radius, spacing } from '@/theme';
import { AlertTriangle, Bell, Building2, CheckCircle2, HeartHandshake, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type NotifStatus = 'New' | 'Pending' | 'Completed';
type NotifSource = 'public' | 'authority';

interface AshaMockNotification {
  id: string;
  source: NotifSource;
  type: string;
  region: string;
  message: string;
  priority: 'Urgent' | 'High' | 'Routine';
  status: NotifStatus;
  time: string;
}

const INITIAL_ASHA_NOTIFICATIONS: AshaMockNotification[] = [
  {
    id: 'an-1',
    source: 'public',
    type: 'Emergency Reported',
    region: 'Amrapur · Chandrapuri North',
    message: 'Citizen Sita Devi reported severe headache and dizziness (Month 7 ANC). Immediate follow-up or 108/102 referral needed.',
    priority: 'Urgent',
    status: 'New',
    time: 'Today · 10:15 AM',
  },
  {
    id: 'an-2',
    source: 'authority',
    type: 'Pregnancy Kit Instruction',
    region: 'Chandrapuri North (Amrapur, Dhanpura)',
    message: 'Distribute Trimester-3 Delivery & Maternal Nutrition Kits to all eligible 7–9 month pregnant women before Friday.',
    priority: 'High',
    status: 'Pending',
    time: 'Today · 9:00 AM',
  },
  {
    id: 'an-3',
    source: 'public',
    type: 'Kit Not Received',
    region: 'Belwadi Tola · Chandrapuri East',
    message: 'Beneficiary Meena Kumari reported: "I have not received my IFA + Calcium kit."',
    priority: 'High',
    status: 'New',
    time: 'Today · 8:40 AM',
  },
  {
    id: 'an-4',
    source: 'authority',
    type: 'Nutrition Intervention',
    region: 'Chandrapuri East (Belwadi Tola, Kesarganj)',
    message: 'Nutrition intervention kits required for identified malnutrition-risk households (MUAC < 12.5 cm). Complete follow-up within 6 days.',
    priority: 'High',
    status: 'Pending',
    time: 'Yesterday · 4:30 PM',
  },
  {
    id: 'an-5',
    source: 'public',
    type: 'Assistance Requested',
    region: 'Kesarganj',
    message: 'Patient requested a home visit for newborn feeding and umbilical cord care guidance.',
    priority: 'Routine',
    status: 'Pending',
    time: 'Yesterday · 2:15 PM',
  },
  {
    id: 'an-6',
    source: 'public',
    type: 'Kit Received',
    region: 'Amrapur',
    message: 'Beneficiary Radha Devi confirmed: "I received my maternal nutrition kit."',
    priority: 'Routine',
    status: 'Completed',
    time: 'Yesterday · 11:00 AM',
  },
  {
    id: 'an-7',
    source: 'authority',
    type: 'Distribution Deadline Reminder',
    region: 'Navagaon Khurd & Sitapahari',
    message: 'Submit weekly pregnancy-kit distribution count and priority beneficiary follow-up status by Monday 5:00 PM.',
    priority: 'Routine',
    status: 'Pending',
    time: '2 days ago',
  },
];

function statusColors(status: NotifStatus): { bg: string; fg: string } {
  if (status === 'New') return { bg: '#FEE2E2', fg: '#B91C1C' };
  if (status === 'Pending') return { bg: '#FEF3C7', fg: '#B45309' };
  return { bg: '#CCFBF1', fg: '#0F766E' };
}

export default function AshaNotificationsScreen() {
  const { activeAsha } = useAppStore();
  const [items, setItems] = useState<AshaMockNotification[]>(INITIAL_ASHA_NOTIFICATIONS);

  const markCompleted = (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'Completed' } : it)));
  };

  const publicItems = items.filter((i) => i.source === 'public');
  const authorityItems = items.filter((i) => i.source === 'authority');
  const openCount = items.filter((i) => i.status !== 'Completed').length;

  const renderItem = (item: AshaMockNotification) => {
    const sc = statusColors(item.status);
    return (
      <Card key={item.id} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.typeRow}>
            {item.priority === 'Urgent' ? (
              <AlertTriangle size={14} color="#DC2626" />
            ) : item.source === 'authority' ? (
              <Building2 size={14} color={palette.primary} />
            ) : (
              <HeartHandshake size={14} color={palette.primary} />
            )}
            <Text style={[styles.typeText, item.priority === 'Urgent' && { color: '#DC2626' }]}>
              {item.type}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: sc.bg }]}>
            <Text style={[styles.badgeText, { color: sc.fg }]}>{item.status}</Text>
          </View>
        </View>

        <View style={styles.regionRow}>
          <MapPin size={12} color={palette.textSecondary} />
          <Text style={styles.regionText}>{item.region}</Text>
        </View>

        <Text style={styles.msgText}>{item.message}</Text>

        <View style={styles.footerRow}>
          <Text style={styles.timeText}>
            {item.priority} · {item.time}
          </Text>
          {item.status !== 'Completed' ? (
            <TouchableOpacity
              style={styles.doneBtn}
              onPress={() => markCompleted(item.id)}
              activeOpacity={0.85}
            >
              <CheckCircle2 size={13} color={palette.primaryDark} />
              <Text style={styles.doneBtnText}>Mark Completed</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Card>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title="Notifications"
        subtitle={`${activeAsha.name} · ${activeAsha.villages.join(', ')}`}
      />

      <Card style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryIcon}>
            <Bell size={18} color={palette.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>
              {openCount} active notification{openCount === 1 ? '' : 's'}
            </Text>
            <Text style={styles.summarySub}>
              Citizen reports &amp; block health instructions for your area
            </Text>
          </View>
        </View>
      </Card>

      <SectionTitle>From Public / Patients</SectionTitle>
      <View style={styles.list}>{publicItems.map(renderItem)}</View>

      <SectionTitle>From Government Authority</SectionTitle>
      <View style={styles.list}>{authorityItems.map(renderItem)}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  summaryCard: { padding: spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summaryIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: { fontSize: 15, fontWeight: '700', color: palette.textPrimary },
  summarySub: { fontSize: 12, color: palette.textSecondary, marginTop: 2 },
  list: { gap: spacing.sm },
  card: { padding: spacing.md, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  typeText: { fontSize: 13, fontWeight: '700', color: palette.primary },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  regionRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  regionText: { fontSize: 12, fontWeight: '600', color: palette.textSecondary },
  msgText: { fontSize: 13, color: palette.textPrimary, lineHeight: 19 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: { fontSize: 11, color: palette.textTertiary },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  doneBtnText: { fontSize: 12, fontWeight: '700', color: palette.primaryDark },
});
