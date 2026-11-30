import React from "react";
import { ViewMode } from "./types";
import { Search, ChevronDown, Plus, LayoutGrid, List } from "lucide-react";

interface NotesHeaderProps {
  title?: string;
  subtitle?: string;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  search: string;
  onSearchChange: (search: string) => void;
  category: string;
  onCategoryChange: (cat: string) => void;
  categories: string[];
  status: string;
  onStatusChange: (status: string) => void;
  onAddClick: () => void;
  isCompanyScope?: boolean;
}

function HandDrawnLightbulbIcon() {
  return (
    <svg
      width="34"
      height="36"
      viewBox="0 0 38 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 wp-ideas-bulb-glow"
      aria-hidden="true"
    >
      {/* Subtle radiant rays */}
      <path d="M19 2.5V6" stroke="#f6c758" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7.5 7.5L10 10" stroke="#f6c758" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M30.5 7.5L28 10" stroke="#f6c758" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M3.5 18H7" stroke="#f6c758" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M31 18H34.5" stroke="#f6c758" strokeWidth="1.5" strokeLinecap="round" />
      {/* Warm glass bulb */}
      <path
        d="M19 9.5C14.1 9.5 10.5 13.2 10.5 17.8C10.5 20.9 12.1 23.1 13.7 25.1C14.4 26 14.9 27.1 15 28.4H23C23.1 27.1 23.6 26 24.3 25.1C25.9 23.1 27.5 20.9 27.5 17.8C27.5 13.2 23.9 9.5 19 9.5Z"
        fill="rgba(246, 199, 88, 0.14)"
        stroke="#f6c758"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Glowing inner filament */}
      <path
        d="M16.2 21.5L17.4 17.8L19 19.6L20.6 17.8L21.8 21.5"
        stroke="#ffe599"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Screw base */}
      <path d="M15.4 31.2H22.6" stroke="#d4a74a" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M16.4 34H21.6" stroke="#c3953d" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17.8 36.6H20.2" stroke="#a97e31" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default function NotesHeader({
  title = "My Ideas",
  subtitle = "Capture it. Organize it. Turn it into action.",
  viewMode,
  onViewModeChange,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  categories,
  status,
  onStatusChange,
  onAddClick,
  isCompanyScope = false,
}: NotesHeaderProps) {
  return (
    <header className="wp-ideas-topbar">
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        {/* Left: Glowing Hand-Drawn Lightbulb + Script Title */}
        <div className="flex items-center gap-2.5 shrink-0">
          <HandDrawnLightbulbIcon />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="wp-ideas-title-script">{title}</h1>
              {isCompanyScope && (
                <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-amber-400/18 text-amber-300 border border-amber-400/35">
                  Company
                </span>
              )}
            </div>
            <p className="wp-ideas-subtitle-script">{subtitle}</p>
          </div>
        </div>

        {/* Center / Right: Search, Filters, Wall|List Toggle, + Add Idea */}
        <div className="flex items-center flex-wrap gap-2 sm:gap-2.5 justify-start xl:justify-end flex-1">
          {/* Search Input */}
          <div className="relative min-w-[200px] sm:min-w-[260px] flex-1 xl:max-w-[330px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#7c90ac] pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                viewMode === "list"
                  ? "Search notes, tags, or keywords..."
                  : "Search ideas, notes, or tags..."
              }
              className="wp-ideas-header-input w-full pl-9 pr-3"
              aria-label="Search ideas, notes, or tags"
            />
          </div>

          {/* Categories Filter */}
          <div className="relative">
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="wp-ideas-header-select"
              aria-label="Filter by category"
            >
              <option value="All" className="bg-[#0d1524]">
                All Categories
              </option>
              {categories.map((c) => (
                <option key={c} value={c} className="bg-[#0d1524]">
                  {c}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8ba0be] pointer-events-none" />
          </div>

          {/* Status Filter */}
          <div className="relative">
            <select
              value={status}
              onChange={(e) => onStatusChange(e.target.value)}
              className="wp-ideas-header-select"
              aria-label="Filter by status"
            >
              <option value="all" className="bg-[#0d1524]">
                All Statuses
              </option>
              <option value="not_started" className="bg-[#0d1524]">
                Not Started
              </option>
              <option value="in_progress" className="bg-[#0d1524]">
                In Progress
              </option>
              <option value="done" className="bg-[#0d1524]">
                Done
              </option>
              <option value="archived" className="bg-[#0d1524]">
                Archived
              </option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8ba0be] pointer-events-none" />
          </div>

          {/* Segmented Wall / List Switch */}
          <div className="wp-ideas-view-switch" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => onViewModeChange("wall")}
              className={`wp-ideas-view-btn ${viewMode === "wall" ? "wp-ideas-view-btn-active" : ""}`}
              title="Photorealistic Corkboard Wall View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Wall</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              className={`wp-ideas-view-btn ${viewMode === "list" ? "wp-ideas-view-btn-active" : ""}`}
              title="Structured List View"
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          {/* + Add Idea / Add Note Primary CTA */}
          <button
            type="button"
            onClick={onAddClick}
            className="wp-ideas-add-btn shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>{viewMode === "list" ? "Add Note" : "Add Idea"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
