import { Button, ListBox, SelectControl } from '@islune/ui';
import { Check, Copy } from 'lucide-react';
import { useContext, useEffect, useRef, useState } from 'react';
import { NoteEditing } from './note-editing';

interface CodeBarProps {
  language: string;
  languages: readonly { value: string; label: string }[];
  onLanguageChange: (value: string) => void;
  getSource: () => string;
}

export function NoteCodeBar({ language, languages, onLanguageChange, getSource }: CodeBarProps) {
  const { editable } = useContext(NoteEditing);
  const currentLanguage = languages.find(({ value }) => value === language);
  const options = currentLanguage
    ? languages
    : [...languages, { value: language, label: language }];
  const [status, setStatus] = useState('复制');
  const attempt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      attempt.current++;
      window.clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    const current = ++attempt.current;
    window.clearTimeout(timer.current);
    setStatus('复制');
    let result = '已复制';
    try {
      await navigator.clipboard.writeText(getSource());
    } catch {
      result = '复制失败';
    }
    if (current !== attempt.current) return;
    setStatus(result);
    timer.current = window.setTimeout(() => setStatus('复制'), 1600);
  };

  return (
    <>
      <SelectControl
        aria-label="代码语言"
        className="islune-select note-code-language"
        isDisabled={!editable}
        value={language}
        onChange={(key) => {
          if (editable && key != null) onLanguageChange(String(key));
        }}
      >
        <SelectControl.Trigger data-note-tip="选择代码语言">
          <SelectControl.Value>{currentLanguage?.label ?? language}</SelectControl.Value>
          <SelectControl.Indicator />
        </SelectControl.Trigger>
        <SelectControl.Popover
          className="note-language-list"
          maxHeight={300}
          placement="bottom start"
        >
          <ListBox items={options}>
            {({ value, label }) => (
              <ListBox.Item id={value} textValue={label}>
                {label}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            )}
          </ListBox>
        </SelectControl.Popover>
      </SelectControl>
      <Button
        aria-label="复制代码"
        variant="ghost"
        className="note-code-copy"
        data-copied={status === '已复制' || undefined}
        onClick={copy}
      >
        <span className="note-code-copy-icons" aria-hidden="true">
          <Copy size={14} />
          <Check size={15} strokeWidth={2.5} />
        </span>
        <span aria-live="polite">{status}</span>
      </Button>
    </>
  );
}
