<script>
  import { onMount } from 'svelte';
  import { detectCountryCode } from '../lib/geo';
  import { FALLBACK_PLANS, currencyForCountry, formatMoney, loadCommercialCatalog } from '../lib/commercialCatalog';

  let plans = $state(FALLBACK_PLANS);
  let country = $state('US');
  let catalogError = $state('');
  let chosen = $state('');

  const LOCALES = { COP: 'es-CO', EUR: 'es-ES', USD: 'en-US' };

  function isPremium(plan) {
    return Object.values(plan.prices).some((item) => item.appointmentOperations !== null);
  }

  function defaultKey(list) {
    const premium = list.find(isPremium);
    return premium ? premium.key : (list[0] ? list[0].key : '');
  }

  const selected = $derived(chosen || defaultKey(plans));
  const commonFeatures = $derived(plans[0]?.features.filter((feature) =>
    plans.every((plan) => plan.features.includes(feature))) ?? []);

  function amount(cents, currency) {
    const digits = currency === 'COP' ? 0 : 2;
    return new Intl.NumberFormat(LOCALES[currency], {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(cents / 100);
  }

  const ctaClasses = 'cta-primary relative z-20 flex items-center justify-center gap-2 px-5 py-3 text-center font-semibold';

  onMount(() => {
    const match = location.hash.match(/[?&]plan=([\w-]+)/);
    if (match) chosen = match[1];
    loadCommercialCatalog().then((catalog) => { plans = catalog.plans; }).catch(() => {
      catalogError = 'No se han podido actualizar las tarifas. El importe se confirmará al contratar.';
    });
    detectCountryCode().then((code) => { if (code === 'CO' || code === 'ES') country = code; });
  });
</script>

<div role="radiogroup" aria-label="Planes" class="mt-12 grid items-stretch gap-6 md:grid-cols-2 lg:gap-8">
  {#each plans as plan (plan.key)}
    {@const price = plan.prices[country]}
    {@const currency = currencyForCountry(country)}
    {@const active = plan.key === selected}
    {@const volumeFeatures = [
      `${price.conversations}conversacionesalmes`,
      `${price.appointmentOperations}operacionesdecitaalmes`,
    ]}
    {@const details = plan.features.filter((feature) =>
      !commonFeatures.includes(feature) && !volumeFeatures.includes(feature.replace(/[.,\s]/g, '')))}
    <article
      data-reveal="up"
      class={`relative flex min-w-0 flex-col rounded-2xl border bg-white transition-colors duration-150 ${active ? 'border-brand-teal-deep' : 'border-ink/15 hover:border-ink/40'}`}
    >
      <input
        type="radio"
        name="unionmolar-plan"
        id={`plan-${plan.key}`}
        value={plan.key}
        aria-labelledby={`plan-name-${plan.key}`}
        checked={active}
        class="peer absolute right-6 top-7 z-20 h-4 w-4 scroll-mt-28 accent-brand-teal-deep sm:right-8"
        onchange={() => (chosen = plan.key)}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            chosen = plan.key;
          }
        }}
      />
      <label
        for={`plan-${plan.key}`}
        aria-label={`Seleccionar ${plan.name}`}
        class="absolute inset-0 z-10 cursor-pointer rounded-2xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand-teal-deep"
      ></label>
      <header class="px-6 pb-4 pt-6 sm:px-8">
        <h3 id={`plan-name-${plan.key}`} class="pr-8 font-display text-2xl font-medium text-ink">{plan.name}</h3>
        <p class="mt-2 max-w-md text-[0.9375rem] leading-relaxed text-mist">{plan.description}</p>
      </header>

      <div class="flex flex-1 flex-col px-6 pb-6 sm:px-8 sm:pb-8">
        <p class="flex flex-wrap items-baseline gap-x-2">
          <span class="text-base text-mist">{currency}</span>
          <span class="font-display text-[2.75rem] font-medium leading-none tracking-tight tabular-nums sm:text-5xl">{amount(price.monthlyCents, currency)}</span>
          <span class="text-base text-mist">/ mes</span>
        </p>

        <dl class="mt-6 space-y-3 border-t border-ink/12 pt-4 text-base">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-mist">Puesta en marcha</dt>
            <dd class="text-right font-medium tabular-nums">{formatMoney(price.setupCents, currency)}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-mist">Conversaciones / mes</dt>
            <dd class="text-right font-medium tabular-nums">{price.conversations.toLocaleString('es-ES')}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-mist">Operaciones de cita / mes</dt>
            <dd class="text-right font-medium tabular-nums">{price.appointmentOperations === null ? 'No incluye' : price.appointmentOperations.toLocaleString('es-ES')}</dd>
          </div>
        </dl>

        {#if details.length}
          <ul class="mt-6 space-y-3 border-t border-ink/12 pt-4">
            {#each details as feature}
              <li class="flex items-start gap-2 text-base leading-snug">
                <svg class="mt-1 h-4 w-4 shrink-0 text-mist" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
                <span>{feature}</span>
              </li>
            {/each}
          </ul>
        {/if}

        <div class="mt-auto pt-6">
          <a href={`#contacto?plan=${encodeURIComponent(plan.key)}`} class={ctaClasses} onclick={() => (chosen = plan.key)}>
            Contratar {plan.shortName}
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></svg>
          </a>
        </div>
      </div>
    </article>
  {/each}
</div>
<div class="mt-6 border-t border-ink/12 pt-6">
  {#if commonFeatures.length}
    <p class="text-sm font-medium text-ink">Incluido en ambos planes</p>
    <ul class="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-mist">
      {#each commonFeatures as feature}
        <li>{feature}</li>
      {/each}
    </ul>
  {/if}
  <p class="mt-4 max-w-3xl text-[0.9375rem] leading-relaxed text-mist">
    Sin permanencia. Cada conversación equivale a una sesión completa entre
    paciente y asistente, no a un mensaje suelto. La puesta en marcha incluye
    configuración y pruebas hasta el inicio del mes siguiente. Después se
    factura la mensualidad de tu plan por adelantado. El alcance y el volumen se
    fijan antes de pagar.
  </p>
</div>
{#if catalogError}<p class="mt-4 text-sm text-red-700" role="status">{catalogError}</p>{/if}
