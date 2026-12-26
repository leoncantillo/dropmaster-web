import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { searchCities } from '../api/orders';
import type { CityItem } from '../api/orders';
import {
  deleteCityListing,
  getPreparation,
  imageUrl,
  listCategories,
  retryProduct,
  saveListing,
  setProductPricing,
  uploadImage,
  validateReady,
} from '../api/preparation';
import type { ImageType, PreparationDetail } from '../api/preparation';
import LifecycleBadge from '../components/LifecycleBadge';
import ListingForm from '../components/ListingForm';
import PriceModeForm from '../components/PriceModeForm';
import { LIFECYCLE } from '../utils/lifecycle';

const IMAGES: Array<{ type: ImageType; label: string }> = [
  { type: 'CONTEXT', label: 'En uso (portada)' },
  { type: 'BEFORE_AFTER', label: 'Antes y después' },
  { type: 'STOCK', label: 'Inventario' },
  { type: 'UNBOXING', label: 'Unboxing' },
];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

export default function PreparationPage() {
  const { id = '' } = useParams();
  return <Preparation key={id} id={id} />;
}

function Preparation({ id }: { id: string }) {
  const [detail, setDetail] = useState<PreparationDetail | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  /** null shows the general listing. */
  const [city, setCity] = useState<{ id: string; name: string } | null>(null);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CityItem[] | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => setDetail(await getPreparation(id)), [id]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPreparation(id), listCategories()])
      .then(([data, items]) => {
        if (cancelled) return;
        setDetail(data);
        setCategories(items);
      })
      .catch((err) => {
        if (!cancelled) setMessage({ ok: false, text: getErrorMessage(err, 'No se pudo cargar el producto.') });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  /** Runs a change and reloads the page data, also after an error. */
  async function run(action: () => Promise<string | null>) {
    setWorking(true);
    setMessage(null);
    try {
      const text = await action();
      setMessage(text ? { ok: true, text } : null);
    } catch (err) {
      setMessage({ ok: false, text: getErrorMessage(err, 'No se pudo guardar el cambio.') });
    }
    await load().catch(() => undefined);
    setWorking(false);
  }

  const alert = message && (
    <p
      role="status"
      className={`mb-4 rounded-md border px-4 py-3 text-sm ${
        message.ok ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'
      }`}
    >
      {message.text}
    </p>
  );
  if (!detail) return alert || <p className="text-slate-500">Cargando producto…</p>;

  const { product, prices, listings, assets, check, history, whatsappNumber } = detail;
  const status = product.lifecycleStatus;
  const editable = status === 'SELECTED' || status === 'PREPARING' || status === 'READY';
  const general = listings.find((item) => item.cityId === null) ?? null;
  const cityId = city?.id ?? null;
  const listing = listings.find((item) => item.cityId === cityId) ?? null;

  function handleFile(type: ImageType, file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setMessage({ ok: false, text: 'La imagen supera 10 MB.' });
      return;
    }
    void run(async () => {
      await uploadImage(id, type, file);
      return 'Imagen guardada.';
    });
  }

  function handleCitySearch(event: FormEvent) {
    event.preventDefault();
    searchCities(cityQuery.trim())
      .then(setCityResults)
      .catch((err) => setMessage({ ok: false, text: getErrorMessage(err, 'No se pudieron buscar ciudades.') }));
  }

  const tabClass = (active: boolean) =>
    `rounded-md border px-3 py-1.5 text-sm ${
      active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
    }`;
  const secondaryButton =
    'rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60';

  return (
    <div className="mx-auto max-w-5xl">
      <Link to={`/shortlist?stage=${status}`} className="text-sm text-blue-700 hover:underline">
        ← Volver a Selección
      </Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">{product.name}</h1>
        <LifecycleBadge status={status} />
      </div>
      {alert}

      <div className="space-y-6">
        <Section title={status === 'READY' ? 'Listo para publicar' : 'Qué falta'}>
          {status === 'FAILED' ? (
            <p className="text-sm text-red-700">
              {history.find((event) => event.toStatus === 'FAILED')?.reason ?? 'La preparación falló.'}
            </p>
          ) : check.issues.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
              {check.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-700">
              {status === 'READY'
                ? 'Todo está completo. Si cambias algo, tendrás que validarlo de nuevo.'
                : 'No falta nada. Valida el producto para marcarlo como listo.'}
            </p>
          )}
          {check.warnings.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 rounded-md bg-amber-50 py-2 pl-8 pr-3 text-sm text-amber-800">
              {check.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          {status === 'FAILED' && (
            <button
              type="button"
              disabled={working}
              className={`mt-4 ${secondaryButton}`}
              onClick={() =>
                void run(async () => {
                  await retryProduct(id);
                  return 'Puedes continuar con la preparación.';
                })
              }
            >
              Reintentar
            </button>
          )}
          {status === 'PREPARING' && (
            <button
              type="button"
              disabled={working}
              className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
              onClick={() =>
                void run(async () => {
                  const result = await validateReady(id);
                  if (result.ready) return 'El producto está listo para publicar.';
                  throw { response: { data: { message: 'Todavía faltan datos: revisa la lista.' } } };
                })
              }
            >
              Validar y marcar como listo
            </button>
          )}
        </Section>

        {editable && (
          <>
            <Section title="Precio">
              <PriceModeForm
                key={`${prices.current.priceMode}-${prices.fixedProfitAmount}-${prices.manualPrice}`}
                prices={prices}
                saving={working}
                onSave={(dto) =>
                  void run(async () => {
                    await setProductPricing(id, dto);
                    return 'Precio guardado.';
                  })
                }
              />
            </Section>

            <Section title="Imágenes">
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {IMAGES.map(({ type, label }) => {
                  const asset = assets.find((item) => item.type === type);
                  return (
                    <li key={type} className="rounded-md border border-slate-200 p-3">
                      <p className="mb-2 text-sm font-medium text-slate-700">{label}</p>
                      <div className="mb-3 flex h-36 items-center justify-center rounded bg-slate-50 text-sm text-slate-400">
                        {asset?.status === 'VERIFIED' ? (
                          <img src={imageUrl(id, asset)} alt={label} className="h-full w-full object-contain" />
                        ) : asset ? (
                          <span className="text-red-700">Dañada</span>
                        ) : (
                          'Falta'
                        )}
                      </div>
                      <label className="block cursor-pointer rounded-md border border-slate-300 px-3 py-1.5 text-center text-sm text-slate-700 focus-within:ring-2 focus-within:ring-slate-500 hover:bg-slate-50">
                        {asset ? 'Reemplazar' : 'Subir'}
                        <input
                          type="file"
                          aria-label={`Subir imagen: ${label}`}
                          accept="image/jpeg,image/png,image/webp"
                          disabled={working}
                          className="sr-only"
                          onChange={(e) => {
                            handleFile(type, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-slate-500">JPEG, PNG o WebP de hasta 10 MB.</p>
            </Section>

            <Section title="Anuncio">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setCity(null)} className={tabClass(!city)}>
                  General
                </button>
                {listings.map(
                  (item) =>
                    item.cityId && (
                      <button
                        key={item.id}
                        type="button"
                        className={tabClass(item.cityId === cityId)}
                        onClick={() => setCity({ id: item.cityId as string, name: item.cityName ?? 'Ciudad' })}
                      >
                        {item.cityName}
                      </button>
                    )
                )}
                {city && !listing && <span className={tabClass(true)}>{city.name} (nuevo)</span>}
              </div>

              <ListingForm
                key={`${cityId}-${listing?.version ?? 0}`}
                listing={listing}
                base={general}
                productName={product.name}
                salePrice={prices.current.suggestedSalePrice}
                whatsappNumber={whatsappNumber}
                categories={categories}
                saving={working}
                onSave={(dto) =>
                  void run(async () => {
                    await saveListing(id, cityId, dto);
                    return 'Anuncio guardado.';
                  })
                }
              />

              {city && listing && (
                <button
                  type="button"
                  disabled={working}
                  className={`mt-4 ${secondaryButton}`}
                  onClick={() =>
                    void run(async () => {
                      await deleteCityListing(id, city.id);
                      setCity(null);
                      return `${city.name} vuelve a usar el anuncio general.`;
                    })
                  }
                >
                  Quitar el anuncio de {city.name}
                </button>
              )}

              {general && (
                <form onSubmit={handleCitySearch} className="mt-6 border-t border-slate-100 pt-4">
                  <label htmlFor="city" className="mb-1 block text-sm font-medium text-slate-700">
                    Anuncio distinto para una ciudad (opcional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="city"
                      required
                      minLength={3}
                      value={cityQuery}
                      onChange={(e) => setCityQuery(e.target.value)}
                      placeholder="Medellín"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                    <button type="submit" className={secondaryButton}>
                      Buscar
                    </button>
                  </div>
                  {cityResults && (
                    <div className="mt-3 flex flex-wrap gap-2 text-sm text-slate-500">
                      {cityResults.length === 0 && 'No hay ciudades con ese nombre.'}
                      {cityResults.slice(0, 12).map(
                        (item) =>
                          item.cityDbId && (
                            <button
                              key={item.cityDbId}
                              type="button"
                              className={tabClass(false)}
                              onClick={() => {
                                setCity({ id: item.cityDbId as string, name: item.name });
                                setCityResults(null);
                                setCityQuery('');
                              }}
                            >
                              {item.name}
                              {item.department ? `, ${item.department}` : ''}
                            </button>
                          )
                      )}
                    </div>
                  )}
                </form>
              )}
            </Section>
          </>
        )}

        {history.length > 0 && (
          <Section title="Historial">
            <ul className="space-y-2 text-sm text-slate-700">
              {history.map((event) => (
                <li key={event.id}>
                  <span className="text-slate-500">{new Date(event.createdAt).toLocaleString('es-CO')}</span> ·{' '}
                  {LIFECYCLE[event.fromStatus].label} → {LIFECYCLE[event.toStatus].label}
                  {event.reason && ` · ${event.reason}`}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}
