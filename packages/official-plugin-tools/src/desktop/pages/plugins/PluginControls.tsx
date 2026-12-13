import { useEffect, useRef } from 'react';
import { SearchField } from '@islune/ui';

export function PluginSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // A WebView can keep its active input when the native window loses focus.
    const blurSearch = () => {
      if (input.current === document.activeElement) input.current?.blur();
    };
    window.addEventListener('blur', blurSearch);
    return () => window.removeEventListener('blur', blurSearch);
  }, []);

  return (
    <SearchField
      className="plugin-search-field"
      aria-label={label}
      value={value}
      onChange={onChange}
    >
      <SearchField.Group>
        <SearchField.SearchIcon />
        <SearchField.Input ref={input} placeholder={label + '…'} />
        <SearchField.ClearButton aria-label="清空搜索" />
      </SearchField.Group>
    </SearchField>
  );
}
