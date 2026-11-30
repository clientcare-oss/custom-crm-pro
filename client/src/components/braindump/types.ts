import React from "react";
import { Circle, Clock, Check, X, AlertCircle, Zap, Flame, Calendar, Tag } from "lucide-react";

export type Status = "not_started" | "in_progress" | "done" | "archived";
export type Priority = "low" | "medium" | "high" | "urgent";
export type ViewMode = "wall" | "list" | "kanban" | "card";
export type NoteScope = "employee" | "company" | "unclassified";

export interface BrainItem {
  id: number;
  ownerId?: number;
  title: string;
  body?: string | null;
  category: string;
  status: Status;
  priority: Priority;
  nextStep?: string | null;
  pinned: boolean;
  tags: string[];
  scope: NoteScope;
  employeeId?: string | null;
  organizationId?: string;
  bringUpDate?: string | null;
  wallPositionX?: number | null;
  wallPositionY?: number | null;
  wallRotation?: number;
  taskConvertedId?: number | null;
  pinColor?: string;
  stickyColor?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export const DEFAULT_CATEGORIES = [
  "Operations",
  "Email",
  "Website",
  "Content",
  "Business",
  "Resources",
  "CRM",
  "Clients",
  "Personal",
  "Marketing",
  "Legal",
  "Training",
  "General",
  "AI Tools",
  "Workflows",
];

// Soft matte pastel pills matching the photorealistic yellow sticky notes
export const CATEGORY_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  Operations: { bg: "bg-[#cde3dc]", text: "text-[#24524a]", border: "border-[#b4d2c9]" },
  Email: { bg: "bg-[#d2e5f2]", text: "text-[#265070]", border: "border-[#b8d3e6]" },
  Website: { bg: "bg-[#f2d6e0]", text: "text-[#78304c]", border: "border-[#e3becb]" },
  Content: { bg: "bg-[#f2dce0]", text: "text-[#763744]", border: "border-[#e3c4ca]" },
  Business: { bg: "bg-[#cfe7d8]", text: "text-[#25593b]", border: "border-[#b6d6c2]" },
  Resources: { bg: "bg-[#d1e7e1]", text: "text-[#25574d]", border: "border-[#b7d6ce]" },
  Parents: { bg: "bg-[#ebe4be]", text: "text-[#615220]", border: "border-[#dad09e]" },
  CRM: { bg: "bg-[#cfe6dc]", text: "text-[#245845]", border: "border-[#b5d4c6]" },
  Clients: { bg: "bg-[#f3dbcd]", text: "text-[#7b4428]", border: "border-[#e3c4b2]" },
  Personal: { bg: "bg-[#eed5e3]", text: "text-[#713158]", border: "border-[#dfbccc]" },
  Marketing: { bg: "bg-[#d2e6df]", text: "text-[#245749]", border: "border-[#b8d5cb]" },
  Legal: { bg: "bg-[#dedaf2]", text: "text-[#46367a]", border: "border-[#c8c2e6]" },
  Training: { bg: "bg-[#d3e7ef]", text: "text-[#23546b]", border: "border-[#b8d4e0]" },
  Product: { bg: "bg-[#d7e8cf]", text: "text-[#325b27]", border: "border-[#bfd6b4]" },
  Design: { bg: "bg-[#cde6db]", text: "text-[#235743]", border: "border-[#b4d4c5]" },
  Video: { bg: "bg-[#ebe5c6]", text: "text-[#5d5024]", border: "border-[#dad1a6]" },
  "AI Tools": { bg: "bg-[#dce0f4]", text: "text-[#354078]", border: "border-[#c4cae6]" },
  Workflows: { bg: "bg-[#d5e5e8]", text: "text-[#29535c]", border: "border-[#bcd2d6]" },
  General: { bg: "bg-[#e7e2cc]", text: "text-[#4a4431]", border: "border-[#d4ceb3]" },
};

export function getCategoryStyle(category: string) {
  return (
    CATEGORY_STYLES[category] || {
      bg: "bg-[#e7e2cc]",
      text: "text-[#4a4431]",
      border: "border-[#d4ceb3]",
    }
  );
}

export const STATUS_CONFIG: Record<
  Status,
  { label: string; color: string; dot: string; icon: React.ComponentType<{ className?: string }> }
> = {
  not_started: {
    label: "Not Started",
    color: "bg-slate-800/60 text-slate-300 border-slate-700/60",
    dot: "bg-slate-400",
    icon: Circle,
  },
  in_progress: {
    label: "In Progress",
    color: "bg-blue-950/60 text-blue-300 border-blue-800/60",
    dot: "bg-blue-400",
    icon: Clock,
  },
  done: {
    label: "Done",
    color: "bg-emerald-950/60 text-emerald-300 border-emerald-800/60",
    dot: "bg-emerald-400",
    icon: Check,
  },
  archived: {
    label: "Archived",
    color: "bg-slate-900/60 text-slate-400 border-slate-800/60",
    dot: "bg-slate-600",
    icon: X,
  },
};

export const PRIORITY_CONFIG: Record<
  Priority,
  { label: string; color: string; bar: string; dot: string; symbol: string; icon: React.ComponentType<{ className?: string }> }
> = {
  low: {
    label: "Low",
    color: "text-emerald-400",
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    symbol: "↓",
    icon: Circle,
  },
  medium: {
    label: "Medium",
    color: "text-blue-400",
    bar: "bg-blue-500",
    dot: "bg-blue-500",
    symbol: "ℹ",
    icon: AlertCircle,
  },
  high: {
    label: "High",
    color: "text-red-400",
    bar: "bg-red-500",
    dot: "bg-red-500",
    symbol: "!",
    icon: Zap,
  },
  urgent: {
    label: "Urgent",
    color: "text-rose-500",
    bar: "bg-rose-600",
    dot: "bg-rose-600",
    symbol: "🔥",
    icon: Flame,
  },
};

export const KANBAN_COLUMNS: Status[] = ["not_started", "in_progress", "done", "archived"];
