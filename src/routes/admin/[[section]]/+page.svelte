<script lang="ts">
  import AdminTable from '$lib/components/admin/AdminTable.svelte';
  import AdminCell from '$lib/components/admin/AdminCell.svelte';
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
  const locale = 'en';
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
  const dashboardPeriods: { name: TranslationKey; values: [string, TranslationKey][] }[] = [
    { name: 'adminToday', values: [['users_today','adminUsers'], ['posts_today','adminPosts'],
      ['comments_today','comments'], ['reports_today','reportTotal']] },
    { name: 'adminWeek', values: [['users_week','adminUsers'], ['posts_week','adminPosts'],
      ['comments_week','comments'], ['reports_week','reportTotal'], ['active_posters','adminActivePosters']] }
  ];
  const headings: Record<string, TranslationKey[]> = {
    users: ['publicName', 'adminAccountDetails', 'adminAction'],
    businesses: ['adminNameEn', 'category', 'adminAction'],
    locations: ['location', 'adminPath', 'adminAction'],
    logs: ['adminAction', 'adminAuditTarget', 'adminAuditDetails'],
    content: ['adminContent', 'adminState', 'adminAction']
  };
  const danger = new Set(['delete','ban','limit','reset_name','dismiss','remove']);
  let badField = $derived(form && 'field' in form ? form.field : undefined);
  const criticalSettings = new Set(['read_only_mode','maintenance_banner_enabled','signups_open','auto_ban_enabled']);
  const actions: Record<string,TranslationKey> = {
    hide:'hideItem',unhide:'unhideItem',pin:'adminPin',unpin:'adminUnpin',delete:'deleteContent',restore:'adminRestore',
    dismiss:'adminDismiss',ban:'banAuthor',unban:'adminUnban',limit:'adminLimit',override:'adminOverride',reset_name:'adminResetName'
  };
  const roles: Record<string, TranslationKey> = {
    user:'adminRoleUser', admin:'adminRoleAdmin', moderator:'adminRoleModerator', bn:'adminLanguageBengali', en:'languageEnglish'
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
<div class="admin-console">
  {#snippet navigation()}
    <nav class="admin-nav" aria-label={t('adminConsole', locale)}>
      {#each (data.admin ? adminSections : ['reports','posts'] as const) as section}
        <a href={section === 'dashboard' ? '/admin' : '/admin/' + section}
          aria-current={data.section === section ? 'page' : undefined}>{t(sections[section], locale)}</a>
      {/each}
    </nav>
  {/snippet}
  <aside class="admin-sidebar">{@render navigation()}</aside>
  <details class="admin-mobile-menu">
    <summary class="secondary">{t('adminMenu', locale)} · {t(sections[data.section], locale)}</summary>
    {@render navigation()}
  </details>
  <div class="admin-workspace">
    <h1>{t(sections[data.section], locale)}</h1>

{#if form?.issue}<p class="notice-status notice-status-error" role="alert">{t(form.issue, locale)}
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
    <section class="admin-dashboard-section admin-attention">
      <h2>{t('adminAttention', locale)}</h2>
      <div class="admin-queues">
        <a href="/admin/reports"><strong>{formatNumber(data.dashboard.open_reports ?? 0, locale)}</strong>
          {t('adminOpenReports', locale)}</a>
        <a href="/admin/posts?filter=hidden"><strong>{formatNumber(data.dashboard.hidden_posts ?? 0, locale)}</strong>
          {t('adminHiddenPosts', locale)}</a>
      </div>
      <p>{t('adminBans', locale)} · {formatNumber(data.dashboard.bans ?? 0, locale)}</p>
    </section>
    {#each dashboardPeriods as period}
      <section class="admin-dashboard-section">
        <h2>{t(period.name, locale)}</h2>
        <dl class="admin-metrics">
          {#each period.values as [key, label]}
            <div><dt>{t(label, locale)}</dt><dd>{formatNumber(data.dashboard[key] ?? 0, locale)}</dd></div>
          {/each}
        </dl>
      </section>
    {/each}
    <section class="admin-dashboard-section">
      <h2>{t('adminByCategory', locale)}</h2>
      <dl class="admin-metrics">
        {#each postCategories as category}
          <div><dt>{t(postCategoryLabels[category], locale)}</dt><dd>{formatNumber(data.dashboard.categories?.[category] ?? 0, locale)}</dd></div>
        {/each}
      </dl>
    </section>
  {:else if data.section === 'settings'}
    {#each Object.entries(grouped).filter(([, rows]) => rows.length) as [group, rows] (group)}
      <form method="POST" class="form-card">
        <h2>{t(groups[group], locale)}</h2>
        <input type="hidden" name="group" value={group} />
        {#each rows ?? [] as row (row.key)}
          <div class="setting" class:admin-critical={criticalSettings.has(row.key)}>
            <label>
              {row.label_en}
              {#if row.type === 'bool'}
                <select name={`setting:bool:${row.key}`} value={String(row.value)} aria-invalid={badField === row.key || undefined} aria-describedby={badField === row.key ? `issue-${row.key}` : undefined}>
                  <option value="true">{t('adminEnabled', locale)}</option>
                  <option value="false">{t('adminDisabled', locale)}</option>
                </select>
              {:else if row.type === 'enum'}
                <select name={`setting:enum:${row.key}`} value={row.value} aria-invalid={badField === row.key || undefined} aria-describedby={badField === row.key ? `issue-${row.key}` : undefined}>
                  {#each row.choices ?? [] as choice}<option value={choice}>{settingValue(choice)}</option>{/each}
                </select>
              {:else if row.type === 'int'}
                <input name={`setting:int:${row.key}`} type="number" min={row.min} max={row.max} value={row.value} required aria-invalid={badField === row.key || undefined} aria-describedby={badField === row.key ? `issue-${row.key}` : undefined} />
              {:else}
                <input name={`setting:text:${row.key}`} maxlength={row.max} value={row.value} aria-invalid={badField === row.key || undefined} aria-describedby={badField === row.key ? `issue-${row.key}` : undefined} />
              {/if}
            </label>
            {#if badField === row.key}<p class="form-error" id={`issue-${row.key}`}>{t('adminFieldInvalid', locale)}</p>{/if}
            {#if criticalSettings.has(row.key)}<span class="admin-badge admin-badge-danger">{t('adminSensitive', locale)}</span>{/if}
            <p>{row.description_en}</p>
            <p class="form-note">{t('adminDefault', locale)} {settingValue(row.default)}
              {#if row.min !== null && row.max !== null}
                · {t('adminAllowed', locale)} {formatNumber(row.min, locale)}–{formatNumber(row.max, locale)}
              {:else if row.choices?.length}
                · {t('adminAllowed', locale)} {row.choices.map(settingValue).join(', ')}
              {:else if row.type === 'bool'}
                · {t('adminAllowed', locale)} {settingValue(true)}, {settingValue(false)}
              {/if}
            </p>
            <p class="form-note">{t('adminLastChanged', locale)} {row.changed_by ?? t('adminSystem', locale)}
              {#if row.updated_at} · {formatDate(row.updated_at, locale)}{/if}</p>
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
      {@const metadata = row.key === 'view_counts' ? data.viewCountSetting : null}
      <form method="POST" class="form-card">
        <h2>{flags[row.key] ? t(flags[row.key], locale) : row.key}</h2>
        <div class="setting">
          <p>{row.description_en}</p>
          <input type="hidden" name="op" value="flag" /><input type="hidden" name="flag" value={row.key} />
          <label>{t('adminState', locale)}
            <select name="enabled" value={String(row.enabled)} disabled={row.key === 'admin_ui'}
              aria-invalid={badField === row.key || undefined} aria-describedby={badField === row.key ? `issue-${row.key}` : undefined}>
              <option value="true">{t('adminEnabled', locale)}</option><option value="false">{t('adminDisabled', locale)}</option>
            </select>
          </label>
          {#if badField === row.key}<p class="form-error" id={`issue-${row.key}`}>{t('adminFieldInvalid', locale)}</p>{/if}
          <p class="form-note">
            {#if row.key === 'admin_ui' || row.key === 'view_counts'}
              {t('adminDefault', locale)} {settingValue(row.key === 'view_counts')} ·
            {/if}
            {t('adminAllowed', locale)} {settingValue(true)}, {settingValue(false)}
          </p>
          {#if metadata}
            <p class="form-note">{t('adminLastChanged', locale)} {metadata.changed_by ?? t('adminSystem', locale)}
              {#if metadata.updated_at} · {formatDate(metadata.updated_at, locale)}{/if}</p>
          {/if}
        </div>
        {#if row.key !== 'admin_ui'}
          <div class="admin-actions">
            <button class="primary">{t('adminSave', locale)}</button>
            {#if row.key === 'view_counts'}<button class="secondary" name="reset_flag" value="true">{t('adminReset', locale)}</button>{/if}
          </div>
        {/if}
      </form>
    {/each}
  {:else if data.section === 'keywords'}
    <form method="POST" class="form-card admin-keyword-test">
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
          {#if row}<button class="secondary admin-danger" name="operation" value="remove">{t('deleteContent', locale)}</button>{/if}
        </div>
      </form>
    {/snippet}
    {@render keyword()}
    {#each data.items as row (row.id)}{@render keyword(row)}{/each}
  {:else if data.section === 'businesses'}
    <details class="post-card"><summary>{t('adminAddBusiness', locale)}</summary>
      <form class="form-card" method="POST"><BusinessFields locations={data.locations} /></form>
    </details>
    <form class="form-card" method="POST" enctype="multipart/form-data">
      <label>{t('adminCsv', locale)} <input type="file" name="csv" accept=".csv,text/csv" required /></label>
      <button class="secondary" name="op" value="import">{t('adminImport', locale)}</button>
    </form>
    <AdminTable headings={headings.businesses.map(key => t(key, locale))} label={t(sections[data.section], locale)}>
      {#each data.items as row (row.id)}
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <tr role="row">
        <AdminCell label={t('adminNameEn', locale)}>
          <strong>{row.name_en}</strong>
          {#if row.name_bn}<p lang="bn">{row.name_bn}</p>{/if}
        </AdminCell>
        <AdminCell label={t('category', locale)}>
          <p>{t(businessCategoryLabel(row.category), locale)}</p>
          {#if row.is_hidden}<span class="admin-badge admin-badge-danger">{t('itemHidden', locale)}</span>{/if}
          {#if row.is_featured}<span class="admin-badge admin-badge-attention">{t('directoryFeatured', locale)}</span>{/if}
        </AdminCell>
        <AdminCell label={t('adminAction', locale)}>
          <details><summary>{t('editContent', locale)}</summary>
        <form class="form-card" method="POST"><BusinessFields item={row} locations={data.locations} /></form>
          </details>
        </AdminCell>
        </tr>
      {/each}
    </AdminTable>
  {:else if data.section === 'locations'}
    <AdminTable headings={headings.locations.map(key => t(key, locale))} label={t(sections[data.section], locale)}>
      {#each data.items as row (row.id)}
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <tr role="row">
        <AdminCell label={t('location', locale)}>
          <strong>{row.display_en}</strong>
          {#if row.display_bn}<p lang="bn">{row.display_bn}</p>{/if}
          {#if row.is_launch_zone}<span class="admin-badge">{t('adminLaunchZone', locale)}</span>{/if}
          {#if row.bn_verified}<span class="admin-badge">{t('adminVerifiedName', locale)}</span>{/if}
        </AdminCell>
        <AdminCell label={t('adminPath', locale)}>
          <code class="admin-code">{row.path}</code>
        </AdminCell>
        <AdminCell label={t('adminAction', locale)}>
          <details><summary>{t('editContent', locale)}</summary>
        <form class="form-card" method="POST">
          <input type="hidden" name="op" value="location" /><input type="hidden" name="id" value={row.id} />
          <label>{t('adminNameBn', locale)} <input name="name_bn" value={row.display_bn} maxlength="120" required /></label>
          <label>{t('adminNameEn', locale)} <input name="name_en" value={row.display_en} maxlength="120" required /></label>
          <label><span><input type="checkbox" name="launch" checked={row.is_launch_zone} /> {t('adminLaunchZone', locale)}</span></label>
          <label><span><input type="checkbox" name="verified" checked={row.bn_verified} /> {t('adminVerifiedName', locale)}</span></label>
          <button class="primary">{t('adminSave', locale)}</button>
        </form>
          </details>
        </AdminCell>
        </tr>
      {/each}
    </AdminTable>
  {:else if data.section === 'users'}
    <AdminTable headings={headings.users.map(key => t(key, locale))} label={t(sections[data.section], locale)}>
      {#each data.items as row (row.id)}
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <tr role="row">
        <AdminCell label={t('publicName', locale)}>
          <strong>{row.display_name}</strong>
        </AdminCell>
        <AdminCell label={t('adminAccountDetails', locale)}>
        {#if row.email}<p>{row.email}</p>{/if}
        <p>{t(roles[row.role], locale)} · {row.location_en}</p>
        <p class="post-meta">{t('adminJoined', locale)} {formatDate(row.created_at, locale)}
          {#if row.is_banned} <span class="admin-badge admin-badge-danger">{t('adminBannedStatus', locale)}</span>{/if}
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
        </AdminCell>
        <AdminCell label={t('adminAction', locale)}>
        {#each [row.id === data.viewerId ? null : row.is_banned ? 'unban' : 'ban', row.id === data.viewerId ? null : 'limit', 'override', 'reset_name'] as operation}
          {#if operation}
            <details><summary class:admin-danger={danger.has(operation)}>{t(actions[operation], locale)}</summary>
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
                <button class="secondary" class:admin-danger={danger.has(operation)}>{t(actions[operation], locale)}</button>
              </form>
            </details>
          {/if}
        {/each}
        </AdminCell>
        </tr>
      {/each}
    </AdminTable>
  {:else if data.section === 'logs'}
    <AdminTable headings={headings.logs.map(key => t(key, locale))} label={t(sections[data.section], locale)}>
      {#each data.items as row (row.id)}
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <tr role="row">
        <AdminCell label={t('adminAction', locale)}>
          <strong class="admin-code">{row.action}</strong>
          <p>{formatDate(row.happened_at, locale)}</p>
        </AdminCell>
        <AdminCell label={t('adminAuditTarget', locale)}>
          <p>{row.actor_name ?? t('adminSystem', locale)}</p>
          <code class="admin-code">{row.target}</code>
          {#if row.reason}<p>{row.reason}</p>{/if}
        </AdminCell>
        <AdminCell label={t('adminAuditDetails', locale)}>
          <details><summary>{t('adminAuditDetails', locale)}</summary>
        <h3>{t('adminBefore', locale)}</h3><pre>{JSON.stringify(row.old_value, null, 2)}</pre>
        <h3>{t('adminAfter', locale)}</h3><pre>{JSON.stringify(row.new_value, null, 2)}</pre>
          </details>
        </AdminCell>
        </tr>
      {/each}
    </AdminTable>
  {:else if data.section === 'reports' || data.section === 'posts' || data.section === 'comments'}
    <AdminTable headings={headings.content.map(key => t(key, locale))} label={t(sections[data.section], locale)}>
      {#each data.items as row (row.id)}
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <tr role="row">
        <AdminCell label={t('adminContent', locale)}>
          <strong>{row.title || t(row.kind === 'post' ? 'reportedPost' : 'reportedComment', locale)}</strong>
          <p class="post-meta">{row.author_name} · {formatDate(row.created_at, locale)}</p>
          <p class="post-body">{row.body}</p>
        </AdminCell>
        <AdminCell label={t('adminState', locale)}>
          <div class="admin-actions">
            {#if row.hidden}<span class="admin-badge admin-badge-danger">{t('itemHidden', locale)}</span>{/if}
            {#if row.deleted}<span class="admin-badge admin-badge-danger">{t('adminDeleted', locale)}</span>{/if}
            {#if row.pinned}<span class="admin-badge">{t('adminPinned', locale)}</span>{/if}
            {#if row.banned}<span class="admin-badge admin-badge-danger">{t('adminBannedStatus', locale)}</span>{/if}
            {#if row.report_count || row.keyword_review}<span class="admin-badge admin-badge-attention">{t('adminReportedStatus', locale)}</span>{/if}
            {#if !row.hidden && !row.deleted}<span class="admin-badge">{t('itemVisible', locale)}</span>{/if}
          </div>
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
        </AdminCell>
        <AdminCell label={t('adminAction', locale)}>
        <div class="admin-actions">
          {#each [row.hidden ? 'unhide' : 'hide', row.deleted ? 'restore' : 'delete',
            row.kind === 'post' && !row.deleted ? (row.pinned ? 'unpin' : 'pin') : null,
            row.report_count || row.keyword_review ? 'dismiss' : null] as operation}
            {#if operation}
              <form method="POST">
                <input type="hidden" name="op" value="content" /><input type="hidden" name="id" value={row.id} />
                <button class="secondary" class:admin-danger={danger.has(operation)} name="operation" value={operation}>{t(actions[operation], locale)}</button>
              </form>
            {/if}
          {/each}
        </div>
        {#if data.admin && row.author_id && row.author_id !== data.viewerId && !row.banned && data.section === 'reports'}
          <details><summary>{t('banAuthor', locale)}</summary>
            <form class="form-card" method="POST">
              <input type="hidden" name="op" value="user" /><input type="hidden" name="id" value={row.author_id} />
              <label>{t('adminReason', locale)} <input name="reason" maxlength="500" required /></label>
              <button class="secondary admin-danger" name="operation" value="ban">{t('banAuthor', locale)}</button>
            </form>
          </details>
        {/if}
        </AdminCell>
        </tr>
      {/each}
    </AdminTable>
  {/if}
  {#if filtersVisible && !data.items.length}<p class="empty-state">{t('adminEmpty', locale)}</p>{/if}
  <div class="admin-actions">
    {#if data.filters.page > 1}<a class="secondary" href={link(data.filters.page - 1)}>{t('adminPrevious', locale)}</a>{/if}
    {#if data.more}<a class="secondary" href={link(data.filters.page + 1)}>{t('adminNext', locale)}</a>{/if}
  </div>
{/if}
  </div>
</div>
