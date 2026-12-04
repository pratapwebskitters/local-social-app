<script lang="ts">
  import { t, type Locale } from '$lib/i18n';
  import { businessCategoryLabel, verificationLabel } from '$lib/i18n/labels';
  import type { AdminRow } from '$lib/data/moderation.server';

  let { item, locations, locale }: { item?: AdminRow; locations: AdminRow[]; locale: Locale } = $props();
  const categories = ['food','grocery','services','health','clinic','pharmacy','coaching','electrician','transport'];
  let featuredDate = $derived(item?.featured_until
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date(item.featured_until)) : '');
</script>

<input type="hidden" name="op" value="business" />
<input type="hidden" name="id" value={item?.id ?? ''} />
<label>{t('adminNameBn', locale)} <input name="name_bn" required maxlength="160" value={item?.name_bn ?? ''} /></label>
<label>{t('adminNameEn', locale)} <input name="name_en" required maxlength="160" value={item?.name_en ?? ''} /></label>
<label>{t('category', locale)}
  <select name="category" value={item?.category ?? 'food'}>
    {#each categories as category}<option value={category}>{t(businessCategoryLabel(category), locale)}</option>{/each}
  </select>
</label>
<label>{t('location', locale)}
  <select name="location_id" value={item?.location_id ?? ''} required>
    <option value="">{t('choose', locale)}</option>
    {#each locations as location}<option value={location.id}>{locale === 'bn' ? location.display_bn : location.display_en}</option>{/each}
  </select>
</label>
<label>{t('adminAddress', locale)} <input name="address_bn" value={item?.address_bn ?? ''} /></label>
<label>{t('adminPhone', locale)} <input type="tel" name="phone" placeholder="+91" value={item?.phone ?? ''} /></label>
<label>{t('directoryWhatsapp', locale)} <input type="tel" name="whatsapp" value={item?.whatsapp ?? ''} /></label>
<label>{t('adminVerification', locale)} <select name="verified_level" value={item?.verified_level ?? 0}>
  {#each [0,1,2] as level}<option value={level}>{t(verificationLabel(level), locale)}</option>{/each}
</select></label>
<label><span><input type="checkbox" name="hidden" checked={item?.is_hidden ?? false} /> {t('itemHidden', locale)}</span></label>
<label><span><input type="checkbox" name="featured" checked={item?.is_featured ?? false} /> {t('directoryFeatured', locale)}</span></label>
<label>{t('adminFeaturedUntil', locale)} <input type="date" name="featured_until" value={featuredDate} /></label>
<button class="primary" type="submit">{t('adminSave', locale)}</button>
