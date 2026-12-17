import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChartBarIcon,
  CheckIcon,
  ClockIcon,
  CubeIcon,
  SortIcon,
  TagIcon,
  TextLinesIcon,
} from './icons';

export type SortField =
  | 'name'
  | 'supplierPrice'
  | 'salePrice'
  | 'profit'
  | 'stock'
  | 'createdAt';

export type SortDirection = 'asc' | 'desc';

interface SortMenuProps {
  field: SortField;
  direction: SortDirection;
  onFieldChange: (field: SortField) => void;
  onDirectionChange: (direction: SortDirection) => void;
}

interface FieldOption {
  id: SortField;
  label: string;
  icon: ReactNode;
}

const FIELD_OPTIONS: FieldOption[] = [
  { id: 'name', label: 'Nombre', icon: <TextLinesIcon /> },
  { id: 'supplierPrice', label: 'Precio proveedor', icon: <TagIcon /> },
  { id: 'salePrice', label: 'Precio de venta', icon: <TagIcon /> },
  { id: 'profit', label: 'Utilidad', icon: <ChartBarIcon /> },
  { id: 'stock', label: 'Stock', icon: <CubeIcon /> },
  { id: 'createdAt', label: 'Fecha de creación', icon: <ClockIcon /> },
];

function getDirectionLabel(
  field: SortField,
  direction: SortDirection
): string {
  if (field === 'createdAt') {
    return direction === 'desc'
      ? 'Más recientes primero'
      : 'Más antiguos primero';
  }
  return direction === 'asc' ? 'Ascendente' : 'Descendente';
}

const triggerClass =
  'inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50';

export default function SortMenu({
  field,
  direction,
  onFieldChange,
  onDirectionChange,
}: SortMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  const activeField =
    FIELD_OPTIONS.find((option) => option.id === field) ?? FIELD_OPTIONS[0];
  const directionLabel = getDirectionLabel(field, direction);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const menuWidth = 240;
    const menuHeight = FIELD_OPTIONS.length * 40 + 96;
    let left = rect.right - menuWidth;
    left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));

    let top = rect.bottom + 4;
    if (top + menuHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - menuHeight - 4);
    }

    setPosition({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;

    updatePosition();
    const focusFrame = window.requestAnimationFrame(() => {
      itemRefs.current[0]?.focus();
    });

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const closeOnViewportChange = () => setOpen(false);

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeOnViewportChange);
    window.addEventListener('scroll', closeOnViewportChange, true);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeOnViewportChange);
      window.removeEventListener('scroll', closeOnViewportChange, true);
    };
  }, [open, updatePosition]);

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const enabledItems = itemRefs.current.filter(
      (item): item is HTMLButtonElement => Boolean(item && !item.disabled)
    );
    if (enabledItems.length === 0) return;

    const currentIndex = enabledItems.indexOf(
      document.activeElement as HTMLButtonElement
    );

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        enabledItems[(currentIndex + 1) % enabledItems.length]?.focus();
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        enabledItems[
          (currentIndex - 1 + enabledItems.length) % enabledItems.length
        ]?.focus();
        break;
      }
      case 'Home': {
        event.preventDefault();
        enabledItems[0]?.focus();
        break;
      }
      case 'End': {
        event.preventDefault();
        enabledItems[enabledItems.length - 1]?.focus();
        break;
      }
      case 'Tab': {
        setOpen(false);
        break;
      }
      default:
        break;
    }
  }

  function selectField(nextField: SortField) {
    onFieldChange(nextField);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function toggleDirection() {
    onDirectionChange(direction === 'asc' ? 'desc' : 'asc');
  }

  return (
    <div className="flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        title={`Ordenar: ${activeField.label} · ${directionLabel}`}
        aria-label={`Ordenar productos. Actual: ${activeField.label}, ${directionLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={triggerClass}
      >
        <SortIcon />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label="Ordenar productos"
            onKeyDown={handleMenuKeyDown}
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: 240,
              zIndex: 60,
            }}
            className="rounded-md border border-slate-200 bg-white py-1 shadow-lg"
          >
            <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ordenar por
            </p>

            {FIELD_OPTIONS.map((option, index) => {
              const selected = option.id === field;
              return (
                <button
                  key={option.id}
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => selectField(option.id)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                    selected
                      ? 'bg-slate-50 font-medium text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="shrink-0">{option.icon}</span>
                  <span className="flex-1">{option.label}</span>
                  <CheckIcon
                    className={`h-4 w-4 shrink-0 text-slate-900 ${
                      selected ? '' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}

            <div role="separator" className="my-1 border-t border-slate-100" />

            <button
              ref={(element) => {
                itemRefs.current[FIELD_OPTIONS.length] = element;
              }}
              type="button"
              role="menuitem"
              onClick={toggleDirection}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <span className="shrink-0">
                {direction === 'asc' ? <ArrowUpIcon /> : <ArrowDownIcon />}
              </span>
              <span className="flex-1">{directionLabel}</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
