import { Card, SectionTitle, StatCard } from '@/components/ui';
import type { DistributionStatus } from '@/data/demoRoles';
import { useAppStore } from '@/store/appStore';
import { palette, radius, spacing } from '@/theme';
import {
  Activity,
  ArrowRight,
  Baby,
  BellPlus,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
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

type AuthorityTab =
  | 'dashboard'
  | 'regions'
  | 'pregnancy_kits'
  | 'nutrition'
  | 'asha_alerts'
  | 'distribution'
  | 'reports'
  | 'profile';

const REGION_PRESETS = [
  { region: 'Chandrapuri North', villages: ['Amrapur', 'Dhanpura'] },
  { region: 'Chandrapuri East', villages: ['Belwadi Tola', 'Kesarganj'] },
  { region: 'Chandrapuri South', villages: ['Navagaon Khurd', 'Sitapahari'] },
];

function badgeColors(status: DistributionStatus): { bg: string; fg: string } {
  if (status === 'Priority Alert') return { bg: '#FEE2E2', fg: '#B91C1C' };
  if (status === 'Pending') return { bg: '#FEF3C7', fg: '#B45309' };
  if (status === 'Distributed') return { bg: '#CCFBF1', fg: '#0F766E' };
  return { bg: '#EEF2FF', fg: palette.primary };
}

export function AuthorityAdminDashboard() {
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const {
    kitDistributions,
    updateKitDistributionStatus,
    ashaDirectives,
    sendAshaDirective,
    endSession,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<AuthorityTab>('dashboard');
  const [selectedRegionIdx, setSelectedRegionIdx] = useState(0);
  const [kitInput, setKitInput] = useState('Pregnancy Nutrition & IFA Kit');
  const [instructionInput, setInstructionInput] = useState(
    'Complete pending kit distribution and update beneficiary status.'
  );
  const [sentBanner, setSentBanner] = useState<string | null>(null);

  const pendingOrAlertCount = kitDistributions.filter(
    (k) => k.status === 'Pending' || k.status === 'Priority Alert'
  ).length;
  const distributedTotal = kitDistributions.reduce((acc, k) => acc + k.distributedCount, 0);
  const targetTotal = kitDistributions.reduce((acc, k) => acc + k.targetCount, 0);

  const navItems: { id: AuthorityTab; label: string; Icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'regions', label: 'Regions / Villages', Icon: MapPin },
    { id: 'pregnancy_kits', label: 'Pregnancy Kits', Icon: Baby },
    { id: 'nutrition', label: 'Nutrition', Icon: HeartPulse },
    { id: 'asha_alerts', label: 'ASHA Notifications', Icon: BellPlus },
    { id: 'distribution', label: 'Distribution Status', Icon: Activity },
    { id: 'reports', label: 'Reports / Overview', Icon: FileBarChart2 },
    { id: 'profile', label: 'Profile', Icon: User },
  ];

  const handleSendDirective = () => {
    const preset = REGION_PRESETS[selectedRegionIdx];
    const cleanInstr = instructionInput.trim();
    if (!cleanInstr) return;
    sendAshaDirective({
      region: preset.region,
      villages: preset.villages,
      healthNeed: 'Block-level priority maternal & child follow-up',
      requiredKit: kitInput.trim() || 'Pregnancy / Nutrition Kit',
      targetGroup: `Eligible beneficiaries in ${preset.villages.join(', ')}`,
      instruction: cleanInstr,
      priority: 'High',
    });
    setSentBanner(`Directive sent to ASHA workers in ${preset.region} (${preset.villages.join(', ')}).`);
  };

  const pregnancyKits = kitDistributions.filter((k) => !k.kitName.toLowerCase().includes('muac'));
  const nutritionKits = kitDistributions.filter(
    (k) => k.kitName.toLowerCase().includes('nutrition') || k.kitName.toLowerCase().includes('muac')
  );

  const renderKitCard = (item: (typeof kitDistributions)[number]) => {
    const badge = badgeColors(item.status);
    return (
      <Card key={item.id} style={styles.distCard}>
        <View style={styles.distTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.distRegion}>
              {item.region} · {item.villages.join(', ')}
            </Text>
            <Text style={styles.distKit}>{item.kitName}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.fg }]}>{item.status}</Text>
          </View>
        </View>

        <View style={styles.metaGrid}>
          <Text style={styles.metaItem}>
            <Text style={styles.metaLabel}>Stage: </Text>
            {item.pregnancyStage}
          </Text>
          <Text style={styles.metaItem}>
            <Text style={styles.metaLabel}>Target Group: </Text>
            {item.beneficiaryGroup}
          </Text>
          <Text style={styles.metaItem}>
            <Text style={styles.metaLabel}>Progress: </Text>
            {item.distributedCount} / {item.targetCount} · Expected {item.expectedPeriod}
          </Text>
        </View>

        <View style={styles.distActions}>
          {item.status !== 'Distributed' ? (
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => updateKitDistributionStatus(item.id, 'Distributed')}
              activeOpacity={0.85}
            >
              <Text style={styles.actionChipText}>Mark Distributed</Text>
            </TouchableOpacity>
          ) : null}
          {item.status !== 'Priority Alert' ? (
            <TouchableOpacity
              style={[styles.actionChip, styles.actionChipWarn]}
              onPress={() => updateKitDistributionStatus(item.id, 'Priority Alert')}
              activeOpacity={0.85}
            >
              <Text style={[styles.actionChipText, { color: '#B91C1C' }]}>Flag Priority</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={[styles.shell, { flexDirection: isWide ? 'row' : 'column' }]}>
        {isWide ? (
          <View style={styles.sidebar}>
            <View style={styles.brandBlock}>
              <View style={styles.rolePill}>
                <Building2 size={14} color={palette.primary} />
                <Text style={styles.rolePillText}>Block Health Admin</Text>
              </View>
              <Text style={styles.brandTitle}>Chandrapuri Block</Text>
              <Text style={styles.brandSub}>Program Monitoring Portal</Text>
            </View>

            <View style={styles.navList}>
              {navItems.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.navItem, active && styles.navItemActive]}
                    onPress={() => setActiveTab(id)}
                    activeOpacity={0.85}
                  >
                    <Icon size={17} color={active ? '#FFFFFF' : palette.textSecondary} />
                    <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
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
                <Text style={styles.brandTitle}>Chandrapuri Admin</Text>
                <Text style={styles.brandSub}>Government Authority Portal</Text>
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
            {sentBanner ? (
              <View style={styles.confirmBanner}>
                <CheckCircle2 size={16} color={palette.primary} />
                <Text style={styles.confirmBannerText}>{sentBanner}</Text>
              </View>
            ) : null}

            {activeTab === 'dashboard' ? (
              <>
                <Text style={styles.pageTitle}>Block Program Dashboard</Text>
                <Text style={styles.pageSub}>Chandrapuri Block · Maternal, Newborn &amp; Nutrition Overview</Text>
                <View style={styles.kpiRow}>
                  <View style={{ flex: 1 }}>
                    <StatCard
                      value={kitDistributions.length}
                      label="Regions Tracked"
                      tone="teal"
                      icon={<MapPin size={18} color={palette.primary} />}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <StatCard
                      value={pendingOrAlertCount}
                      label="Pending / Priority"
                      tone="amber"
                      icon={<Package size={18} color="#B45309" />}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <StatCard
                      value={`${distributedTotal}/${targetTotal}`}
                      label="Kits Distributed"
                      tone="green"
                      icon={<ClipboardCheck size={18} color="#0F766E" />}
                    />
                  </View>
                </View>

                <SectionTitle>Priority Regions Requiring Action</SectionTitle>
                <View style={styles.listGap}>
                  {kitDistributions
                    .filter((k) => k.status === 'Priority Alert' || k.status === 'Pending')
                    .map(renderKitCard)}
                </View>
              </>
            ) : null}

            {activeTab === 'regions' ? (
              <>
                <Text style={styles.pageTitle}>Regions &amp; Villages</Text>
                <Text style={styles.pageSub}>Coverage across 6 Chandrapuri villages</Text>
                <View style={styles.listGap}>
                  {REGION_PRESETS.map((r) => (
                    <Card key={r.region} style={styles.distCard}>
                      <Text style={styles.distRegion}>{r.region}</Text>
                      <Text style={styles.distKit}>Villages: {r.villages.join(', ')}</Text>
                      <Text style={styles.metaItem}>
                        Active directives: {ashaDirectives.filter((d) => d.region === r.region).length}
                      </Text>
                    </Card>
                  ))}
                </View>
              </>
            ) : null}

            {activeTab === 'pregnancy_kits' ? (
              <>
                <Text style={styles.pageTitle}>Pregnancy Kit Distribution</Text>
                <Text style={styles.pageSub}>Stage-wise maternal kits and beneficiary coverage</Text>
                <View style={styles.listGap}>{pregnancyKits.map(renderKitCard)}</View>
              </>
            ) : null}

            {activeTab === 'nutrition' ? (
              <>
                <Text style={styles.pageTitle}>Nutrition &amp; Malnutrition</Text>
                <Text style={styles.pageSub}>MUAC follow-up and nutrition intervention kits</Text>
                <View style={styles.listGap}>{nutritionKits.map(renderKitCard)}</View>
              </>
            ) : null}

            {activeTab === 'asha_alerts' ? (
              <>
                <Text style={styles.pageTitle}>ASHA Notifications &amp; Directives</Text>
                <Text style={styles.pageSub}>Send region-specific operational instructions to ASHA workers</Text>

                <Card style={styles.composerCard}>
                  <Text style={styles.composerLabel}>Select Target Region</Text>
                  <View style={styles.regionChipsRow}>
                    {REGION_PRESETS.map((p, idx) => {
                      const active = idx === selectedRegionIdx;
                      return (
                        <TouchableOpacity
                          key={p.region}
                          style={[styles.regionChip, active && styles.regionChipActive]}
                          onPress={() => setSelectedRegionIdx(idx)}
                          activeOpacity={0.85}
                        >
                          <Text style={[styles.regionChipText, active && styles.regionChipTextActive]}>
                            {p.region}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TextInput
                    style={styles.input}
                    value={kitInput}
                    onChangeText={setKitInput}
                    placeholder="Required kit / intervention"
                    placeholderTextColor={palette.textTertiary}
                  />
                  <TextInput
                    style={[styles.input, { minHeight: 56 }]}
                    value={instructionInput}
                    onChangeText={setInstructionInput}
                    multiline
                    placeholder="Instruction for ASHA workers..."
                    placeholderTextColor={palette.textTertiary}
                  />

                  <TouchableOpacity style={styles.sendBtn} onPress={handleSendDirective} activeOpacity={0.85}>
                    <BellPlus size={16} color="#FFFFFF" />
                    <Text style={styles.sendBtnText}>Send Instruction to ASHA</Text>
                    <Send size={14} color="#FFFFFF" />
                  </TouchableOpacity>
                </Card>

                <SectionTitle>Active Directives (Region → Need → Kit → Action)</SectionTitle>
                <View style={styles.listGap}>
                  {ashaDirectives.map((d) => (
                    <Card key={d.id} style={styles.dirCard}>
                      <View style={styles.dirTop}>
                        <Text style={styles.dirRegion}>
                          {d.region} ({d.villages.join(', ')})
                        </Text>
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor:
                                d.status === 'Acknowledged'
                                  ? '#CCFBF1'
                                  : d.priority === 'High'
                                    ? '#FEF3C7'
                                    : '#EEF2FF',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              {
                                color:
                                  d.status === 'Acknowledged'
                                    ? '#0F766E'
                                    : d.priority === 'High'
                                      ? '#B45309'
                                      : palette.primary,
                              },
                            ]}
                          >
                            {d.status}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.flowChain}>
                        <Text style={styles.flowStep}>{d.healthNeed}</Text>
                        <ArrowRight size={12} color={palette.textTertiary} />
                        <Text style={styles.flowStepBold}>{d.requiredKit}</Text>
                        <ArrowRight size={12} color={palette.textTertiary} />
                        <Text style={styles.flowStep}>{d.targetGroup}</Text>
                      </View>
                      <Text style={styles.dirInstr}>{d.instruction}</Text>
                      <Text style={styles.dirTime}>{d.timestamp}</Text>
                    </Card>
                  ))}
                </View>
              </>
            ) : null}

            {activeTab === 'distribution' ? (
              <>
                <Text style={styles.pageTitle}>Distribution Status</Text>
                <Text style={styles.pageSub}>All kit distributions across Chandrapuri regions</Text>
                <View style={styles.listGap}>{kitDistributions.map(renderKitCard)}</View>
              </>
            ) : null}

            {activeTab === 'reports' ? (
              <>
                <Text style={styles.pageTitle}>Reports &amp; Overview</Text>
                <Text style={styles.pageSub}>Block-level summary metrics</Text>
                <Card style={styles.distCard}>
                  <Text style={styles.distKit}>Chandrapuri Block Summary</Text>
                  <Text style={styles.metaItem}>Total kits distributed: {distributedTotal} of {targetTotal}</Text>
                  <Text style={styles.metaItem}>Regions with priority alerts: {pendingOrAlertCount}</Text>
                  <Text style={styles.metaItem}>
                    Acknowledged ASHA directives: {ashaDirectives.filter((d) => d.status === 'Acknowledged').length} / {ashaDirectives.length}
                  </Text>
                </Card>
              </>
            ) : null}

            {activeTab === 'profile' ? (
              <>
                <Text style={styles.pageTitle}>Authority Profile</Text>
                <Text style={styles.pageSub}>Block Health Administration · Chandrapuri</Text>
                <Card style={styles.distCard}>
                  <Text style={styles.distKit}>Block Medical &amp; Program Officer (Demo)</Text>
                  <Text style={styles.metaItem}>Jurisdiction: Chandrapuri Block (6 Villages, 5 ASHAs)</Text>
                  <Text style={styles.metaItem}>Referral Facility: Chandrapuri District Hospital</Text>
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
  navLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: palette.textPrimary },
  navLabelActive: { color: '#FFFFFF' },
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
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  listGap: { gap: spacing.sm },
  distCard: { padding: spacing.md, gap: spacing.xs },
  distTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  distRegion: { fontSize: 12, fontWeight: '700', color: palette.primary },
  distKit: { fontSize: 15, fontWeight: '700', color: palette.textPrimary, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  metaGrid: { gap: 3, marginTop: 4 },
  metaItem: { fontSize: 12, color: palette.textSecondary },
  metaLabel: { fontWeight: '700', color: palette.textPrimary },
  distActions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  actionChip: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  actionChipWarn: { backgroundColor: '#FEE2E2' },
  actionChipText: { fontSize: 12, fontWeight: '700', color: palette.primaryDark },
  composerCard: { padding: spacing.md, gap: spacing.sm },
  composerLabel: { fontSize: 12, fontWeight: '700', color: palette.textSecondary },
  regionChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  regionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#F8FAFC',
  },
  regionChipActive: { backgroundColor: palette.primary, borderColor: palette.primary },
  regionChipText: { fontSize: 12, fontWeight: '600', color: palette.textPrimary },
  regionChipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: palette.textPrimary,
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: palette.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  sendBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  dirCard: { padding: spacing.md, gap: 6 },
  dirTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  dirRegion: { fontSize: 13, fontWeight: '700', color: palette.primary, flex: 1 },
  flowChain: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  flowStep: { fontSize: 12, color: palette.textSecondary },
  flowStepBold: { fontSize: 12, fontWeight: '700', color: palette.textPrimary },
  dirInstr: { fontSize: 13, color: palette.textPrimary, lineHeight: 18 },
  dirTime: { fontSize: 11, color: palette.textTertiary },
});
