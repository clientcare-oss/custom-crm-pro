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
      side="top"
      align={isCollapsed ? "start" : "center"}
      sideOffset={isCollapsed ? 8 : 5}
      data-testid="sidebar-profile-menu"
      className={cn(
        "adm-profile-menu",
        isCollapsed ? "adm-profile-menu-collapsed" : "adm-profile-menu-expanded"
      )}
    >
      {/* Machined identity plate header */}
      <div className="adm-profile-menu-header">
        <p className="adm-profile-menu-name">{displayName}</p>
        <p className="adm-profile-menu-email">{displayEmail}</p>
      </div>

      <div className="adm-profile-menu-groove" aria-hidden="true" />

      {/* Recessed mechanical keycap action bank matching the footer deck buttons */}
      <div className="adm-profile-menu-keys">
        <DropdownMenuItem
          onClick={onOpenStartScreen}
          className="adm-profile-menu-key"
        >
          <Sparkles strokeWidth={2.05} className="adm-profile-menu-key-icon" />
          <span className="adm-profile-menu-key-label">Start Screen</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={onLockWorkspace}
          className="adm-profile-menu-key"
        >
          <Lock strokeWidth={2.05} className="adm-profile-menu-key-icon" />
          <span className="adm-profile-menu-key-label">Lock Workspace</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={onOpenProfile}
          className="adm-profile-menu-key"
        >
          <UserCheck strokeWidth={2.05} className="adm-profile-menu-key-icon" />
          <span className="adm-profile-menu-key-label">My Profile &amp; Credentials</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={onLogout}
          className="adm-profile-menu-key adm-profile-menu-key-danger"
        >
          <LogOut strokeWidth={2.05} className="adm-profile-menu-key-icon" />
          <span className="adm-profile-menu-key-label adm-profile-menu-key-label-danger">
            Sign out
          </span>
        </DropdownMenuItem>
      </div>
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
