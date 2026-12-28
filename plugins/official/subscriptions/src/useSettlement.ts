import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { surface } from '../../../../packages/official-plugin-tools/src/desktop/services/core';
import { exchangeFor, type RateTable } from './calculations';
import { currencies, type Subscription } from './subscriptions';

const refreshTime = 6 * 60 * 60 * 1000;

export function useSettlement(items: Subscription[], preferred: string, enabled = true) {
  const sources = useMemo(
    () => [...new Set(items.filter((item) => item.active).map((item) => item.currency))].sort(),
    [items],
  );
  const mixed = enabled && sources.length > 1;
  const [choice, setChoice] = useState<{ preferred: string; currency: string }>();
  const target = choice?.preferred === preferred ? choice.currency : preferred;
  const { data, isError, isFetching, isPending, refetch } = useQuery({
    queryKey: ['subscription-exchange-rates'],
    enabled: mixed,
    // The desktop bridge returns a single public table. Names, prices and even
    // the user's currency selection stay in the frame.
    queryFn: () => surface.service<RateTable>({ operation: 'exchangeRates.latest', payload: {} }),
    staleTime: refreshTime,
    refetchInterval: refreshTime,
    networkMode: 'always',
    retry: false,
  });
  return useMemo(() => {
    const exchange = mixed && data && !isError ? exchangeFor(sources, target, data) : undefined;
    const loading = mixed && !exchange && (isFetching || isPending);
    const unavailable = mixed && !exchange && !loading;
    const currency =
      exchange || loading ? target : sources.includes(target) ? target : (sources[0] ?? preferred);
    return {
      currency,
      exchange,
      loading,
      unavailable,
      choices: !mixed ? [] : unavailable ? sources : currencies,
      choose: (currency: string) => setChoice({ preferred, currency }),
      retry: () => {
        if (mixed) void refetch();
      },
    };
  }, [sources, preferred, target, mixed, data, isError, isPending, isFetching, refetch]);
}

export type Settlement = ReturnType<typeof useSettlement>;
