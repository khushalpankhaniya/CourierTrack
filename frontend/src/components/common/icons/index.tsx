import type { ReactNode } from "react";

export type AppIconName =
  | "dashboard"
  | "package"
  | "assignments"
  | "pin"
  | "route"
  | "users"
  | "settings"
  | "search"
  | "bell"
  | "plus"
  | "menu"
  | "chevronDown"
  | "eye"
  | "userPlus"
  | "link"
  | "calendar";

const iconShapes: Record<AppIconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
    </>
  ),
  package: (
    <>
      <path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z" />
      <path d="m3.8 7.6 8.2 4.5 8.2-4.5M12 12v9M8 5.1l8.3 4.5" />
    </>
  ),
  assignments: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2" />
      <path d="M9 4.5v-1h6v1M8.5 11h7M8.5 15h4" />
      <path d="m15 15 1.5 1.5L19 14" />
    </>
  ),
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  route: (
    <>
      <circle cx="6" cy="5.5" r="2" />
      <circle cx="18" cy="18.5" r="2" />
      <path d="M8 5.5h3a3 3 0 0 1 3 3v7a3 3 0 0 0 3 3h1M6 7.5v5a3 3 0 0 0 3 3h2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20h-11Z" />
      <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14a4.5 4.5 0 0 1 3.5 4.4V20h-3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.1.9-1.5 2.6-1.4-.5a7.7 7.7 0 0 1-1.6.9l-.2 1.5h-3l-.2-1.5a7.7 7.7 0 0 1-1.6-.9l-1.4.5-1.5-2.6 1.1-.9A7.4 7.4 0 0 1 9 13.2l-1.5-.2v-3L9 9.8a7.4 7.4 0 0 1 .7-1.8l-1.1-.9 1.5-2.6 1.4.5a7.7 7.7 0 0 1 1.6-.9l.2-1.5h3l.2 1.5a7.7 7.7 0 0 1 1.6.9l1.4-.5 1.5 2.6-1.1.9a7.4 7.4 0 0 1 .7 1.8l1.5.2v3l-1.5.2a7.4 7.4 0 0 1-.7 1.8Z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chevronDown: <path d="m7 10 5 5 5-5" />,
  eye: (
    <>
      <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  userPlus: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20h-11Z" />
      <path d="M19 8v6M16 11h6" />
    </>
  ),
  link: (
    <>
      <path d="M10 13.5 14 9.5M8.5 15H7a4 4 0 0 1 0-8h4M15.5 9H17a4 4 0 0 1 0 8h-4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2" />
      <path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" />
    </>
  ),
};

export function AppIcon({
  name,
  size = 18,
  className,
}: {
  name: AppIconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {iconShapes[name]}
    </svg>
  );
}
