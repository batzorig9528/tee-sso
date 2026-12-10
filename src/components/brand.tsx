import Image from 'next/image';
import Link from 'next/link';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileText,
  Globe,
  GraduationCap,
  LayoutGrid,
  Library,
  MessageSquare,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';
import type { JobState, ServiceStatus, UserStatus } from '@/shared/contracts';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utils';

export function TeeLogo({ className, href = '/', priority }: { className?: string; href?: string; priority?: boolean }) {
  return (
    <Link href={href} className={cn('inline-flex items-center', className)} aria-label="TEE Education — нүүр">
      <Image src="/brand/tee-logo.png" alt="The Essential Engineering Education" width={180} height={70} priority={priority} className="h-12 w-auto" />
    </Link>
  );
}

/** Icons are chosen by the registry's `iconKey`, never hard-coded per service. */
const ICONS: Record<string, LucideIcon> = {
  'graduation-cap': GraduationCap,
  'clipboard-check': ClipboardCheck,
  'book-open': BookOpen,
  library: Library,
  video: Video,
  calendar: Calendar,
  'file-text': FileText,
  users: Users,
  globe: Globe,
  'message-square': MessageSquare,
};
export const ICON_KEYS = Object.keys(ICONS);

const ICON_TONES = ['bg-[#F4B400]/15 text-[#a07400]', 'bg-[#4285F4]/12 text-[#1a5fd0]', 'bg-[#0F9D38]/12 text-[#0b7a2b]', 'bg-[#EA4335]/12 text-[#b3261e]'];

export function ServiceIcon({ iconKey, seed = '', className }: { iconKey: string | null; seed?: string; className?: string }) {
  const Icon = (iconKey && ICONS[iconKey]) || LayoutGrid;
  const tone = ICON_TONES[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % ICON_TONES.length];
  return (
    <span className={cn('inline-flex size-12 items-center justify-center rounded-xl', tone, className)}>
      <Icon className="size-6" aria-hidden />
    </span>
  );
}

const SERVICE_TONE: Record<ServiceStatus, 'neutral' | 'yellow' | 'green' | 'blue' | 'red' | 'ink'> = {
  DRAFT: 'neutral',
  PROVISIONING: 'blue',
  ACTIVE: 'green',
  ERROR: 'red',
  DISABLING: 'yellow',
  DISABLED: 'yellow',
  ARCHIVED: 'ink',
};
export const ServiceStatusBadge = ({ status }: { status: ServiceStatus }) => <Badge tone={SERVICE_TONE[status]}>{status}</Badge>;

const USER_TONE: Record<UserStatus, 'neutral' | 'yellow' | 'green' | 'red'> = {
  INVITED: 'yellow',
  ACTIVE: 'green',
  SUSPENDED: 'red',
  DISABLED: 'neutral',
};
export const UserStatusBadge = ({ status }: { status: UserStatus }) => <Badge tone={USER_TONE[status]}>{status}</Badge>;

const JOB_TONE: Record<JobState, 'neutral' | 'blue' | 'green' | 'red'> = {
  PENDING: 'neutral',
  RUNNING: 'blue',
  SUCCEEDED: 'green',
  FAILED: 'red',
};
export const JobStateBadge = ({ state }: { state: JobState }) => <Badge tone={JOB_TONE[state]}>{state}</Badge>;
