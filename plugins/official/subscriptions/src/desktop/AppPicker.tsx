import { memo, startTransition, useEffect, useRef, useState } from 'react';
import { Button, Select } from '@islune/ui';
import { ChevronLeft, Plus } from 'lucide-react';
import { AppIcon } from '../AppIcon';
import { appCategories, apps, searchApps, type AppPreset } from '../apps';
import { Search } from './Search';
import { useRevealMore } from './useRevealMore';

const AppChoice = memo(function AppChoice({
  app,
  selected,
  onSelect,
}: {
  app: AppPreset;
  selected?: boolean;
  onSelect: (name: string, preset?: AppPreset) => void;
}) {
  return (
    <Button
      variant="ghost"
      className="sub-choice"
      onClick={() => onSelect(app.name, app)}
      aria-pressed={selected}
      title={app.name}
    >
      <AppIcon name={app.name} size={40} />
      <span>{app.name}</span>
    </Button>
  );
});

export function AppPicker({
  selected,
  onSelect,
  onBack,
}: {
  selected?: AppPreset;
  onSelect: (name: string, preset?: AppPreset) => void;
  onBack?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const picker = useRef<HTMLDivElement>(null);
  // Let the bottom sheet start moving before mounting the remaining preset buttons.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setReady(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  function resetScroll() {
    const body = picker.current?.parentElement;
    if (body) body.scrollTop = 0;
  }
  const matches = searchApps(query, category);
  const { limit, hasMore, more, showMore } = useRevealMore(ready ? matches.length : 0, 30, '0px');
  const custom = () => onSelect(query.trim());

  return (
    <div className="sub-picker" ref={picker}>
      <div className="sub-picker-bar">
        {onBack && (
          <Button isIconOnly variant="ghost" aria-label="返回表单" onClick={onBack}>
            <ChevronLeft size={17} />
          </Button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (matches.length === 1) onSelect(matches[0].name, matches[0]);
            else if (!matches.length) custom();
          }}
        >
          <Search
            label="搜索应用"
            placeholder={`搜索 ${apps.length} 个应用`}
            value={query}
            onChange={(value) => {
              resetScroll();
              setQuery(value);
            }}
            autoFocus
          />
        </form>
        <Select
          aria-label="应用分类"
          value={category}
          onChange={(e) => {
            resetScroll();
            setCategory(e.target.value);
          }}
        >
          <option value="">全部分类</option>
          {appCategories.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </Select>
        <Button className="sub-custom" variant="ghost" onClick={custom}>
          <Plus size={16} />
          自定义
        </Button>
      </div>
      {matches.length ? (
        <div className="sub-choices">
          {matches.slice(0, ready ? limit : 5).map((app) => (
            <AppChoice
              key={app.name}
              app={app}
              selected={selected && selected === app}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : (
        <div className="sub-no-app">
          <p>没有匹配的应用</p>
          <Button onClick={custom}>用这个名称自定义订阅</Button>
        </div>
      )}
      {hasMore && (
        <Button className="sub-reveal" ref={more} variant="ghost" onClick={showMore}>
          显示更多应用
        </Button>
      )}
    </div>
  );
}
