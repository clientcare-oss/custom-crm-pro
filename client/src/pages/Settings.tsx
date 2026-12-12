import React from "react";
import { CompanyHeadquartersWorkspace } from "@/components/settings/hq/CompanyHeadquartersWorkspace";

/**
 * PG-024 · Company Headquarters (Main CRM Settings Experience)
 *
 * Thin page controller mounting the Executive Office Company Headquarters workspace,
 * preserving all `/settings/*` and `?section=` deep links while keeping the
 * full-screen AI & Data Privacy Routing Room untouched at `/settings/ai-privacy`.
 */
export default function Settings() {
  return <CompanyHeadquartersWorkspace />;
}
