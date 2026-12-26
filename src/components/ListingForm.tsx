import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Listing, SaveListingDTO } from '../api/preparation';

interface Props {
  /** Listing being edited; null to write a new one. */
  listing: Listing | null;
  /** Starting content for a new listing. */
  base: Listing | null;
  productName: string;
  salePrice: number;
  whatsappNumber: string | null;
  categories: string[];
  saving: boolean;
  onSave: (dto: SaveListingDTO) => void;
}

const template = (whatsapp: string | null) => `¿[Pregunta sobre el problema del comprador]?

[Frase corta que presenta el producto]

✅ [Beneficio 1]
✅ [Beneficio 2]
✅ [Beneficio 3]
✅ [Beneficio 4]
✅ [Beneficio 5]

🎁 Incluye: [lo que trae]

💰 Pago contra entrega
🚚 Entrega en 2-5 días hábiles

📲 Escríbenos por WhatsApp: ${whatsapp ?? '[configura el número en Ajustes]'}`;

const splitTags = (value: string) => value.split(',').map((tag) => tag.trim()).filter(Boolean);

export default function ListingForm({
  listing,
  base,
  productName,
  salePrice,
  whatsappNumber,
  categories,
  saving,
  onSave,
}: Props) {
  const initial = listing ?? base;
  const [title, setTitle] = useState(initial?.title ?? productName.slice(0, 80));
  const [description, setDescription] = useState(initial?.description ?? template(whatsappNumber));
  const [category, setCategory] = useState(initial?.category ?? '');
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  // null follows the sale price of the product until it is edited here.
  const [ownPrice, setOwnPrice] = useState(listing ? String(listing.price) : null);
  const price = ownPrice ?? String(salePrice);
  const tagCount = splitTags(tags).length;
  const placeholders = description.includes('[');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSave({
      title: title.trim(),
      description,
      category,
      tags: splitTags(tags),
      price: Number(price),
      ...(listing ? { version: listing.version } : {}),
    });
  }

  const inputClass =
    'w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';
  const labelClass = 'block text-sm font-medium text-slate-700';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className={labelClass}>
        <span className="mb-1 flex justify-between">
          Título <span className="font-normal text-slate-500">{title.length}/80</span>
        </span>
        <input required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </label>
      <label className={labelClass}>
        <span className="mb-1 block">Descripción</span>
        <textarea
          required
          rows={18}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={inputClass}
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          {placeholders
            ? 'Reemplaza los textos entre corchetes y conserva la estructura.'
            : 'Conserva la estructura: pregunta, frase, 5 beneficios y las líneas finales.'}
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          <span className="mb-1 block">Categoría de Facebook</span>
          <select required value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            <option value="">Elige una…</option>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          <span className="mb-1 block">Precio (COP)</span>
          <input
            type="number"
            required
            min="1"
            step="any"
            value={price}
            onChange={(e) => setOwnPrice(e.target.value)}
            className={inputClass}
          />
          {Number(price) !== salePrice && (
            <button
              type="button"
              onClick={() => setOwnPrice(null)}
              className="mt-1 text-xs font-normal text-blue-700 hover:underline"
            >
              Usar el precio de venta del producto
            </button>
          )}
        </label>
      </div>
      <label className={labelClass}>
        <span className="mb-1 flex justify-between">
          Etiquetas, separadas por comas
          <span className={`font-normal ${tagCount === 10 ? 'text-green-700' : 'text-slate-500'}`}>{tagCount}/10</span>
        </span>
        <input required value={tags} onChange={(e) => setTags(e.target.value)} className={inputClass} />
      </label>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || placeholders || tagCount !== 10}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Guardar anuncio
        </button>
      </div>
    </form>
  );
}
