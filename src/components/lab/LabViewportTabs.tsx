import React from 'react';
import { Tabs } from 'radix-ui';
import { Box, Monitor } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';
import { Glassware3DView, type Glassware3DPreset } from './Glassware3DView.tsx';

interface LabViewportTabsProps {
  preset: Glassware3DPreset;
  accentColor?: number;
  secondaryColor?: number;
  liquidLevel?: number;
  angleDeg?: number;
  jacketOn?: boolean;
  caption3d?: string;
  children: React.ReactNode;
}

export const LabViewportTabs: React.FC<LabViewportTabsProps> = ({
  preset,
  accentColor,
  secondaryColor,
  liquidLevel,
  angleDeg,
  jacketOn,
  caption3d,
  children,
}) => {
  const { t } = useI18n();
  return (
    <Tabs.Root defaultValue="2d" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Tabs.List className="glass-subtle inline-flex rounded-lg p-0.5">
          <Tabs.Trigger
            value="2d"
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
          >
            <Monitor className="h-3 w-3" />
            {t('lab.studio2d')}
          </Tabs.Trigger>
          <Tabs.Trigger
            value="3d"
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
          >
            <Box className="h-3 w-3" />
            {t('lab.studio3d')}
          </Tabs.Trigger>
        </Tabs.List>
      </div>
      <Tabs.Content value="2d">{children}</Tabs.Content>
      <Tabs.Content value="3d">
        <Glassware3DView
          preset={preset}
          accentColor={accentColor}
          secondaryColor={secondaryColor}
          liquidLevel={liquidLevel}
          angleDeg={angleDeg}
          jacketOn={jacketOn}
          caption={caption3d}
        />
      </Tabs.Content>
    </Tabs.Root>
  );
};
