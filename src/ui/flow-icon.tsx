import {
  Boxes,
  CalendarDays,
  ClipboardList,
  Factory,
  FileText,
  FlaskConical,
  Gauge,
  LayoutGrid,
  ListChecks,
  Package,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import type { FlowIconKey } from '@/modules/flujo/workflow-config';

export function FlowIcon({
  name,
  size = 18,
}: {
  name: FlowIconKey;
  size?: number;
}) {
  switch (name) {
    case 'layout-grid':
      return <LayoutGrid size={size} aria-hidden="true" />;
    case 'gauge':
      return <Gauge size={size} aria-hidden="true" />;
    case 'boxes':
      return <Boxes size={size} aria-hidden="true" />;
    case 'file-text':
      return <FileText size={size} aria-hidden="true" />;
    case 'calendar':
      return <CalendarDays size={size} aria-hidden="true" />;
    case 'factory':
      return <Factory size={size} aria-hidden="true" />;
    case 'package':
      return <Package size={size} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck size={size} aria-hidden="true" />;
    case 'truck':
      return <Truck size={size} aria-hidden="true" />;
    case 'wrench':
      return <Wrench size={size} aria-hidden="true" />;
    case 'list-checks':
      return <ListChecks size={size} aria-hidden="true" />;
    case 'flask':
      return <FlaskConical size={size} aria-hidden="true" />;
    case 'clipboard':
      return <ClipboardList size={size} aria-hidden="true" />;
  }
}
