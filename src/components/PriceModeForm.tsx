import { useState } from 'react';
import type { FormEvent } from 'react';
import type { PriceOptions, SetPricingDTO } from '../api/preparation';
import type { PriceMode, ProductPricing } from '../api/products';
import { formatCOP, formatPercent } from '../utils/format';

interface Props {
  prices: PriceOptions;
  saving: boolean;
  onSave: (dto: SetPricingDTO) => void;
}

/** Profit as a percentage, a fixed amount or a price written by hand. */
export default function PriceModeForm({ prices, saving, onSave }: Props) {
  const [mode, setMode] = useState<PriceMode>(prices.current.priceMode);
  const [fixed, setFixed] = useState(prices.fixedProfitAmount === null ? '' : String(prices.fixedProfitAmount));
  const [manual, setManual] = useState(prices.manualPrice === null ? '' : String(prices.manualPrice));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (mode === 'PERCENTAGE') onSave({ priceMode: mode });
    else if (mode === 'FIXED') onSave({ priceMode: mode, fixedProfitAmount: fixed ? Number(fixed) : null });
    else onSave({ priceMode: mode, manualPrice: Number(manual) });
  }

  const inputClass = 'mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900';
  const fixedAmount = prices.fixedProfitAmount ?? prices.fixedProfitAmountDefault;
  const options: Array<{ mode: PriceMode; label: string; price: ProductPricing | null }> = [
    {
      mode: 'PERCENTAGE',
      label: `Con ${formatPercent(prices.percentage.profitMarginTarget * 100)}`,
      price: prices.percentage,
    },
    { mode: 'FIXED', label: `Con ${formatCOP(fixedAmount)} fijos`, price: prices.fixed },
    {
      mode: 'MANUAL',
      label: 'Precio manual',
      price: prices.current.priceMode === 'MANUAL' ? prices.current : null,
    },
  ];

  return (
    <form onSubmit={handleSubmit}>
      <fieldset className="grid gap-3 md:grid-cols-3">
        <legend className="sr-only">Forma de calcular el precio</legend>
        {options.map((option) => (
          <div
            key={option.mode}
            className={`rounded-md border p-4 ${mode === option.mode ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'}`}
          >
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="priceMode"
                checked={mode === option.mode}
                onChange={() => setMode(option.mode)}
                className="mt-1"
              />
              <span>
                <span className="block text-sm font-medium text-slate-700">{option.label}</span>
                {option.price ? (
                  <>
                    <span className="block text-lg font-semibold text-slate-900">
                      {formatCOP(option.price.suggestedSalePrice)}
                    </span>
                    <span className="block text-xs text-slate-500">
                      Ganancia bruta {formatCOP(option.price.calculatedProfit)}
                    </span>
                  </>
                ) : (
                  <span className="block text-xs text-slate-500">Escribe tú el precio de venta.</span>
                )}
              </span>
            </label>
            {option.price?.belowCost && <p className="mt-2 text-xs text-red-700">No cubre el costo.</p>}
            {option.price?.lowProfit && (
              <p className="mt-2 text-xs text-amber-700">Utilidad menor al 20 % del costo.</p>
            )}
            {option.price?.aboveSuggested && (
              <p className="mt-2 text-xs text-amber-700">Supera el precio sugerido por Dropi.</p>
            )}
            {option.mode === 'FIXED' && mode === 'FIXED' && (
              <input
                type="number"
                min="1"
                step="any"
                aria-label="Utilidad fija para este producto"
                placeholder={`General: ${prices.fixedProfitAmountDefault}`}
                value={fixed}
                onChange={(e) => setFixed(e.target.value)}
                className={inputClass}
              />
            )}
            {option.mode === 'MANUAL' && mode === 'MANUAL' && (
              <input
                type="number"
                min="1"
                step="any"
                required
                aria-label="Precio de venta manual"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                className={inputClass}
              />
            )}
          </div>
        ))}
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Costo {formatCOP(prices.current.supplierPrice)} · Sugerido por Dropi{' '}
          {prices.suggestedPrice === null ? 'sin dato' : formatCOP(prices.suggestedPrice)} · El flete se cotiza aparte
        </p>
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
        >
          Guardar precio
        </button>
      </div>
    </form>
  );
}
