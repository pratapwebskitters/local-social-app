<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Location, LocationLevel } from '$lib/data/locations';

  let { locations }: { locations: Location[] } = $props();

  const pickerId = $props.id();
  const wholeMunicipality = 'municipality';
  let kind = $state('');
  let municipality = $state('');
  let ward = $state('');
  let block = $state('');
  let gp = $state('');
  let village = $state('');
  let para = $state('');

  function options(level: LocationLevel, parentId?: string) {
    return locations.filter((row) =>
      row.level === level && (parentId === undefined || row.parent_id === parentId)
    );
  }

  function changeKind(value: string) {
    kind = value;
    changeMunicipality('');
    changeBlock('');
  }

  function changeMunicipality(value: string) {
    municipality = value;
    ward = '';
  }

  function changeBlock(value: string) {
    block = value;
    changeGp('');
  }

  function changeGp(value: string) {
    gp = value;
    changeVillage('');
  }

  function changeVillage(value: string) {
    village = value;
    para = '';
  }

  let villages = $derived(options('village', gp));
  let paras = $derived(options('para', village));
  let deepest = $derived(kind === 'municipality'
    ? (ward === wholeMunicipality ? municipality : ward)
    : (para || village || gp));
</script>

<fieldset>
  <legend>{t('location')}</legend>
  <div class="location-field">
    <label for={pickerId + '-type'}>{t('locationType')}</label>
    <select id={pickerId + '-type'} value={kind} onchange={(event) => changeKind(event.currentTarget.value)} required>
      <option value="">{t('choose')}</option>
      <option value="municipality">{t('municipality')}</option>
      <option value="gp">{t('villageOrGp')}</option>
    </select>
  </div>

  {#if kind === 'municipality'}
    <div class="location-field">
      <label for={pickerId + '-municipality'}>{t('municipality')}</label>
      <select id={pickerId + '-municipality'} value={municipality} onchange={(event) => changeMunicipality(event.currentTarget.value)} required>
        <option value="">{t('choose')}</option>
        {#each options('municipality') as row (row.id)}
          <option value={row.id}>{row.display_bn}</option>
        {/each}
      </select>
    </div>
    {#if municipality}
      <div class="location-field">
        <label for={pickerId + '-ward'}>{t('ward')}</label>
        <select id={pickerId + '-ward'} value={ward} onchange={(event) => { ward = event.currentTarget.value; }} required>
          <option value="">{t('choose')}</option>
          <option value={wholeMunicipality}>{t('wholeMunicipality')}</option>
          {#each options('ward', municipality) as row (row.id)}
            <option value={row.id}>{row.display_bn}</option>
          {/each}
        </select>
      </div>
    {/if}
  {:else if kind === 'gp'}
    <div class="location-field">
      <label for={pickerId + '-block'}>{t('block')}</label>
      <select id={pickerId + '-block'} value={block} onchange={(event) => changeBlock(event.currentTarget.value)} required>
        <option value="">{t('choose')}</option>
        {#each options('block') as row (row.id)}
          <option value={row.id}>{row.display_bn}</option>
        {/each}
      </select>
    </div>
    {#if block}
      <div class="location-field">
        <label for={pickerId + '-gp'}>{t('gp')}</label>
        <select id={pickerId + '-gp'} value={gp} onchange={(event) => changeGp(event.currentTarget.value)} required>
          <option value="">{t('choose')}</option>
          {#each options('gram_panchayat', block) as row (row.id)}
            <option value={row.id}>{row.display_bn}</option>
          {/each}
        </select>
      </div>
    {/if}
    {#if gp && villages.length}
      <div class="location-field">
        <label for={pickerId + '-village'}>{t('villageOptional')}</label>
        <select id={pickerId + '-village'} value={village} onchange={(event) => changeVillage(event.currentTarget.value)}>
          <option value="">{t('choose')}</option>
          {#each villages as row (row.id)}
            <option value={row.id}>{row.display_bn}</option>
          {/each}
        </select>
      </div>
    {/if}
    {#if village && paras.length}
      <div class="location-field">
        <label for={pickerId + '-para'}>{t('paraOptional')}</label>
        <select id={pickerId + '-para'} value={para} onchange={(event) => { para = event.currentTarget.value; }}>
          <option value="">{t('choose')}</option>
          {#each paras as row (row.id)}
            <option value={row.id}>{row.display_bn}</option>
          {/each}
        </select>
      </div>
    {/if}
  {/if}
  <input type="hidden" name="location_id" value={deepest} />
</fieldset>

<style>
  fieldset { display: grid; gap: 0.75rem; min-inline-size: 0; }
  .location-field { display: grid; gap: 0.25rem; min-inline-size: 0; }
  legend { padding-inline: 0.25rem; font-weight: 650; }
</style>
