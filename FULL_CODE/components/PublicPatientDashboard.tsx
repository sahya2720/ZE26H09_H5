import { Card, SectionTitle } from '@/components/ui';
import { useAppStore } from '@/store/appStore';
import { palette, radius, shadow, spacing } from '@/theme';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  HeartHandshake,
  HeartPulse,
  HelpCircle,
  Home,
  LogOut,
  Package,
  PackageCheck,
  PackageX,
  PhoneCall,
  Send,
  User,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type PublicTab = 'home' | 'notifications' | 'health' | 'kits' | 'emergency' | 'profile';

function Badge({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Text style={{ fontSize: 11, fontWeight: '700', color: fg }}>{label}</Text>
    </View>
  );
}

export function PublicPatientDashboard() {
  const { width } = useWindowDimensions();
  const isWide = width >= 860;
  const { publicNotifications, publicReports, submitPublicReport, endSession } = useAppStore();
  const [activeTab, setActiveTab] = useState<PublicTab>('home');
  const [noteInput, setNoteInput] = useState('');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const unreadCount = publicNotifications.filter((n) => n.unread).length;

  const navItems: { id: PublicTab; label: string; Icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'notifications', label: 'Notifications', Icon: Bell, badge: unreadCount },
    { id: 'health', label: 'My Health', Icon: HeartPulse },
    { id: 'kits', label: 'Health Kits', Icon: Package },
    { id: 'emergency', label: 'Emergency', Icon: AlertTriangle },
    { id: 'profile', label: 'Profile', Icon: User },
  ];

  const handleQuickAction = (
    type: 'emergency' | 'kit_received' | 'kit_not_received' | 'assistance' | 'health_update',
    label: string,
    defaultNote: string
  ) => {
    const finalNote = noteInput.trim() || defaultNote;
    submitPublicReport(type, label, finalNote);
    setNoteInput('');
    if (type === 'emergency') {
      setBannerMsg('Emergency alert logged. If this is a real emergency, call 108 / 102 immediately.');
    } else {
      setBannerMsg(`Update sent: "${label}". Your local ASHA worker will be notified.`);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={[styles.shell, { flexDirection: isWide ? 'row' : 'column' }]}>
        {isWide ? (
          <View style={styles.sidebar}>
            <View style={styles.brandBlock}>
              <View style={styles.rolePill}>
                <HeartHandshake size={14} color={palette.primary} />
                <Text style={styles.rolePillText}>Citizen Health Portal</Text>
              </View>
              <Text style={styles.brandTitle}>Swasthya Saathi</Text>
              <Text style={styles.brandSub}>Sita Devi · Amrapur</Text>
            </View>

            <View style={styles.navList}>
              {navItems.map(({ id, label, Icon, badge }) => {
                const active = activeTab === id;
                const isEmerg = id === 'emergency';
                return (
                  <TouchableOpacity
                    key={id}
                    style={[
                      styles.navItem,
                      active && (isEmerg ? styles.navItemEmerg : styles.navItemActive),
                    ]}
                    onPress={() => setActiveTab(id)}
                    activeOpacity={0.85}
                  >
                    <Icon
                      size={18}
                      color={active ? '#FFFFFF' : isEmerg ? '#DC2626' : palette.textSecondary}
                    />
                    <Text
                      style={[
                        styles.navLabel,
                        active && styles.navLabelActive,
                        !active && isEmerg && { color: '#DC2626' },
                      ]}
                    >
                      {label}
                    </Text>
                    {badge && badge > 0 ? (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{badge}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={styles.switchBtn} onPress={endSession} activeOpacity={0.85}>
              <LogOut size={15} color={palette.textPrimary} />
              <Text style={styles.switchBtnText}>Switch Role</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.mobileHeader}>
            <View style={styles.mobileTopRow}>
              <View>
                <Text style={styles.brandTitle}>Swasthya Saathi · Citizen</Text>
                <Text style={styles.brandSub}>Sita Devi · Amrapur Village</Text>
              </View>
              <TouchableOpacity style={styles.switchBtn} onPress={endSession} activeOpacity={0.85}>
                <LogOut size={14} color={palette.textPrimary} />
                <Text style={styles.switchBtnText}>Switch Role</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mobileTabs}>
              {navItems.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.mobileTab, active && styles.mobileTabActive]}
                    onPress={() => setActiveTab(id)}
                    activeOpacity={0.85}
                  >
                    <Icon size={14} color={active ? '#FFFFFF' : palette.textSecondary} />
                    <Text style={[styles.mobileTabText, active && { color: '#FFFFFF' }]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        <ScrollView style={styles.main} contentContainerStyle={styles.mainContent} showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {bannerMsg ? (
              <View style={styles.confirmBanner}>
                <CheckCircle2 size={16} color={palette.primary} />
                <Text style={styles.confirmBannerText}>{bannerMsg}</Text>
              </View>
            ) : null}

            {activeTab === 'home' ? (
              <>
                <Text style={styles.pageTitle}>Namaste, Sita Devi</Text>
                <Text style={styles.pageSub}>Amrapur Village · Chandrapuri Block · Month 7 ANC</Text>

                <Card style={styles.kitStatusCard}>
                  <View style={styles.kitStatusTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kitEyebrow}>MY HEALTH KIT STATUS</Text>
                      <Text style={styles.kitTitle}>Trimester-3 Maternal Nutrition &amp; IFA Kit</Text>
                      <Text style={styles.kitMeta}>
                        Ready at Amrapur Sub-Centre · ASHA Sunaina Devi
                      </Text>
                    </View>
                    <Badge label="Ready" bg="#CCFBF1" fg="#0F766E" />
                  </View>
                </Card>

                <SectionTitle>Latest Reminders</SectionTitle>
                <View style={styles.listGap}>
                  {publicNotifications.slice(0, 2).map((n) => (
                    <Card key={n.id} style={styles.notifCard}>
                      <View style={styles.notifHeader}>
                        <View style={styles.notifIcon}>
                          <Bell size={15} color={palette.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.notifTitle}>{n.title}</Text>
                          <Text style={styles.notifTime}>{n.timeLabel}</Text>
                        </View>
                      </View>
                      <Text style={styles.notifMsg}>{n.message}</Text>
                    </Card>
                  ))}
                </View>
              </>
            ) : null}

            {activeTab === 'notifications' ? (
              <>
                <Text style={styles.pageTitle}>Notifications</Text>
                <Text style={styles.pageSub}>Updates on your health kits, check-ups, and care tips</Text>
                <View style={styles.listGap}>
                  {publicNotifications.map((n) => (
                    <Card key={n.id} style={styles.notifCard}>
                      <View style={styles.notifHeader}>
                        <View style={styles.notifIcon}>
                          <Bell size={15} color={palette.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.notifTitle}>{n.title}</Text>
                          <Text style={styles.notifTime}>{n.timeLabel}</Text>
                        </View>
                        {n.unread ? <Badge label="New" bg="#EEF2FF" fg={palette.primary} /> : null}
                      </View>
                      <Text style={styles.notifMsg}>{n.message}</Text>
                    </Card>
                  ))}
                </View>
              </>
            ) : null}

            {activeTab === 'health' ? (
              <>
                <Text style={styles.pageTitle}>My Health &amp; Updates</Text>
                <Text style={styles.pageSub}>Share a routine health update or view your submitted updates</Text>
                <Card style={styles.actionsCard}>
                  <View style={styles.noteRow}>
                    <TextInput
                      style={styles.noteInput}
                      value={noteInput}
                      onChangeText={setNoteInput}
                      placeholder="Write a health update (e.g., feeling dizzy, BP check done)..."
                      placeholderTextColor={palette.textTertiary}
                    />
                    <TouchableOpacity
                      style={styles.sendBtn}
                      onPress={() =>
                        handleQuickAction('health_update', 'Health Update', 'Shared routine maternal health update.')
                      }
                      activeOpacity={0.85}
                    >
                      <Send size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </Card>

                <SectionTitle>Submitted Updates</SectionTitle>
                <View style={styles.listGap}>
                  {publicReports.map((r) => (
                    <Card key={r.id} style={styles.reportCard}>
                      <View style={styles.reportTop}>
                        <Text style={styles.reportLabel}>{r.label}</Text>
                        <Badge
                          label={r.timestamp}
                          bg={r.type === 'emergency' ? '#FEE2E2' : '#F1F5F9'}
                          fg={r.type === 'emergency' ? '#B91C1C' : palette.textSecondary}
                        />
                      </View>
                      <Text style={styles.reportNote}>{r.note}</Text>
                    </Card>
                  ))}
                </View>
              </>
            ) : null}

            {activeTab === 'kits' ? (
              <>
                <Text style={styles.pageTitle}>Health Kits</Text>
                <Text style={styles.pageSub}>Track and confirm your assigned pregnancy &amp; nutrition kits</Text>
                <Card style={styles.kitStatusCard}>
                  <View style={styles.kitStatusTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kitEyebrow}>ASSIGNED KIT</Text>
                      <Text style={styles.kitTitle}>Trimester-3 Maternal Nutrition &amp; IFA Kit</Text>
                      <Text style={styles.kitMeta}>
                        Amrapur Sub-Centre · Assigned ASHA: Sunaina Devi
                      </Text>
                    </View>
                    <Badge label="Ready" bg="#CCFBF1" fg="#0F766E" />
                  </View>
                </Card>

                <View style={styles.quickGrid}>
                  <TouchableOpacity
                    style={styles.quickTile}
                    onPress={() =>
                      handleQuickAction(
                        'kit_received',
                        'I received my kit',
                        'Confirmed receipt of Trimester-3 Maternal Nutrition Kit.'
                      )
                    }
                    activeOpacity={0.85}
                  >
                    <PackageCheck size={18} color="#047857" />
                    <Text style={styles.quickTileText}>I received my kit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickTile}
                    onPress={() =>
                      handleQuickAction(
                        'kit_not_received',
                        'I have not received my kit',
                        'Reported pending pregnancy/nutrition kit delivery.'
                      )
                    }
                    activeOpacity={0.85}
                  >
                    <PackageX size={18} color="#B45309" />
                    <Text style={styles.quickTileText}>I have not received my kit</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}

            {activeTab === 'emergency' ? (
              <>
                <Text style={styles.pageTitle}>Emergency &amp; Assistance</Text>
                <Text style={styles.pageSub}>Request urgent help or notify your ASHA worker</Text>
                <Card style={styles.actionsCard}>
                  <TouchableOpacity
                    style={styles.emergencyBtn}
                    onPress={() =>
                      handleQuickAction(
                        'emergency',
                        'Emergency Reported',
                        'Citizen requested urgent medical assistance (108/102).'
                      )
                    }
                    activeOpacity={0.85}
                  >
                    <AlertTriangle size={18} color="#FFFFFF" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.emergencyTitle}>Report Emergency (Call 108 / 102)</Text>
                      <Text style={styles.emergencySub}>
                        Severe headache, bleeding, high fever, or reduced baby movement
                      </Text>
                    </View>
                    <PhoneCall size={16} color="#FFFFFF" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickTile}
                    onPress={() =>
                      handleQuickAction(
                        'assistance',
                        'I need assistance',
                        'Requested follow-up visit or guidance from ASHA/ANM.'
                      )
                    }
                    activeOpacity={0.85}
                  >
                    <HelpCircle size={18} color={palette.primary} />
                    <Text style={styles.quickTileText}>I need assistance from my ASHA</Text>
                  </TouchableOpacity>
                </Card>
              </>
            ) : null}

            {activeTab === 'profile' ? (
              <>
                <Text style={styles.pageTitle}>My Profile</Text>
                <Text style={styles.pageSub}>Citizen health card &amp; local care contacts</Text>
                <Card style={styles.notifCard}>
                  <Text style={styles.notifTitle}>Sita Devi</Text>
                  <Text style={styles.notifMsg}>Village: Amrapur · Chandrapuri Block</Text>
                  <Text style={styles.notifMsg}>Care Stage: Month 7 Antenatal Care (ANC)</Text>
                  <Text style={styles.notifMsg}>Assigned ASHA: Sunaina Devi</Text>
                  <Text style={styles.notifMsg}>Nearest Sub-Centre: Amrapur Health Sub-Centre</Text>
                </Card>
              </>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  shell: { flex: 1 },
  sidebar: {
    width: 256,
    backgroundColor: palette.surface,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  brandBlock: { gap: 4, marginBottom: spacing.md },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 4,
  },
  rolePillText: { fontSize: 11, fontWeight: '700', color: palette.primary },
  brandTitle: { fontSize: 18, fontWeight: '700', color: palette.textPrimary },
  brandSub: { fontSize: 12, color: palette.textSecondary },
  navList: { flex: 1, gap: 4 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  navItemActive: { backgroundColor: palette.primary },
  navItemEmerg: { backgroundColor: '#DC2626' },
  navLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: palette.textPrimary },
  navLabelActive: { color: '#FFFFFF' },
  navBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  navBadgeText: { fontSize: 11, fontWeight: '700', color: palette.primary },
  mobileHeader: {
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  mobileTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  mobileTabs: { gap: spacing.xs, paddingVertical: 4 },
  mobileTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: palette.border,
  },
  mobileTabActive: { backgroundColor: palette.primary, borderColor: palette.primary },
  mobileTabText: { fontSize: 12, fontWeight: '600', color: palette.textPrimary },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  switchBtnText: { fontSize: 12, fontWeight: '700', color: palette.textPrimary },
  main: { flex: 1 },
  mainContent: { padding: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 1040, alignSelf: 'center', gap: spacing.md },
  pageTitle: { fontSize: 22, fontWeight: '700', color: palette.textPrimary },
  pageSub: { fontSize: 13, color: palette.textSecondary, marginTop: -8 },
  confirmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EEF2FF',
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: '#C4B5FD',
  },
  confirmBannerText: { flex: 1, fontSize: 13, color: palette.primaryDark, fontWeight: '600' },
  kitStatusCard: { padding: spacing.md, backgroundColor: palette.surface, ...shadow.card },
  kitStatusTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  kitEyebrow: { fontSize: 11, fontWeight: '700', color: palette.primary, letterSpacing: 0.5 },
  kitTitle: { fontSize: 16, fontWeight: '700', color: palette.textPrimary, marginTop: 4 },
  kitMeta: { fontSize: 13, color: palette.textSecondary, marginTop: 4 },
  actionsCard: { padding: spacing.md, gap: spacing.sm },
  emergencyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#DC2626',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  emergencyTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  emergencySub: { fontSize: 12, color: '#FEE2E2', marginTop: 2 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  quickTile: {
    flexGrow: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  quickTileText: { fontSize: 13, fontWeight: '600', color: palette.textPrimary, flexShrink: 1 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  noteInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: palette.textPrimary,
  },
  sendBtn: {
    backgroundColor: palette.primary,
    borderRadius: radius.md,
    padding: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listGap: { gap: spacing.sm },
  notifCard: { padding: spacing.md, gap: 6 },
  notifHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  notifIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTitle: { fontSize: 14, fontWeight: '700', color: palette.textPrimary },
  notifTime: { fontSize: 11, color: palette.textTertiary },
  notifMsg: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  reportCard: { padding: spacing.sm, gap: 4 },
  reportTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reportLabel: { fontSize: 13, fontWeight: '700', color: palette.textPrimary },
  reportNote: { fontSize: 12, color: palette.textSecondary },
});
