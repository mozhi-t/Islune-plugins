import { getPluginDevice } from '@islune/plugin-sdk/ui';
import { Button } from '@islune/ui';
import type { Settlement } from '../useSettlement';

export function RateNotice({ settlement }: { settlement: Settlement }) {
  if (!settlement.unavailable) return null;
  return (
    <div className="sub-rate-notice" role="status">
      <span>订阅含多种币种，暂时无法获取完整汇率，已按原币分别统计。</span>
      <Button
        variant={getPluginDevice() === 'mobile' ? 'outline' : 'ghost'}
        onClick={settlement.retry}
      >
        重试
      </Button>
    </div>
  );
}
