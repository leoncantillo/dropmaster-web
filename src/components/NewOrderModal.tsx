import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  createOrder,
  quoteOrderShipping,
  listDepartments,
  listCities,
  createAndDispatchOrder,
  getCustomerFingerprintProfile,
} from '../api/orders';
import type {
  Order,
  DepartmentItem,
  CityItem,
  CarrierQuote,
  QuoteShippingResult,
  CustomerFingerprintProfile,
} from '../api/orders';
import { listProducts } from '../api/products';
import type { Product } from '../api/products';
import { getErrorMessage } from '../api/client';
import { formatCOP } from '../utils/format';
import { applyDiscount } from '../utils/discount';

interface NewOrderModalProps {
  onClose: () => void;
  onSuccess: (order: Order) => void;
}

interface SelectedItem {
  productId: string;
  variationId: string | null;
  productName: string;
  variationName: string | null;
  supplierId: string;
  supplierName: string;
  quantity: number;
  originalUnitPrice: number;
}


/** Explains why a quote is an estimate instead of a live Dropi quote. */
function describeQuoteStatus(res: QuoteShippingResult): string | null {
  const estimate = 'Se aplicó el flete promedio de Configuración, que puedes ajustar manualmente.';
  switch (res.quoteStatus) {
    case 'QUOTED':
      return null;
    case 'NO_CARRIERS':
      return `Ninguna transportadora de Dropi puede cotizar este envío (ver motivos abajo). ${estimate}`;
    case 'CITY_NOT_RESOLVED':
      return `${res.quoteMessage ?? 'Dropi no reconoce la ciudad de destino.'} ${estimate}`;
    case 'DROPI_ERROR':
      return `Dropi respondió con un error: ${res.quoteMessage ?? 'error desconocido'}. ${estimate}`;
    case 'NOT_CONNECTED':
      return `Dropi no está conectado, así que no se cotizó en línea. ${estimate}`;
    case 'NO_DROPI_PRODUCTS':
      return `Ningún producto de la orden está vinculado a Dropi. ${estimate}`;
    default:
      return estimate;
  }
}

export default function NewOrderModal({
  onClose,
  onSuccess,
}: NewOrderModalProps) {
  const [mode, setMode] = useState<'create_direct' | 'manual_id'>('create_direct');

  // Products catalog
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Item selector state
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedVariationId, setSelectedVariationId] = useState('');
  const [itemQuantity, setItemQuantity] = useState(1);
  const [orderItems, setOrderItems] = useState<SelectedItem[]>([]);

  // Location selector (Cascade: Department -> City)
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [citiesInDepartment, setCitiesInDepartment] = useState<CityItem[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const [selectedCity, setSelectedCity] = useState<CityItem | null>(null);

  // Quoting & shipping states
  const [quoting, setQuoting] = useState(false);
  const [quoteResult, setQuoteResult] = useState<QuoteShippingResult | null>(null);
  const [selectedCarrier, setSelectedCarrier] = useState<CarrierQuote | null>(null);
  const [manualShippingFee, setManualShippingFee] = useState<string>('');
  const [quoteNotice, setQuoteNotice] = useState<string | null>(null);

  // Customer & Shipping details
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [notes, setNotes] = useState('');

  // Customer Fingerprint (Anti-fraude)
  const [fingerprintProfile, setFingerprintProfile] = useState<CustomerFingerprintProfile | 'NOT_FOUND' | null>(null);
  const [checkingFingerprint, setCheckingFingerprint] = useState(false);

  // Feedback states
  const [copiedMessage, setCopiedMessage] = useState(false);
  // One id per form: a retry after a lost answer returns the order already created.
  const [requestId] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Manual Dropi Order ID mode states
  const [manualDropiId, setManualDropiId] = useState('');
  const [manualFee, setManualFee] = useState('');
  const [manualDiscount, setManualDiscount] = useState('');

  // 1. Load products catalog & departments on mount
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listProducts().catch(() => []),
      listDepartments().catch(() => []),
    ]).then(([items, deps]) => {
      if (!cancelled) {
        setProducts(items.filter((p) => p.isActive));
        setDepartments(deps);
        setCatalogLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Cascade: When department changes, load cities for that department
  function handleDepartmentChange(depId: string) {
    setSelectedDepartmentId(depId);
    setSelectedCity(null);
    setQuoteResult(null);

    if (!depId) {
      setCitiesInDepartment([]);
      return;
    }

    setLoadingCities(true);
    listCities(depId)
      .then((cities) => {
        setCitiesInDepartment(cities);
      })
      .catch(() => {
        setCitiesInDepartment([]);
      })
      .finally(() => {
        setLoadingCities(false);
      });
  }

  function handleCityChange(daneCode: string) {
    const found = citiesInDepartment.find((c) => c.daneCode === daneCode) || null;
    setSelectedCity(found);
    setQuoteResult(null);
    setQuoteNotice(null);
  }

  // Active product & variation inspection
  const activeProduct = products.find((p) => p.id === selectedProductId);
  const activeVariation = activeProduct?.variations.find(
    (v) => v.id === selectedVariationId
  );

  // Provider rule: first added item locks the provider for this order
  const activeSupplierId = orderItems.length > 0 ? orderItems[0].supplierId : null;
  const activeSupplierName = orderItems.length > 0 ? orderItems[0].supplierName : null;

  // Calculate maximum stock available for current selection
  const hasVariations = Boolean(activeProduct && activeProduct.variations.length > 0);
  const availableStock = activeVariation
    ? activeVariation.stockQuantity
    : hasVariations
    ? 0 // Must select variant first
    : activeProduct?.stockQuantity ?? 0;

  const currentPrice = activeVariation
    ? activeVariation.pricing.suggestedSalePrice
    : activeProduct?.pricing.suggestedSalePrice ?? 0;

  function handleAddItem() {
    if (!activeProduct) return;
    setError(null);

    if (hasVariations && !activeVariation) {
      setError('Por favor selecciona una variante para este producto.');
      return;
    }

    if (availableStock <= 0) {
      setError('El producto o variante seleccionado está agotado (stock 0).');
      return;
    }

    if (itemQuantity > availableStock) {
      setError(`Solo hay ${availableStock} unidades disponibles en inventario.`);
      return;
    }

    // Provider check
    if (activeSupplierId && activeProduct.supplierId !== activeSupplierId) {
      setError(
        `Esta orden ya tiene productos de "${activeSupplierName}". Dropi requiere que cada orden se despache desde un solo proveedor.`
      );
      return;
    }

    const newItem: SelectedItem = {
      productId: activeProduct.id,
      variationId: activeVariation ? activeVariation.id : null,
      productName: activeProduct.name,
      variationName: activeVariation ? activeVariation.name : null,
      supplierId: activeProduct.supplierId,
      supplierName: activeProduct.supplier?.name || 'Proveedor',
      quantity: Math.max(1, itemQuantity),
      originalUnitPrice: currentPrice,
    };

    setOrderItems((prev) => [...prev, newItem]);
    setSelectedProductId('');
    setSelectedVariationId('');
    setItemQuantity(1);
    setQuoteResult(null);
  }

  function handleRemoveItem(index: number) {
    setOrderItems((prev) => prev.filter((_, i) => i !== index));
    setQuoteResult(null);
  }

  async function handleQuote() {
    if (orderItems.length === 0) {
      setError('Debes agregar al menos un producto a la orden para cotizar el envío.');
      return;
    }
    if (!selectedCity) {
      setError('Por favor selecciona un departamento y municipio de destino válidos.');
      return;
    }

    setQuoting(true);
    setError(null);
    setQuoteNotice(null);

    try {
      const res = await quoteOrderShipping({
        cityId: selectedCity.id,
        daneCode: selectedCity.daneCode,
        cityName: selectedCity.name,
        items: orderItems.map((i) => ({
          productId: i.productId,
          variationId: i.variationId,
          quantity: i.quantity,
        })),
      });

      setQuoteResult(res);
      if (res.carrierQuotes && res.carrierQuotes.length > 0) {
        setSelectedCarrier(res.carrierQuotes[0]);
      }
      setQuoteNotice(describeQuoteStatus(res));
      setManualShippingFee(String(res.roundedShippingFee));
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo obtener la cotización de envío con Dropi.'));
    } finally {
      setQuoting(false);
    }
  }

  // Derive effective shipping fee
  const effectiveShippingFee = manualShippingFee
    ? Math.ceil(Number(manualShippingFee) / 1000) * 1000
    : quoteResult?.roundedShippingFee ?? 0;

  // Order totals: the discount applies to the products, never to the freight.
  const discountValue = discountPercent.trim() === '' ? 0 : Number(discountPercent);
  const discountIsValid = Number.isFinite(discountValue) && discountValue >= 0 && discountValue <= 100;
  const discountRate = discountIsValid ? discountValue / 100 : 0;
  const subtotal = orderItems.reduce((sum, i) => sum + i.originalUnitPrice * i.quantity, 0);
  const discountAmount =
    subtotal -
    orderItems.reduce((sum, i) => sum + applyDiscount(i.originalUnitPrice, discountRate) * i.quantity, 0);
  const orderTotal = subtotal - discountAmount + effectiveShippingFee;

  function generateClientMessageText(): string {
    if (orderItems.length === 0) return '';
    const lines: string[] = [];

    for (const item of orderItems) {
      const itemTotal = item.originalUnitPrice * item.quantity;
      const variantPart = item.variationName ? ` [${item.variationName}]` : '';
      const qtyPart = item.quantity > 1 ? ` (x${item.quantity})` : '';
      lines.push(`${item.productName}${variantPart}${qtyPart} — ${formatCOP(itemTotal)} COP`);
    }

    if (discountAmount > 0) {
      lines.push(`Descuento (${discountValue}%) — -${formatCOP(discountAmount)} COP`);
    }

    const city = selectedCity ? `${selectedCity.name} (${selectedCity.department})` : 'tu ciudad';
    lines.push(`Envío a ${city} — ${formatCOP(effectiveShippingFee)} COP`);
    lines.push('');
    lines.push(`Total — ${formatCOP(orderTotal)} COP`);

    return lines.join('\n');
  }

  const liveMessageText = generateClientMessageText();

  async function handleCopyMessage() {
    if (!liveMessageText) return;
    try {
      await navigator.clipboard.writeText(liveMessageText);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      // Fallback
    }
  }

  async function handleCheckFingerprint() {
    const phone = customerPhone.replace(/\D/g, '');
    if (phone.length < 7) {
      setError('Ingresa un teléfono válido (mínimo 7 dígitos) para consultar el perfil de riesgo.');
      return;
    }

    setCheckingFingerprint(true);
    setError(null);
    try {
      const profile = await getCustomerFingerprintProfile(phone);
      setFingerprintProfile(profile ?? 'NOT_FOUND');
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo consultar el perfil de riesgo del cliente.'));
    } finally {
      setCheckingFingerprint(false);
    }
  }

  async function handleCreateDirectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (orderItems.length === 0) {
      setError('Debes agregar al menos un producto a la orden.');
      return;
    }
    if (!selectedCity) {
      setError('Debes seleccionar un departamento y ciudad de destino para el despacho.');
      return;
    }
    if (!customerName.trim()) {
      setError('El nombre del cliente es obligatorio.');
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 7) {
      setError('El teléfono del cliente debe tener al menos 7 dígitos.');
      return;
    }
    if (!customerAddress.trim()) {
      setError('La dirección de entrega es obligatoria.');
      return;
    }

    if (!discountIsValid) {
      setError('El descuento debe ser un número entre 0 y 100.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAndDispatchOrder({
        requestId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        destinationCity: selectedCity.name,
        destinationDane: selectedCity.daneCode,
        destinationState: selectedCity.department || '',
        cityId: selectedCity.id,
        carrierId: selectedCarrier?.carrierId,
        carrierName: selectedCarrier?.carrierName,
        quotedShippingFee: quoteResult?.originalShippingFee,
        shippingFee: effectiveShippingFee,
        discountPercentage: discountRate,
        notes: notes.trim() ? notes.trim() : null,
        items: orderItems.map((i) => ({
          productId: i.productId,
          variationId: i.variationId,
          quantity: i.quantity,
        })),
      });

      onSuccess(created);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo crear la orden. Intenta nuevamente.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const id = manualDropiId.trim();
    const fee = Number(manualFee);
    const discount = manualDiscount.trim() === '' ? 0 : Number(manualDiscount);

    if (!id) {
      setError('El ID de la orden en Dropi es obligatorio.');
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      setError('El flete cobrado debe ser un número mayor o igual a 0.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await createOrder({
        dropiOrderId: id,
        shippingFee: fee,
        discountPercentage: discount / 100,
        notes: notes.trim() ? notes.trim() : null,
      });
      onSuccess(order);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo crear la orden. Intenta nuevamente.'));
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <h2 className="text-xl font-bold text-slate-900">Nueva Orden</h2>
          <div className="flex gap-1 rounded bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('create_direct')}
              className={`rounded px-3 py-1 font-medium transition ${
                mode === 'create_direct'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Crear desde DropMaster
            </button>
            <button
              type="button"
              onClick={() => setMode('manual_id')}
              className={`rounded px-3 py-1 font-medium transition ${
                mode === 'manual_id'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ID Existente de Dropi
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {mode === 'create_direct' ? (
          <form onSubmit={handleCreateDirectSubmit} className="flex flex-col gap-6">
            {/* 1. SELECT PRODUCTS */}
            <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/50">
              <div className="flex flex-wrap items-center justify-between mb-3">
                <h3 className="font-semibold text-slate-900 text-sm">
                  1. Selección de Productos y Cantidades
                </h3>
                {activeSupplierId && (
                  <span className="rounded bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800 border border-sky-200">
                    Proveedor fijado: {activeSupplierName}
                  </span>
                )}
              </div>

              {activeSupplierId && (
                <div className="mb-3 rounded-md bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
                  ℹ Esta orden está asociada a <strong>{activeSupplierName}</strong>. En Dropi cada orden se despacha desde una sola bodega de origen. Para cambiar de proveedor, retira los productos agregados.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-3">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Producto del Catálogo
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      setSelectedVariationId('');
                      setItemQuantity(1);
                    }}
                    className={inputClass}
                    disabled={catalogLoading}
                  >
                    <option value="">-- Seleccionar Producto --</option>
                    {products.map((p) => {
                      const isOutOfStock = p.stockQuantity <= 0;
                      const isOtherSupplier = activeSupplierId && p.supplierId !== activeSupplierId;
                      const supplierTag = p.supplier ? `[${p.supplier.name}] ` : '';
                      return (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={Boolean(isOtherSupplier) || (isOutOfStock && p.variations.length === 0)}
                        >
                          {supplierTag}
                          {p.name} ({formatCOP(p.pricing.suggestedSalePrice)})
                          {isOutOfStock && p.variations.length === 0
                            ? ' — [AGOTADO]'
                            : ` — Stock: ${p.stockQuantity}`}
                          {isOtherSupplier ? ' [Otro proveedor]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {hasVariations && (
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Variante
                    </label>
                    <select
                      value={selectedVariationId}
                      onChange={(e) => {
                        setSelectedVariationId(e.target.value);
                        setItemQuantity(1);
                      }}
                      className={inputClass}
                    >
                      <option value="">-- Seleccionar Variante --</option>
                      {activeProduct!.variations.map((v) => {
                        const isVarOutOfStock = v.stockQuantity <= 0;
                        return (
                          <option
                            key={v.id}
                            value={v.id}
                            disabled={isVarOutOfStock || !v.isActive}
                          >
                            {v.name} ({formatCOP(v.pricing.suggestedSalePrice)})
                            {isVarOutOfStock ? ' — [AGOTADO]' : ` — Stock: ${v.stockQuantity}`}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div className={hasVariations ? 'md:col-span-2' : 'md:col-span-4'}>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Cantidad {availableStock > 0 && `(máx: ${availableStock})`}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={availableStock > 0 ? availableStock : 1}
                    value={itemQuantity}
                    onChange={(e) => setItemQuantity(Math.max(1, Number(e.target.value)))}
                    className={inputClass}
                    disabled={availableStock <= 0}
                  />
                </div>

                <div className="md:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={handleAddItem}
                    disabled={
                      !activeProduct ||
                      availableStock <= 0 ||
                      (hasVariations && !activeVariation)
                    }
                    className="w-full rounded-md bg-slate-900 py-2 px-3 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    + Agregar
                  </button>
                </div>
              </div>

              {/* Items List */}
              {orderItems.length > 0 ? (
                <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                  <table className="min-w-full divide-y divide-slate-100 text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Producto / Variante</th>
                        <th className="px-3 py-2 text-left">Proveedor</th>
                        <th className="px-3 py-2 text-center">Cant.</th>
                        <th className="px-3 py-2 text-right">Precio Venta</th>
                        <th className="px-3 py-2 text-right">Subtotal</th>
                        <th className="px-3 py-2 text-center" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orderItems.map((item, idx) => (
                        <tr key={`${item.productId}-${item.variationId || idx}`}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {item.productName}
                            {item.variationName && (
                              <span className="ml-1 text-slate-500">[{item.variationName}]</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                              {item.supplierName}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-center">{item.quantity}</td>
                          <td className="px-3 py-2 text-right">
                            {formatCOP(item.originalUnitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatCOP(item.originalUnitPrice * item.quantity)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-red-600 hover:text-red-800 font-bold"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No has agregado productos a la orden aún.</p>
              )}
            </div>

            {/* 2. DESTINATION & DROPI SHIPPING CALCULATOR */}
            <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/50">
              <h3 className="font-semibold text-slate-900 text-sm mb-3">
                2. Destino y Calculadora de Flete
              </h3>

              {/* Cascade dropdowns: Departamento -> Ciudad */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Departamento de Destino
                  </label>
                  <select
                    value={selectedDepartmentId}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">-- Seleccionar Departamento --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} (DANE {d.daneCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Ciudad / Municipio
                  </label>
                  <select
                    value={selectedCity?.daneCode || ''}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className={inputClass}
                    disabled={!selectedDepartmentId || loadingCities}
                  >
                    <option value="">
                      {loadingCities
                        ? 'Cargando municipios…'
                        : selectedDepartmentId
                        ? '-- Seleccionar Municipio --'
                        : 'Primero selecciona un departamento'}
                    </option>
                    {citiesInDepartment.map((c) => (
                      <option key={c.daneCode} value={c.daneCode}>
                        {c.name} (DANE: {c.daneCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedCity && (
                <div className="mb-3 flex items-center justify-between rounded bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  <span>
                    ✓ Destino: <strong>{selectedCity.name}</strong> ({selectedCity.department}) — DANE: {selectedCity.daneCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleQuote}
                    disabled={quoting || orderItems.length === 0}
                    className="rounded bg-sky-600 px-3 py-1 font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    {quoting ? 'Cotizando con Dropi…' : 'Cotizar Flete'}
                  </button>
                </div>
              )}

              {quoteNotice && (
                <div className="mb-2 rounded bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                  ℹ {quoteNotice}
                </div>
              )}

              {/* Carrier Quotes & Rounding Box */}
              {quoteResult && (
                <div className="mt-3 rounded-md bg-white border border-sky-200 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-2 mb-2">
                    <div>
                      <span className="text-slate-500">
                        {quoteResult.quoteStatus === 'QUOTED'
                          ? 'Flete Base Cotizado: '
                          : 'Flete Estimado (promedio): '}
                      </span>
                      <span className="font-medium">{formatCOP(quoteResult.originalShippingFee)}</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="text-slate-500">Flete Cobrado (+1.000 sup): </span>
                      <span className="font-bold text-emerald-700 text-sm">
                        {formatCOP(effectiveShippingFee)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Ajustar Flete:</span>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={manualShippingFee}
                        onChange={(e) => setManualShippingFee(e.target.value)}
                        className="w-24 rounded border border-slate-300 px-2 py-0.5 text-xs text-right font-semibold"
                      />
                    </div>
                  </div>

                  {quoteResult.carrierQuotes.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-700 mb-1">Opciones de Transportadora:</p>
                      <div className="flex flex-wrap gap-2">
                        {quoteResult.carrierQuotes.map((c) => (
                          <label
                            key={c.carrierId}
                            className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 cursor-pointer ${
                              selectedCarrier?.carrierId === c.carrierId
                                ? 'border-sky-500 bg-sky-50 text-sky-900 font-medium'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name="carrier"
                              checked={selectedCarrier?.carrierId === c.carrierId}
                              onChange={() => setSelectedCarrier(c)}
                              className="text-sky-600"
                            />
                            <span>{c.carrierName}</span>
                            <span className="text-slate-400">({formatCOP(c.totalCost)})</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {quoteResult.unavailableCarriers?.length > 0 && (
                    <details className="mt-2 text-slate-600">
                      <summary className="cursor-pointer text-slate-500">
                        Transportadoras no disponibles ({quoteResult.unavailableCarriers.length})
                      </summary>
                      <ul className="mt-1 space-y-0.5 pl-4 list-disc">
                        {quoteResult.unavailableCarriers.map((u) => (
                          <li key={u.carrierName}>
                            <span className="font-medium">{u.carrierName}:</span> {u.reason}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
            </div>

            {/* 3. DISCOUNT & ORDER TOTAL */}
            {orderItems.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/50">
                <h3 className="font-semibold text-slate-900 text-sm mb-3">3. Descuento y Total</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="order-discount"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Descuento sobre los productos (%)
                    </label>
                    <input
                      id="order-discount"
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value)}
                      className={inputClass}
                      placeholder="0"
                    />
                    {!discountIsValid && (
                      <p className="mt-1 text-xs text-red-600">Debe ser un número entre 0 y 100.</p>
                    )}
                    {discountIsValid && discountValue > 20 && (
                      <p className="mt-1 text-xs text-amber-700">
                        Descuento alto (más del 20%): revisa que la venta siga siendo rentable.
                      </p>
                    )}
                  </div>

                  <dl className="flex flex-col gap-1 text-sm text-slate-600">
                    <div className="flex justify-between">
                      <dt>Subtotal productos</dt>
                      <dd>{formatCOP(subtotal)}</dd>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-amber-700">
                        <dt>Descuento ({discountValue}%)</dt>
                        <dd>-{formatCOP(discountAmount)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt>Flete</dt>
                      <dd>
                        {!quoteResult && effectiveShippingFee === 0
                          ? 'Por cotizar'
                          : formatCOP(effectiveShippingFee)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold text-slate-900">
                      <dt>Total a cobrar</dt>
                      <dd>{formatCOP(orderTotal)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {/* 4. WHATSAPP MESSAGE PREVIEW */}
            {orderItems.length > 0 && (
              <div className="rounded-lg border border-emerald-200 p-4 bg-emerald-50/40">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-emerald-950 text-sm">
                    4. Mensaje para el Cliente (Precios Originales y Envío Separado)
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-sm transition"
                  >
                    {copiedMessage ? '✓ ¡Copiado al portapapeles!' : 'Copiar mensaje para WhatsApp'}
                  </button>
                </div>

                <pre className="rounded border border-emerald-200 bg-white p-3 text-xs text-slate-800 font-mono whitespace-pre-wrap">
                  {liveMessageText}
                </pre>
              </div>
            )}

            {/* 5. CUSTOMER DELIVERY INFO */}
            <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/50">
              <h3 className="font-semibold text-slate-900 text-sm mb-3">
                5. Datos del Cliente para Despacho en Dropi
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className={inputClass}
                    placeholder="Ej. Juan Pérez"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setFingerprintProfile(null);
                      }}
                      disabled={checkingFingerprint}
                      className={`${inputClass} flex-1`}
                      placeholder="Ej. 3001234567"
                      required
                    />
                    <button
                      type="button"
                      onClick={handleCheckFingerprint}
                      disabled={checkingFingerprint || customerPhone.replace(/\D/g, '').length < 7}
                      className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                      title="Consultar perfil de riesgo del comprador en Dropi"
                    >
                      {checkingFingerprint ? '⟳' : '🛡 Verificar Riesgo'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Fingerprint Profile Results */}
              {fingerprintProfile && (
                <div className="my-3 rounded-md border border-slate-300 bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="mb-2 font-semibold text-slate-900">Perfil del comprador según Dropi</p>
                  {fingerprintProfile === 'NOT_FOUND' ? (
                    <p>Dropi no encontró un perfil para este teléfono.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="font-medium">Riesgo:</span> {fingerprintProfile.riskLabel}
                      </div>
                      <div>
                        <span className="font-medium">Tipo de comprador:</span> {fingerprintProfile.buyerType || '—'}
                      </div>
                      {fingerprintProfile.deliveryProbability === 0 && fingerprintProfile.returnProbability === 0 ? (
                        <p className="col-span-2">Aún no hay pedidos finalizados suficientes para evaluarlo.</p>
                      ) : (
                        <>
                          <div>
                            <span className="font-medium">Entregas:</span> {Math.round(fingerprintProfile.deliveryProbability)}%
                          </div>
                          <div>
                            <span className="font-medium">Devoluciones:</span> {Math.round(fingerprintProfile.returnProbability)}%
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">
                    Solo es una referencia: no bloquea la creación de la orden.
                  </p>
                </div>
              )}

              <div className="mb-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Dirección de Entrega Exacta *
                  </label>
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className={inputClass}
                    placeholder="Ej. Calle 45 # 12-34 Barrio Manga"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Notas de Despacho (opcional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className={inputClass}
                  placeholder="Instrucciones especiales para la transportadora…"
                />
              </div>
            </div>

            {/* MODAL FOOTER */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={submitting || orderItems.length === 0 || !selectedCity}
                className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {submitting ? 'Creando Orden…' : 'Crear y Despachar en Dropi'}
              </button>
            </div>
          </form>
        ) : (
          /* MANUAL DROPI ORDER ID FORM */
          <form onSubmit={handleManualSubmit} className="flex flex-col gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                ID de Orden en Dropi
              </label>
              <input
                type="text"
                value={manualDropiId}
                onChange={(e) => setManualDropiId(e.target.value)}
                className={inputClass}
                maxLength={100}
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Flete Cobrado (COP)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={manualFee}
                onChange={(e) => setManualFee(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Descuento Aplicado (%) <span className="text-slate-400">(opcional)</span>
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={manualDiscount}
                onChange={(e) => setManualDiscount(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Notas <span className="text-slate-400">(opcional)</span>
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className={inputClass}
              />
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
              >
                {submitting ? 'Creando…' : 'Crear Orden'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
