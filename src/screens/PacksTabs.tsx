import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { syncConfigured } from '../data/sync/supabase';
import { navigate } from '../hooks/useRoute';

const PATHS = { mine: '/packs', public: '/gallery' } as const;

/**
 * The two lists on the Packs page: the host's own packs and the public ones. Each has
 * its own address, so the tabs move between pages. A build with no Supabase project
 * has no public packs and so no tabs.
 */
export function PacksTabs({ current }: { current: keyof typeof PATHS }) {
  if (!syncConfigured) return null;
  return (
    <Tabs value={current} onValueChange={(tab) => navigate(PATHS[tab as keyof typeof PATHS])}>
      <TabsList>
        <TabsTrigger value="mine">Your packs</TabsTrigger>
        <TabsTrigger value="public">Public packs</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
