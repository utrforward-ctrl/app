import {
  AlertCircle,
  ArrowRight,
  BarChart2,
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Layers,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Square,
  Sun,
  Tag,
  Trash2,
  Volume2,
  X,
  type LucideIcon,
} from "lucide-react-native";
import React from "react";

const MAP: Record<string, LucideIcon> = {
  "alert-circle": AlertCircle,
  "arrow-right": ArrowRight,
  "bar-chart-2": BarChart2,
  check: Check,
  "check-circle": CheckCircle,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  clock: Clock,
  inbox: Inbox,
  layers: Layers,
  mic: Mic,
  pause: Pause,
  play: Play,
  plus: Plus,
  square: Square,
  "rotate-ccw": RotateCcw,
  "rotate-cw": RotateCw,
  search: Search,
  settings: Settings,
  sun: Sun,
  tag: Tag,
  "trash-2": Trash2,
  "volume-2": Volume2,
  x: X,
};

export type IconName = keyof typeof MAP;

type Props = {
  name: string;
  size?: number;
  color?: string;
};

export function Icon({ name, size = 18, color = "#000" }: Props) {
  const Cmp = MAP[name];
  if (!Cmp) return null;
  return <Cmp size={size} color={color} strokeWidth={2} />;
}
