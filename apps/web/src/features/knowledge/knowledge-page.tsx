import { TenantRole } from '@repix/contracts';
import type {
  KnowledgeEntryDto,
  KnowledgeEntryState,
  KnowledgeEntryType,
  KnowledgeListDto,
} from '@repix/contracts';
import { useEffect, useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { AddCircleIcon, AltArrowRightIcon, RestartIcon } from '@/components/ui/icons';
import { Listbox } from '@/components/ui/listbox';
import { SearchInput } from '@/components/ui/search-input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { EntryEditor, type EditorTarget } from './entry-editor';
import { entrySummary } from './entry-summary';
import { knowledgeApi } from './knowledge-api';
import {
  CLOSURE_STATUS_BADGES,
  KNOWLEDGE_TYPES,
  STATE_BADGES,
  TYPE_META,
  entryTitle,
} from './knowledge-labels';
import { QuestionPreview } from './question-preview';

type StateFilter = 'active' | KnowledgeEntryState;

const STATE_FILTER_KEYS: Record<StateFilter, MessageKey> = {
  active: 'knowledgeFilterActive',
  draft: 'knowledgeFilterDrafts',
  approved: 'knowledgeFilterApproved',
  archived: 'knowledgeFilterArchived',
};

const STATE_FILTERS: readonly StateFilter[] = ['active', 'draft', 'approved', 'archived'];

const SEARCH_DELAY_MS = 300;

/** Today's date in the workspace timezone, matching how the API judges closures. */
function todayIn(timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function KnowledgePage(): ReactElement | null {
  const { session } = useAuth();
  const workspace = session?.activeWorkspace;
  if (!workspace) {
    return null;
  }
  return (
    <KnowledgeContent
      key={workspace.id}
      workspaceId={workspace.id}
      timezone={workspace.timezone}
      canEdit={workspace.role === TenantRole.Owner || workspace.role === TenantRole.Admin}
    />
  );
}

function EntryBadges({
  entry,
  showState,
  className,
}: {
  entry: KnowledgeEntryDto;
  showState: boolean;
  className: string;
}): ReactElement {
  const { t } = useLocale();
  return (
    <span className={`flex-wrap items-center gap-1.5 ${className}`}>
      {entry.closureStatus ? (
        <Badge variant={CLOSURE_STATUS_BADGES[entry.closureStatus].variant}>
          {t(CLOSURE_STATUS_BADGES[entry.closureStatus].key)}
        </Badge>
      ) : null}
      {entry.pendingContent ? <Badge variant="info">{t('knowledgePendingBadge')}</Badge> : null}
      {showState ? (
        <Badge variant={STATE_BADGES[entry.state].variant}>
          {t(STATE_BADGES[entry.state].key)}
        </Badge>
      ) : null}
    </span>
  );
}

function KnowledgeContent({
  workspaceId,
  timezone,
  canEdit,
}: {
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
}): ReactElement {
  const { locale, t } = useLocale();
  const [type, setType] = useState<KnowledgeEntryType>('service');
  const [stateFilter, setStateFilter] = useState<StateFilter>('active');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<{ key: string; list: KnowledgeListDto | null } | null>(null);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [reloadSeed, setReloadSeed] = useState(0);
  const today = todayIn(timezone);

  const key = `${type}:${stateFilter}:${query}:${String(reloadSeed)}`;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const state = stateFilter === 'active' ? undefined : stateFilter;
    async function load(): Promise<void> {
      try {
        const list = await knowledgeApi.list(
          workspaceId,
          { type, state, q: query || undefined },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData({ key, list });
        }
      } catch {
        if (!controller.signal.aborted) {
          setData({ key, list: null });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId, type, stateFilter, query, key]);

  const reload = (): void => setReloadSeed((seed) => seed + 1);

  // Closures need branch names; they come from the same list endpoint, refreshed when the editor opens.
  const needsBranches = type === 'closure' || target !== null;
  useEffect(() => {
    if (!needsBranches) {
      return undefined;
    }
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const list = await knowledgeApi.list(workspaceId, { type: 'branch' }, controller.signal);
        if (!controller.signal.aborted) {
          setBranches(
            list.items.flatMap((item) =>
              item.type === 'branch' ? [{ id: item.id, name: item.content.name }] : [],
            ),
          );
        }
      } catch {
        // Closures still save for the whole business without the branch list.
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId, needsBranches]);

  const ready = data?.key === key ? data : null;
  const branchName = (id: string | null): string | null =>
    id ? (branches.find((branch) => branch.id === id)?.name ?? null) : null;

  function openEntry(entry: KnowledgeEntryDto): void {
    setNotice(null);
    setTarget({ kind: 'existing', entry });
  }

  async function reloadTarget(): Promise<void> {
    if (target?.kind !== 'existing') {
      return;
    }
    try {
      setTarget({ kind: 'existing', entry: await knowledgeApi.get(workspaceId, target.entry.id) });
      setNotice(null);
    } catch {
      setTarget(null);
    }
    reload();
  }

  const editorKey =
    target?.kind === 'existing'
      ? `${target.entry.id}:${String(target.entry.version)}`
      : `new:${target?.type ?? ''}`;
  const meta = TYPE_META[type];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{t('knowledgeTitle')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('knowledgeSubtitle')}</p>
        </div>
        {ready?.list ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t('knowledgeCount')
              .replace(
                '{count}',
                ready.list.counts.active.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
              )
              .replace(
                '{limit}',
                ready.list.counts.limit.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
              )}
          </p>
        ) : null}
      </header>

      {!canEdit ? <Alert variant="info">{t('knowledgeReadOnlyNotice')}</Alert> : null}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-7">
          <SegmentedTabs
            layout="scroll"
            label={t('knowledgeTypeFilterLabel')}
            value={type}
            options={KNOWLEDGE_TYPES.map((value) => ({
              value,
              label: t(TYPE_META[value].labelKey),
              icon: TYPE_META[value].icon,
            }))}
            onChange={(next) => {
              setType(next);
              setSearch('');
              setQuery('');
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              wrapperClassName="min-w-48 flex-1"
              aria-label={t('knowledgeSearchLabel')}
              placeholder={t('knowledgeSearchPlaceholder')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {canEdit ? (
              <>
                <Listbox
                  aria-label={t('knowledgeStateFilterLabel')}
                  value={stateFilter}
                  className="w-48"
                  options={STATE_FILTERS.map((value) => ({
                    value,
                    label: t(STATE_FILTER_KEYS[value]),
                  }))}
                  onChange={setStateFilter}
                />
                <Button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setTarget({ kind: 'new', type });
                  }}
                >
                  <AddCircleIcon aria-hidden="true" className="size-4" />
                  <span>{t(meta.addKey)}</span>
                </Button>
              </>
            ) : null}
          </div>

          <Card className="p-2">
            {!ready ? (
              <ul aria-hidden="true" className="space-y-1">
                {[0, 1, 2].map((row) => (
                  <li key={row} className="flex items-center gap-3 px-3 py-3">
                    <span className="repix-skeleton size-9 shrink-0 rounded-xs" />
                    <span className="flex-1 space-y-2">
                      <span className="repix-skeleton block h-3 w-1/3" />
                      <span className="repix-skeleton block h-3 w-2/3" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : !ready.list ? (
              <div className="space-y-3 p-3">
                <Alert variant="error">{t('knowledgeLoadError')}</Alert>
                <Button type="button" variant="outline" size="sm" onClick={() => reload()}>
                  <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
                  <span>{t('retryAction')}</span>
                </Button>
              </div>
            ) : ready.list.items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <meta.icon aria-hidden="true" className="size-6" />
                </span>
                <p className="text-sm font-semibold text-foreground">
                  {query || stateFilter !== 'active'
                    ? t('knowledgeEmptyFiltered')
                    : t('knowledgeEmptyTitle')}
                </p>
                {query || stateFilter !== 'active' ? null : (
                  <>
                    <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                      {canEdit ? t(meta.emptyKey) : t('knowledgeEmptyAgent')}
                    </p>
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => setTarget({ kind: 'new', type })}
                      >
                        <AddCircleIcon aria-hidden="true" className="size-4" />
                        <span>{t(meta.addKey)}</span>
                      </Button>
                    ) : null}
                  </>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {ready.list.items.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => openEntry(entry)}
                      // One set of badges: under the text on phones, beside it on wider screens.
                      className="repix-press grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-sm px-3 py-3 text-start transition-colors duration-(--duration-base) hover:bg-muted sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
                    >
                      <span className="row-span-2 flex size-9 items-center justify-center self-start rounded-xs bg-muted text-muted-foreground sm:row-span-1 sm:self-center">
                        <meta.icon aria-hidden="true" className="size-4.5" />
                      </span>
                      <span className="min-w-0">
                        <span
                          dir="auto"
                          className="block truncate text-sm font-semibold text-foreground"
                        >
                          {entryTitle(entry)}
                        </span>
                        <span dir="auto" className="block truncate text-sm text-muted-foreground">
                          {entrySummary(
                            entry,
                            t,
                            locale,
                            entry.type === 'closure' ? branchName(entry.content.branchId) : null,
                          )}
                        </span>
                      </span>
                      <EntryBadges
                        entry={entry}
                        showState={canEdit}
                        className="col-start-2 row-start-2 flex sm:col-start-3 sm:row-start-1 sm:justify-end"
                      />
                      <AltArrowRightIcon
                        aria-hidden="true"
                        className="col-start-3 row-span-2 row-start-1 size-4 text-muted-foreground sm:col-start-4 sm:row-span-1 rtl:-scale-x-100"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="xl:sticky xl:top-4 xl:col-span-5">
          <QuestionPreview workspaceId={workspaceId} onOpen={openEntry} />
        </div>
      </div>

      <Drawer
        variant="panel"
        open={target !== null}
        label={
          target?.kind === 'existing'
            ? t(canEdit ? 'knowledgeEditorEdit' : 'knowledgeEditorView')
            : t(meta.addKey)
        }
        onClose={() => setTarget(null)}
      >
        {target ? (
          <EntryEditor
            key={editorKey}
            workspaceId={workspaceId}
            target={target}
            canEdit={canEdit}
            today={today}
            branches={branches}
            notice={notice}
            onClose={() => setTarget(null)}
            onReload={() => void reloadTarget()}
            onSaved={(entry, message) => {
              setNotice(message);
              setTarget({ kind: 'existing', entry });
              reload();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}
