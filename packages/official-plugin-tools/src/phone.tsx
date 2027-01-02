import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button, Field, Input } from '@islune/ui';
import { usePluginBack } from '@islune/plugin-sdk/ui';
import { ArrowLeft, Menu, X } from 'lucide-react';
import './phone.css';

export { PhoneSettings } from './phone-settings';
export type { PluginSettingsSheetProps } from './plugin-settings';

type Navigation = { label: string; action: () => void; expanded?: boolean };

export function PhoneHeader({
  title,
  subtitle,
  menu,
  back,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  menu?: Navigation;
  back?: Navigation;
  children?: ReactNode;
}) {
  return (
    <header className="phone-header">
      {back && (
        <Button
          className="phone-icon"
          variant="ghost"
          aria-label={back.label}
          onClick={back.action}
        >
          <ArrowLeft size={21} />
        </Button>
      )}
      {menu && (
        <Button
          className="phone-icon"
          variant="ghost"
          aria-label={menu.label}
          aria-expanded={menu.expanded}
          onClick={menu.action}
        >
          <Menu size={21} />
        </Button>
      )}
      <div className="phone-heading">
        <h1>{title}</h1>
        {subtitle && <small>{subtitle}</small>}
      </div>
      {children}
    </header>
  );
}

type Drawer = {
  ownHeader?: boolean;
  title: string;
  open: boolean;
  close: () => void;
  content: ReactNode;
};

/** Keep the scroll owner and the editor mounted at the same width behind the drawer. */
export function PhonePage({
  children,
  drawer,
  className = '',
}: {
  children: ReactNode;
  drawer?: Drawer;
  className?: string;
}) {
  const panel = useRef<HTMLElement>(null);
  const open = !!drawer?.open;
  usePluginBack(() => {
    if (!drawer?.open) return false;
    drawer.close();
    return true;
  });
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLButtonElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <div className={'phone-page ' + className}>
      <div className="phone-main" inert={open}>
        {children}
      </div>
      {drawer && (
        <div className="phone-drawer" data-open={open} inert={!open} aria-hidden={!open}>
          <div className="phone-scrim" onClick={drawer.close} />
          <aside
            className="phone-panel"
            ref={panel}
            role={open ? 'dialog' : undefined}
            aria-modal={open || undefined}
            aria-label={drawer.title}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !event.defaultPrevented) {
                event.preventDefault();
                event.stopPropagation();
                drawer.close();
              }
            }}
          >
            {!drawer.ownHeader && (
              <div className="phone-panel-head">
                <h2>{drawer.title}</h2>
                <Button
                  className="phone-icon"
                  aria-label={'关闭' + drawer.title}
                  variant="ghost"
                  onClick={drawer.close}
                >
                  <X size={19} />
                </Button>
              </div>
            )}
            <div className="phone-panel-scroll">{drawer.content}</div>
          </aside>
        </div>
      )}
    </div>
  );
}

// Android's native date and time controls draw no placeholder for empty values.
// Keep the actual input as the touch target so the system picker and Clear work.
export function PhoneDateField({
  label,
  accessibleName = label,
  type = 'date',
  value,
  change,
  required = false,
  disabled = false,
  empty = required ? '选择日期' : '未设置',
  variant,
}: {
  label: string;
  accessibleName?: string;
  type?: 'date' | 'time';
  value: string;
  change: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  empty?: string;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <Field label={label}>
      <div className="phone-date-control">
        <Input
          type={type}
          aria-label={accessibleName}
          aria-description={value ? undefined : empty}
          required={required}
          disabled={disabled}
          value={value}
          variant={variant}
          onChange={(event) => change(event.target.value)}
        />
        {!value && <span aria-hidden="true">{empty}</span>}
      </div>
    </Field>
  );
}
