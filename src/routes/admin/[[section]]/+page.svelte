<script lang="ts">
  import { page } from '$app/state';
  import { t, type TranslationKey } from '$lib/i18n';
  import { postCategoryLabels, businessCategoryLabel } from '$lib/i18n/labels';
  import { postCategories } from '$lib/data/posts';
  import { isReportReason } from '$lib/data/reports';
  import { adminSections, type AdminSection } from '$lib/data/admin-sections';
  import type { AdminRow } from '$lib/data/moderation.server';
  import { formatDate, formatNumber } from '$lib/i18n/format';
  import BusinessFields from '$lib/components/admin/BusinessFields.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let locale = $derived(page.data.locale ?? 'en');
  const sections: Record<AdminSection, TranslationKey> = {
    dashboard:'adminDashboard', reports:'adminReports', posts:'adminPosts', comments:'comments', settings:'adminSettings',
    flags:'adminFlags', keywords:'adminKeywords', users:'adminUsers', businesses:'directory', locations:'adminLocations', logs:'adminLogs'
  };
  const groups: Record<string, TranslationKey> = {
    posting:'adminPosting', comments:'comments', reactions:'adminReactions', editing:'adminEditing',
    moderation:'adminModeration', accounts:'adminUsers', feed:'feed', site:'adminSite'
  };
  const statuses: Record<string, TranslationKey> = {
    hidden:'itemHidden', deleted:'adminDeleted', pinned:'adminPinned', visible:'itemVisible',
    reported:'adminReports', featured:'directoryFeatured', banned:'authorBanned', user:'adminRoleUser',
    admin:'adminRoleAdmin', moderator:'adminRoleModerator', setting:'adminSettings', post:'reportedPost', comment:'reportedComment'
  };
  const metrics: Record<string, TranslationKey> = {
    users_today:'adminUsersToday',users_week:'adminUsersWeek',active_posters:'adminActivePosters',
    posts_today:'adminPostsToday',posts_week:'adminPostsWeek',comments_today:'adminCommentsToday',comments_week:'adminCommentsWeek',
    reports_today:'adminReportsToday',reports_week:'adminReportsWeek',open_reports:'adminOpenReports',
    hidden_posts:'adminHiddenPosts',bans:'adminBans'
  };
  const actions: Record<string,TranslationKey> = {
    hide:'hideItem',unhide:'unhideItem',pin:'adminPin',unpin:'adminUnpin',delete:'deleteContent',restore:'adminRestore',
    dismiss:'adminDismiss',ban:'banAuthor',unban:'adminUnban',limit:'adminLimit',override:'adminOverride',reset_name:'adminResetName'
  };
  const roles: Record<string, TranslationKey> = {
    user:'adminRoleUser', admin:'adminRoleAdmin', moderator:'adminRoleModerator', bn:'languageBengali', en:'languageEnglish'
  };
  const flags: Record<string, TranslationKey> = { admin_ui:'adminConsole', view_counts:'views' };
  const directoryCategories = ['food','grocery','services','health','clinic','pharmacy','coaching','electrician','transport'];
  let grouped = $derived(Object.fromEntries(Object.keys(groups).map(group => [group, data.items.filter(row => row.group === group)])));
  let filtersVisible = $derived(['reports','posts','comments','businesses','users','locations','keywords','logs'].includes(data.section));
  let categoryVisible = $derived(['reports','posts','comments','businesses'].includes(data.section));
  function link(pageNumber: number, exportPage = false) {
    const params = new URLSearchParams();
    if (data.filters.q) params.set('q', data.filters.q);
    if (data.filters.filter) params.set('filter', data.filters.filter);
    if (data.filters.category) params.set('category', data.filters.category);
    if (!exportPage && pageNumber > 1) params.set('page', String(pageNumber));
    return (exportPage ? '/admin/export/' : '/admin/') + data.section + (params.size ? '?' + params : '');
  }
  function settingValue(value: AdminRow['value']) {
    if (typeof value === 'boolean') return t(value ? 'adminEnabled' : 'adminDisabled', locale);
    if (typeof value === 'number') return formatNumber(value, locale);
    return roles[value] ? t(roles[value], locale) : value || '—';
  }
  function permittedFilters() {
    if (data.section === 'users') return ['user','moderator','admin','banned'];
    if (data.section === 'businesses') return ['visible','hidden','featured'];
    if (data.section === 'logs') return ['setting','post','comment','user'];
    if (['posts','comments','reports'].includes(data.section)) return ['visible','hidden','deleted','reported','pinned'];
    return [];
  }
  let statusFilters = $derived(permittedFilters());
</script>

<svelte:head><title>{t(sections[data.section], locale)} | {t('adminConsole', locale)}</title></svelte:head>
<h1>{t(sections[data.section], locale)}</h1>

<nav class="admin-nav" aria-label={t('adminConsole', locale)}>
  {#each (data.admin ? adminSections : ['reports','posts'] as const) as section}
    <a href={section === 'dashboard' ? '/admin' : '/admin/' + section}
      aria-current={data.section === section ? 'page' : undefined}>{t(sections[section], locale)}</a>
  {/each}
</nav>

{#if form?.issue}<p class="form-error" role="alert">{t(form.issue, locale)}
  {#if 'line' in form && form.line}{t('adminCsvLine', locale)} {formatNumber(Number(form.line), locale)}{/if}
</p>{/if}
{#if data.saved}<p role="status">{t('moderationSaved', locale)}</p>{/if}

{#if form?.pending}
  <form method="POST" class="form-card">
    <h2>{t('adminConfirm', locale)}</h2>
    <p>{t('adminConfirmText', locale)}</p>
    {#each form.pending as [name, value]}<input type="hidden" {name} {value} />{/each}
    <input type="hidden" name="confirmed" value="yes" />
    <button class="primary" type="submit">{t('adminConfirm', locale)}</button>
    <a class="secondary" href={link(data.filters.page)}>{t('cancel', locale)}</a>
  </form>
{:else}
  {#if filtersVisible}
    <form class="form-card" method="GET">
      <label>{t('adminSearch', locale)} <input name="q" value={data.filters.q} maxlength="120" /></label>
      {#if statusFilters.length}
        <label>{t('adminFilter', locale)} <select name="filter" value={data.filters.filter}>
          <option value="">{t('directoryAll', locale)}</option>
          {#each statusFilters as value}<option {value}>{t(statuses[value], locale)}</option>{/each}
        </select></label>
      {/if}
      {#if categoryVisible}
        <label>{t('category', locale)} <select name="category" value={data.filters.category}>
          <option value="">{t('directoryAll', locale)}</option>
          {#each (data.section === 'businesses' ? directoryCategories : postCategories) as category}
            <option value={category}>{t(data.section === 'businesses' ? businessCategoryLabel(category)
              : postCategoryLabels[category as keyof typeof postCategoryLabels], locale)}</option>
          {/each}
        </select></label>
      {/if}
      <button class="secondary" type="submit">{t('adminSearch', locale)}</button>
    </form>
  {/if}
  {#if data.admin && (data.section === 'reports' || data.section === 'logs')}
    <a class="secondary" href={link(1, true)}>{t('adminExport', locale)}</a>
  {/if}

  {#if data.section === 'dashboard' && data.dashboard}
    <dl class="admin-statistics">
      {#each Object.entries(metrics) as [key, label]}
        <div class="post-card"><dt>{t(label, locale)}</dt><dd>{formatNumber(data.dashboard[key] ?? 0, locale)}</dd></div>
      {/each}
      {#each postCategories as category}
        <div class="post-card"><dt>{t(postCategoryLabels[category], locale)}</dt>
          <dd>{formatNumber(data.dashboard.categories?.[category] ?? 0, locale)}</dd></div>
      {/each}
    </dl>
  {:else if data.section === 'settings'}
    {#each Object.entries(grouped).filter(([, rows]) => rows.length) as [group, rows] (group)}
      <form method="POST" class="form-card">
        <h2>{t(groups[group], locale)}</h2>
        <input type="hidden" name="group" value={group} />
        {#each rows ?? [] as row (row.key)}
          <div class="setting">
            <label>
              {locale === 'bn' ? row.label_bn : row.label_en}
              {#if row.type === 'bool'}
                <select name={`setting:bool:${row.key}`} value={String(row.value)}>
                  <option value="true">{t('adminEnabled', locale)}</option>
                  <option value="false">{t('adminDisabled', locale)}</option>
                </select>
              {:else if row.type === 'enum'}
                <select name={`setting:enum:${row.key}`} value={row.value}>
                  {#each row.choices ?? [] as choice}<option value={choice}>{settingValue(choice)}</option>{/each}
                </select>
              {:else if row.type === 'int'}
                <input name={`setting:int:${row.key}`} type="number" min={row.min} max={row.max} value={row.value} required />
              {:else}
                <input name={`setting:text:${row.key}`} maxlength={row.max} value={row.value} />
              {/if}
            </label>
            <p>{locale === 'bn' ? row.description_bn : row.description_en}</p>
            <p class="form-note">{t('adminDefault', locale)} {settingValue(row.default)}
              {#if row.min !== null && row.max !== null}
                · {t('adminAllowed', locale)} {formatNumber(row.min, locale)}–{formatNumber(row.max, locale)}
              {/if}
            </p>
            {#if row.updated_by}
              <p class="form-note">{t('adminLastChanged', locale)} {row.changed_by ?? '—'} · {formatDate(row.updated_at, locale)}</p>
            {/if}
          </div>
        {/each}
        <div class="admin-actions">
          <button class="primary" type="submit" name="op" value="save_settings">{t('adminSave', locale)}</button>
          <button class="secondary" type="submit" name="op" value="reset_settings">{t('adminReset', locale)}</button>
        </div>
      </form>
    {/each}
  {:else if data.section === 'flags'}
    {#each data.items as row (row.key)}
      <form method="POST" class="form-card">
        <h2>{flags[row.key] ? t(flags[row.key], locale) : row.key}</h2>
        <p>{locale === 'bn' ? row.description_bn : row.description_en}</p>
        <input type="hidden" name="op" value="flag" /><input type="hidden" name="flag" value={row.key} />
        <label>{t('adminState', locale)}
          <select name="enabled" value={String(row.enabled)} disabled={row.key === 'admin_ui'}>
            <option value="true">{t('adminEnabled', locale)}</option><option value="false">{t('adminDisabled', locale)}</option>
          </select>
        </label>
        {#if row.key !== 'admin_ui'}<button class="primary">{t('adminSave', locale)}</button>{/if}
      </form>
    {/each}
  {:else if data.section === 'keywords'}
    <form method="POST" class="form-card">
      <label>{t('adminTestSentence', locale)} <textarea name="sentence" rows="3" maxlength="10000" required></textarea></label>
      <button class="secondary" name="op" value="test_keyword">{t('adminTest', locale)}</button>
      {#if form?.matches}
        {#if form.matches.length === 0}<p role="status">{t('adminNoMatches', locale)}</p>{/if}
        {#each form.matches as match}
          <p>{match.word} · {t(match.action === 'block' ? 'adminBlock' : 'adminReview', locale)}</p>
        {/each}
      {/if}
    </form>
    {#snippet keyword(row?: AdminRow)}
      <form method="POST" class="form-card">
        <input type="hidden" name="op" value="keyword" />
        <input type="hidden" name="id" value={row?.id ?? ''} />
        <label>{t('adminKeyword', locale)} <input name="term" value={row?.word ?? ''} maxlength="100" required /></label>
        <label>{t('adminMatch', locale)} <select name="match" value={row?.match_type ?? 'whole_word'}>
          <option value="whole_word">{t('adminWholeWord', locale)}</option><option value="contains">{t('adminContains', locale)}</option>
        </select></label>
        <label>{t('adminAction', locale)} <select name="effect" value={row?.action ?? 'block'}>
          <option value="block">{t('adminBlock', locale)}</option><option value="review">{t('adminReview', locale)}</option>
        </select></label>
        <div class="admin-actions">
          <button class="primary" name="operation" value="save">{t(row ? 'adminSave' : 'adminAdd', locale)}</button>
          {#if row}<button class="secondary" name="operation" value="remove">{t('deleteContent', locale)}</button>{/if}
        </div>
      </form>
    {/snippet}
    {@render keyword()}
    {#each data.items as row (row.id)}{@render keyword(row)}{/each}
  {:else if data.section === 'businesses'}
    <details class="post-card"><summary>{t('adminAddBusiness', locale)}</summary>
      <form class="form-card" method="POST"><BusinessFields {locale} locations={data.locations} /></form>
    </details>
    <form class="form-card" method="POST" enctype="multipart/form-data">
      <label>{t('adminCsv', locale)} <input type="file" name="csv" accept=".csv,text/csv" required /></label>
      <button class="secondary" name="op" value="import">{t('adminImport', locale)}</button>
    </form>
    {#each data.items as row (row.id)}
      <details class="post-card">
        <summary>{locale === 'bn' ? row.name_bn : row.name_en}
          {#if row.is_hidden} · {t('itemHidden', locale)}{/if}
        </summary>
        <form class="form-card" method="POST"><BusinessFields item={row} {locale} locations={data.locations} /></form>
      </details>
    {/each}
  {:else if data.section === 'locations'}
    {#each data.items as row (row.id)}
      <details class="post-card location" style:--depth={Math.max(0, Math.min(4, row.path.split('/').filter(Boolean).length - 1))}>
        <summary>{locale === 'bn' ? row.display_bn : row.display_en}</summary>
        <p class="admin-code">{row.path}</p>
        <form class="form-card" method="POST">
          <input type="hidden" name="op" value="location" /><input type="hidden" name="id" value={row.id} />
          <label>{t('adminNameBn', locale)} <input name="name_bn" value={row.display_bn} maxlength="120" required /></label>
          <label>{t('adminNameEn', locale)} <input name="name_en" value={row.display_en} maxlength="120" required /></label>
          <label><span><input type="checkbox" name="launch" checked={row.is_launch_zone} /> {t('adminLaunchZone', locale)}</span></label>
          <label><span><input type="checkbox" name="verified" checked={row.bn_verified} /> {t('adminVerifiedName', locale)}</span></label>
          <button class="primary">{t('adminSave', locale)}</button>
        </form>
      </details>
    {/each}
  {:else if data.section === 'users'}
    {#each data.items as row (row.id)}
      <article class="post-card">
        <h2>{row.display_name}</h2>
        {#if row.email}<p>{row.email}</p>{/if}
        <p>{t(roles[row.role], locale)} · {locale === 'bn' ? row.location_bn : row.location_en}</p>
        <p class="post-meta">{t('adminJoined', locale)} {formatDate(row.created_at, locale)}
          {#if row.is_banned} · {t('authorBanned', locale)}{/if}
        </p>
        <p>{t('adminPosts', locale)} {formatNumber(row.posts, locale)} · {t('comments', locale)} {formatNumber(row.comments, locale)} ·
          {t('reportTotal', locale)} {formatNumber(row.reports, locale)}</p>
        {#if row.posting_limited_until}<p>{t('adminLimitUntil', locale)} {formatDate(row.posting_limited_until, locale)}</p>{/if}
        {#if row.posts_per_day_override !== null}<p>{t('adminOverride', locale)} {formatNumber(row.posts_per_day_override, locale)}</p>{/if}
        {#if row.history.length}<details><summary>{t('adminHistory', locale)}</summary>
          {#each row.history as history}
            <p>{formatDate(history.happened_at, locale)} · {actions[history.action.split('.')[1]] ? t(actions[history.action.split('.')[1]], locale) : t('authorBanned', locale)}
            {#if history.reason} · {history.reason}{/if}</p>
          {/each}
        </details>{/if}
        {#each [row.id === data.viewerId ? null : row.is_banned ? 'unban' : 'ban', row.id === data.viewerId ? null : 'limit', 'override', 'reset_name'] as operation}
          {#if operation}
            <details><summary>{t(actions[operation], locale)}</summary>
              <form class="form-card" method="POST">
                <input type="hidden" name="op" value="user" /><input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="operation" value={operation} />
                {#if operation === 'limit' || operation === 'override'}
                  <label>{t(operation === 'limit' ? 'adminLimitDays' : 'adminOverride', locale)}
                    <input type="number" name="amount" min="0" max={operation === 'limit' ? 365 : 1000}
                      required={operation === 'limit'} value={operation === 'override' ? row.posts_per_day_override ?? '' : ''} />
                  </label>
                  <p class="form-note">{t(operation === 'limit' ? 'adminLimitNote' : 'adminOverrideNote', locale)}</p>
                {/if}
                <label>{t('adminReason', locale)} <input name="reason" required maxlength="500" /></label>
                <button class="secondary">{t(actions[operation], locale)}</button>
              </form>
            </details>
          {/if}
        {/each}
      </article>
    {/each}
  {:else if data.section === 'logs'}
    {#each data.items as row (row.id)}
      <details class="post-card">
        <summary><span class="admin-code">{row.action}</span> · {formatDate(row.happened_at, locale)}</summary>
        <p>{row.actor_name ?? t('adminSystem', locale)} · <span class="admin-code">{row.target}</span></p>
        {#if row.reason}<p>{row.reason}</p>{/if}
        <h3>{t('adminBefore', locale)}</h3><pre>{JSON.stringify(row.old_value, null, 2)}</pre>
        <h3>{t('adminAfter', locale)}</h3><pre>{JSON.stringify(row.new_value, null, 2)}</pre>
      </details>
    {/each}
  {:else if data.section === 'reports' || data.section === 'posts' || data.section === 'comments'}
    {#each data.items as row (row.id)}
      <article class="post-card">
        <h2>{row.title || t(row.kind === 'post' ? 'reportedPost' : 'reportedComment', locale)}</h2>
        <p class="post-meta">{row.author_name} · {formatDate(row.created_at, locale)}
          {#if row.hidden} · {t('itemHidden', locale)}{/if}
          {#if row.deleted} · {t('adminDeleted', locale)}{/if}
          {#if row.pinned} · {t('adminPinned', locale)}{/if}
        </p>
        <p>{row.body}</p>
        {#if row.report_count || row.keyword_review}
          <p>{t('reportTotal', locale)} {formatNumber(row.report_count, locale)}
            {#if row.keyword_review} · {t('adminKeywordReview', locale)}{/if}
          </p>
          <ul>
            {#each Object.entries(row.reasons) as [reason, total]}
              <li>{t(isReportReason(reason) ? reason : 'reportUnknown', locale)} · {formatNumber(total, locale)}</li>
            {/each}
          </ul>
        {/if}
        <div class="admin-actions">
          {#each [row.hidden ? 'unhide' : 'hide', row.deleted ? 'restore' : 'delete',
            row.kind === 'post' && !row.deleted ? (row.pinned ? 'unpin' : 'pin') : null,
            row.report_count || row.keyword_review ? 'dismiss' : null] as operation}
            {#if operation}
              <form method="POST">
                <input type="hidden" name="op" value="content" /><input type="hidden" name="id" value={row.id} />
                <button class="secondary" name="operation" value={operation}>{t(actions[operation], locale)}</button>
              </form>
            {/if}
          {/each}
        </div>
        {#if data.admin && row.author_id && row.author_id !== data.viewerId && !row.banned && data.section === 'reports'}
          <details><summary>{t('banAuthor', locale)}</summary>
            <form class="form-card" method="POST">
              <input type="hidden" name="op" value="user" /><input type="hidden" name="id" value={row.author_id} />
              <label>{t('adminReason', locale)} <input name="reason" maxlength="500" required /></label>
              <button class="secondary" name="operation" value="ban">{t('banAuthor', locale)}</button>
            </form>
          </details>
        {/if}
      </article>
    {/each}
  {/if}
  {#if filtersVisible && !data.items.length}<p class="empty-state">{t('adminEmpty', locale)}</p>{/if}
  <div class="admin-actions">
    {#if data.filters.page > 1}<a class="secondary" href={link(data.filters.page - 1)}>{t('adminPrevious', locale)}</a>{/if}
    {#if data.more}<a class="secondary" href={link(data.filters.page + 1)}>{t('adminNext', locale)}</a>{/if}
  </div>
{/if}

<style>
  .admin-nav,.admin-actions { display:flex; flex-wrap:wrap; gap:0.375rem; }
  .admin-nav a { display:inline-flex; min-height:44px; align-items:center; padding:0.25rem 0.5rem; color:var(--green); }
  .admin-nav a[aria-current] { font-weight:700; text-decoration-thickness:3px; }
  form.form-card, article, details.post-card, .admin-statistics { margin-block:0.75rem; }
  .admin-statistics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.5rem; }
  dt,dd { margin:0; }
  dd { font-size:1.5rem; }
  .setting { display:grid; gap:0.25rem; border-top:1px solid var(--border); padding-block:0.75rem; overflow-wrap:anywhere; }
  .admin-code,pre { overflow-wrap:anywhere; white-space:pre-wrap; }
  summary { min-height:44px; padding-block:0.55rem; cursor:pointer; }
  .location { margin-inline-start:calc(var(--depth)*0.35rem); }
</style>
