import React from "react";
import { Check } from "lucide-react";
import { resolveExploreModuleIcon } from "./exploreHelpers";
import "@/styles/portalExploration.css";

interface TourDiscoveryCardProps {
  moduleId: string;
  title: string;
  description: string;
  onDismiss: () => void;
  onFinishTourEarly: () => void;
  exploredCount: number;
  totalCount: number;
}

export function TourDiscoveryCard({
  moduleId,
  title,
  description,
  onDismiss,
  onFinishTourEarly,
  exploredCount,
  totalCount,
}: TourDiscoveryCardProps) {
  const iconSrc = resolveExploreModuleIcon(moduleId);

  return (
    <div className="mb-6 animate-in slide-in-from-top-3 fade-in duration-300">
      <div className="adm-exp-tour-banner" data-testid="tour-discovery-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <img
              src={iconSrc}
              alt=""
              aria-hidden="true"
              className="adm-exp-tour-icon"
              draggable={false}
            />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h4 className="adm-exp-tour-title">{title}</h4>
                <span className="adm-exp-tour-count">
                  {exploredCount} of {totalCount} visited
                </span>
              </div>
              <p className="adm-exp-tour-desc">{description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={onFinishTourEarly}
              className="adm-exp-navy-btn is-compact"
            >
              I’m Ready
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="adm-exp-gold-btn is-compact"
            >
              <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
              <span>Got It</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
