export type DemoRole = 'asha' | 'public' | 'authority';

export interface PublicNotification {
  id: string;
  title: string;
  message: string;
  category: 'kit' | 'reminder' | 'awareness';
  timeLabel: string;
  unread?: boolean;
}

export interface PublicReport {
  id: string;
  type: 'emergency' | 'kit_received' | 'kit_not_received' | 'assistance' | 'health_update';
  label: string;
  note: string;
  timestamp: string;
}

export type DistributionStatus = 'Pending' | 'In Progress' | 'Distributed' | 'Priority Alert';

export interface KitDistributionItem {
  id: string;
  region: string;
  villages: string[];
  pregnancyStage: string;
  kitName: string;
  beneficiaryGroup: string;
  targetCount: number;
  distributedCount: number;
  expectedPeriod: string;
  status: DistributionStatus;
}

export interface AshaRegionDirective {
  id: string;
  region: string;
  villages: string[];
  healthNeed: string;
  requiredKit: string;
  targetGroup: string;
  instruction: string;
  priority: 'High' | 'Routine';
  status: 'Pending' | 'Sent' | 'Acknowledged';
  timestamp: string;
}

export const INITIAL_PUBLIC_NOTIFICATIONS: PublicNotification[] = [
  {
    id: 'pub-n1',
    title: 'Pregnancy Kit Ready for Collection',
    message: 'Your Trimester-3 Maternal Nutrition & Iron-Folic Acid Kit is ready at Amrapur Sub-Centre.',
    category: 'kit',
    timeLabel: 'Today · 9:30 AM',
    unread: true,
  },
  {
    id: 'pub-n2',
    title: '4th ANC Check-up Reminder',
    message: 'Your 4th antenatal check-up (36 weeks to term) is due this week. Visit with your MCP card.',
    category: 'reminder',
    timeLabel: 'Yesterday',
    unread: true,
  },
  {
    id: 'pub-n3',
    title: 'Maternal & Newborn Care Tip',
    message: 'Seek immediate care (108/102) if you notice severe headache, blurred vision, bleeding, or reduced baby movement.',
    category: 'awareness',
    timeLabel: '2 days ago',
  },
];

export const INITIAL_PUBLIC_REPORTS: PublicReport[] = [
  {
    id: 'pub-r1',
    type: 'health_update',
    label: 'Routine Check-in',
    note: 'Completed 3rd ANC visit and received IFA tablets.',
    timestamp: '2 days ago',
  },
];

export const INITIAL_KIT_DISTRIBUTIONS: KitDistributionItem[] = [
  {
    id: 'kit-1',
    region: 'Chandrapuri North',
    villages: ['Amrapur', 'Dhanpura'],
    pregnancyStage: 'Month 7–9 (3rd Trimester)',
    kitName: 'Trimester-3 Delivery & Maternal Nutrition Kit',
    beneficiaryGroup: 'High-risk & 3rd-trimester pregnant women',
    targetCount: 42,
    distributedCount: 28,
    expectedPeriod: 'Oct 2026 (Week 4)',
    status: 'In Progress',
  },
  {
    id: 'kit-2',
    region: 'Chandrapuri East',
    villages: ['Belwadi Tola', 'Kesarganj'],
    pregnancyStage: 'Child 6–59 Months (SAM/MAM)',
    kitName: 'Nutrition Intervention & MUAC Follow-up Kit',
    beneficiaryGroup: 'Identified malnutrition-risk households',
    targetCount: 31,
    distributedCount: 11,
    expectedPeriod: 'Immediate (This Week)',
    status: 'Priority Alert',
  },
  {
    id: 'kit-3',
    region: 'Chandrapuri South',
    villages: ['Navagaon Khurd', 'Sitapahari'],
    pregnancyStage: 'Month 1–3 (1st Trimester)',
    kitName: 'Early ANC Registration & Folic Acid Kit',
    beneficiaryGroup: 'Newly registered pregnant women',
    targetCount: 25,
    distributedCount: 25,
    expectedPeriod: 'Completed Oct 2026',
    status: 'Distributed',
  },
  {
    id: 'kit-4',
    region: 'Chandrapuri Central',
    villages: ['Amrapur', 'Kesarganj'],
    pregnancyStage: 'Month 4–6 (2nd Trimester)',
    kitName: 'IFA + Calcium + Td-2 Follow-up Kit',
    beneficiaryGroup: '2nd-trimester ANC beneficiaries',
    targetCount: 36,
    distributedCount: 14,
    expectedPeriod: 'Nov 2026 (Week 1)',
    status: 'Pending',
  },
];

export const INITIAL_ASHA_DIRECTIVES: AshaRegionDirective[] = [
  {
    id: 'dir-1',
    region: 'Chandrapuri North',
    villages: ['Amrapur', 'Dhanpura'],
    healthNeed: '3rd-trimester maternal anaemia & delivery readiness',
    requiredKit: 'Trimester-3 Delivery & Maternal Nutrition Kit',
    targetGroup: 'Pregnant women in Months 7–9',
    instruction: 'Distribute assigned pregnancy kits to eligible beneficiaries and update delivery-readiness status.',
    priority: 'High',
    status: 'Sent',
    timestamp: 'Today · 8:45 AM',
  },
  {
    id: 'dir-2',
    region: 'Chandrapuri East',
    villages: ['Belwadi Tola', 'Kesarganj'],
    healthNeed: 'Child malnutrition-risk (MUAC < 12.5 cm) follow-up',
    requiredKit: 'Nutrition Intervention & MUAC Follow-up Kit',
    targetGroup: 'Identified malnutrition-risk households',
    instruction: 'Deliver nutrition intervention kits and complete MUAC re-screening within 6 days.',
    priority: 'High',
    status: 'Sent',
    timestamp: 'Today · 9:10 AM',
  },
  {
    id: 'dir-3',
    region: 'Chandrapuri South',
    villages: ['Navagaon Khurd', 'Sitapahari'],
    healthNeed: 'Early ANC registration & folic acid coverage',
    requiredKit: 'Early ANC Registration & Folic Acid Kit',
    targetGroup: '1st-trimester pregnant women',
    instruction: 'Confirm MCP card registration and Td-1 scheduling for newly identified pregnancies.',
    priority: 'Routine',
    status: 'Acknowledged',
    timestamp: 'Yesterday',
  },
];

export function getDirectivesForVillages(
  directives: AshaRegionDirective[],
  villages: string[]
): AshaRegionDirective[] {
  if (!villages.length) return directives;
  const set = new Set(villages.map((v) => v.toLowerCase()));
  return directives.filter((d) => d.villages.some((v) => set.has(v.toLowerCase())));
}
