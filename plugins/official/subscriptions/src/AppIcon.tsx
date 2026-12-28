import type { CSSProperties } from 'react';
import { findApp, nameColor, type AppPreset } from './apps';
import './app-icon.css';

export function brandStyle(name: string): CSSProperties {
  return { '--sub-brand': findApp(name)?.color ?? nameColor(name) } as CSSProperties;
}

function Mark({ app }: { app: AppPreset }) {
  if (app.icon)
    return (
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d={app.icon.path} />
      </svg>
    );
  switch (app.name) {
    case '腾讯视频':
      return (
        <svg viewBox="0 0 40 40">
          <path fill="#2099fe" d="M10 2Q6 3 6 12v17q0 13 10 9 13-6 21-14 5-6-2-11Q19 0 10 2" />
          <path fill="#ff9736" d="M5 6C1 9 1 28 4 32q3 4 11 0L33 21Q24 5 5 6" />
          <path fill="#78d555" d="M10 6Q5 17 9 34q14-3 23-13Q27 10 10 6" />
          <path fill="white" d="M14 12q-2-1-2 2v13q0 2 2 1l11-7q2-1 0-2Z" />
        </svg>
      );
    case 'QQ 音乐':
      return (
        <svg viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="15" fill="#ffe44e" />
          <path
            fill="#16b377"
            d="M17 4v14c-7-1-12 6-7 8 4 2 10-1 10-7v-8c3 3 8 3 5 9 7-6-1-11-8-16"
          />
        </svg>
      );
    case '爱奇艺':
      return <span>iQIYI</span>;
    default:
      return <span data-length={app.mark?.length}>{app.mark ?? app.name}</span>;
  }
}

export function AppIcon({ name, size = 44 }: { name: string; size?: number }) {
  const app = findApp(name);
  const color = app?.color ?? nameColor(name);
  return (
    <span
      className="sub-icon"
      data-app={app?.name}
      data-full={app?.full || undefined}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: size,
        background: app ? (app.tile ?? '#fff') : color,
        color: app ? (app.ink ?? color) : '#fff',
      }}
    >
      {app ? <Mark app={app} /> : <span>{Array.from(name.trim())[0]?.toUpperCase() || '?'}</span>}
    </span>
  );
}
