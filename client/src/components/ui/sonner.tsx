import type React from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import "@/styles/waypointToast.css";

function SuccessNeonRing() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="waypoint-toast-ring waypoint-toast-ring-success"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.2"
        stroke="#38ccff"
        strokeWidth="2.1"
        fill="rgba(12, 54, 92, 0.28)"
      />
      <path
        d="M9.4 14.3L12.5 17.4L18.8 10.9"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ErrorNeonRing() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="waypoint-toast-ring waypoint-toast-ring-error"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.2"
        stroke="#ff5c66"
        strokeWidth="2.1"
        fill="rgba(96, 14, 24, 0.32)"
      />
      <path
        d="M10.4 10.4L17.6 17.6M17.6 10.4L10.4 17.6"
        stroke="#ffffff"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WarningNeonRing() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="waypoint-toast-ring waypoint-toast-ring-warning"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.2"
        stroke="#ffbf47"
        strokeWidth="2.1"
        fill="rgba(92, 56, 8, 0.3)"
      />
      <path
        d="M14 9.2V14.8"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="14" cy="18.6" r="1.35" fill="#ffffff" />
    </svg>
  );
}

function InfoNeonRing() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="waypoint-toast-ring waypoint-toast-ring-info"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.2"
        stroke="#4cd4ff"
        strokeWidth="2.1"
        fill="rgba(12, 52, 92, 0.28)"
      />
      <circle cx="14" cy="9.6" r="1.35" fill="#ffffff" />
      <path
        d="M14 13V18.8"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LoadingNeonRing() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="waypoint-toast-ring waypoint-toast-ring-loading"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.2"
        stroke="rgba(68, 214, 255, 0.24)"
        strokeWidth="2.2"
      />
      <path
        d="M14 2.8A11.2 11.2 0 0 1 25.2 14"
        stroke="#46d4ff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      className="waypoint-toaster toaster group"
      icons={{
        success: <SuccessNeonRing />,
        error: <ErrorNeonRing />,
        warning: <WarningNeonRing />,
        info: <InfoNeonRing />,
        loading: <LoadingNeonRing />,
      }}
      toastOptions={{
        classNames: {
          toast: "waypoint-toast",
          title: "waypoint-toast-title",
          description: "waypoint-toast-description",
          icon: "waypoint-toast-icon",
          actionButton: "waypoint-toast-action",
          cancelButton: "waypoint-toast-cancel",
          closeButton: "waypoint-toast-close",
        },
        ...props.toastOptions,
      }}
      style={
        {
          "--normal-bg": "#030916",
          "--normal-text": "#f3ebd8",
          "--normal-border": "transparent",
          ...props.style,
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
