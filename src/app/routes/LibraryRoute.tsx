import React, { useState } from 'react';
import { CHARACTER_PRESETS } from '../../../studio-core/src/content/characters/presets';
import { ALL_SCENE_SPECS_V3 } from '../../scene/specs';
import { BUILTIN_STUDIO_ASSETS } from '../../studio/assetLibrary';
import { Button, Panel, Tabs } from '../../ui';
import { useStudio } from '../store/studioState';

export const LibraryRoute: React.FC = () => {
  const { notify } = useStudio();
  const [tab, setTab] = useState('characters');

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { id: 'characters', label: 'Nhân vật', count: CHARACTER_PRESETS.length },
            { id: 'scenes', label: 'Bối cảnh', count: ALL_SCENE_SPECS_V3.length },
            { id: 'assets', label: 'Vật thể', count: BUILTIN_STUDIO_ASSETS.length },
          ]}
        />
        <Button variant="primary" size="sm" onClick={() => notify('Đã sẵn sàng dùng trong kịch bản script.md', 'success')}>
          Thêm vào tập
        </Button>
      </div>

      {tab === 'characters' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CHARACTER_PRESETS.map((c) => (
            <Panel key={c.id} title={c.name}>
              <p className="font-mono text-xs text-[var(--text-muted)]">{c.id}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Archetype: {c.archetype}</p>
            </Panel>
          ))}
        </div>
      ) : null}

      {tab === 'scenes' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_SCENE_SPECS_V3.map((s) => (
            <Panel key={s.id} title={s.titleVi}>
              <p className="font-mono text-xs text-[var(--text-muted)]">{s.id}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Loại: {s.kind}</p>
            </Panel>
          ))}
        </div>
      ) : null}

      {tab === 'assets' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BUILTIN_STUDIO_ASSETS.slice(0, 60).map((a) => (
            <Panel key={a.assetId} title={a.name}>
              <p className="font-mono text-xs text-[var(--text-muted)]">{a.assetId}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{a.category}</p>
            </Panel>
          ))}
        </div>
      ) : null}
    </div>
  );
};
