import React from "react";
import {
  Bug,
  ChevronDown,
  CircleUserRound,
  Compass,
  Lock,
  LogOut,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CashRegisterIcon } from "@/components/ui/CashRegisterIcon";
import { cn } from "@/lib/utils";

export interface SidebarFooterDeckProps {
  isCollapsed: boolean;
  displayName: string;
  displayEmail: string;
  isRegisterActive: boolean;
  onOpenStartScreen: () => void;
  onLockWorkspace: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onOpenRegister: () => void;
  onOpenIssueReporter: () => void;
  onOpenGoToPage: () => void;
}

export function SidebarFooterDeck({
  isCollapsed,
  displayName,
  displayEmail,
  isRegisterActive,
  onOpenStartScreen,
  onLockWorkspace,
  onOpenProfile,
  onLogout,
  onOpenRegister,
  onOpenIssueReporter,
  onOpenGoToPage,
}: SidebarFooterDeckProps) {
  const profileMenuContent = (
    <DropdownMenuContent
      align="end"
      sideOffset={6}
      className="w-56 bg-[#081934] border border-[#c8a055]/45 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="px-3 py-2 border-b border-white/10">
        <p className="text-xs font-semibold text-white truncate">{displayName}</p>
        <p className="text-[11px] text-blue-200/70 truncate mt-0.5">{displayEmail}</p>
      </div>
      <DropdownMenuItem
        onClick={onOpenStartScreen}
        className="cursor-pointer text-xs focus:bg-white/10"
      >
        <Sparkles className="mr-2 h-3.5 w-3.5 text-amber-400" />
        <span>Start Screen</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onLockWorkspace}
        className="cursor-pointer text-xs focus:bg-white/10"
      >
        <Lock className="mr-2 h-3.5 w-3.5 text-amber-400" />
        <span>Lock Workspace</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onOpenProfile}
        className="cursor-pointer text-xs focus:bg-white/10"
      >
        <UserCheck className="mr-2 h-3.5 w-3.5 text-amber-400" />
        <span>My Profile &amp; Credentials</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onLogout}
        className="cursor-pointer text-xs text-rose-400 focus:text-rose-300 focus:bg-rose-500/10"
      >
        <LogOut className="mr-2 h-3.5 w-3.5" />
        <span>Sign out</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (isCollapsed) {
    return (
      <div className="relative flex flex-col items-center w-full pt-2.5 pb-2.5">
        <div aria-hidden="true" className="adm-sidebar-footer-rule" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="Profile & Account"
              data-testid="sidebar-profile-btn"
              className="adm-sidebar-util-btn h-[38px] w-[38px] rounded-[11px] flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] cursor-pointer"
            >
              <CircleUserRound
                strokeWidth={2.05}
                className="adm-brass-icon h-[18px] w-[18px] shrink-0"
              />
            </button>
          </DropdownMenuTrigger>
          {profileMenuContent}
        </DropdownMenu>
      </div>
    );
  }

  return (
    <div className="adm-footer-deck" data-testid="sidebar-footer-deck">
      {/* Recessed Profile Slot (Left brass icon compartment | User Name + Chevron) */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title="Profile & Account"
            data-testid="sidebar-profile-btn"
            className="adm-footer-deck-profile group"
          >
            <span className="adm-footer-deck-avatar-cell" aria-hidden="true">
              <CircleUserRound
                strokeWidth={2.05}
                className="adm-brass-icon adm-footer-deck-avatar-icon"
              />
            </span>
            <span className="adm-footer-deck-name-cell">
              <span className="adm-footer-deck-name">{displayName}</span>
              <ChevronDown
                strokeWidth={2.2}
                className="adm-footer-deck-chevron"
                aria-hidden="true"
              />
            </span>
          </button>
        </DropdownMenuTrigger>
        {profileMenuContent}
      </DropdownMenu>

      {/* Recessed 4-Key Mechanical Switch Bank: Lock | Register | Report Bug | Page Nav */}
      <div className="adm-footer-deck-keys">
        <button
          type="button"
          onClick={onOpenStartScreen}
          title="Open Waypoint Start Screen"
          data-testid="sidebar-start-screen-btn"
          className="adm-footer-deck-key"
        >
          <Lock
            strokeWidth={2.05}
            className="adm-brass-icon adm-footer-deck-key-icon"
          />
          <span className="adm-footer-deck-key-label">Lock</span>
        </button>

        <button
          type="button"
          onClick={onOpenRegister}
          title="Open Register"
          data-testid="sidebar-register-mini-btn"
          className={cn(
            "adm-footer-deck-key",
            isRegisterActive && "adm-footer-deck-key-active"
          )}
        >
          <CashRegisterIcon
            className={cn(
              "adm-brass-icon-home adm-footer-deck-key-icon",
              isRegisterActive ? "adm-brass-icon-active" : "adm-brass-icon"
            )}
          />
          <span className="adm-footer-deck-key-label">Register</span>
        </button>

        <button
          type="button"
          onClick={onOpenIssueReporter}
          title="Report Issue / Linear Backlog (⌥+F)"
          data-testid="sidebar-report-bug-btn"
          className="adm-footer-deck-key"
        >
          <Bug
            strokeWidth={2.05}
            className="adm-brass-icon adm-footer-deck-key-icon"
          />
          <span className="adm-footer-deck-key-label">Report Bug</span>
        </button>

        <button
          type="button"
          onClick={onOpenGoToPage}
          title="Go to Page"
          data-testid="sidebar-page-nav-btn"
          className="adm-footer-deck-key"
        >
          <Compass
            strokeWidth={2.05}
            className="adm-brass-icon adm-footer-deck-key-icon"
          />
          <span className="adm-footer-deck-key-label">Page Nav</span>
        </button>
      </div>
    </div>
  );
}
