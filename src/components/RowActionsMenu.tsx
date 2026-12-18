import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Product } from '../api/products';
import { buildDropiProductUrl } from '../utils/dropi';
import {
  ArchiveIcon,
  ArrowsRightLeftIcon,
  EditIcon,
  LinkIcon,
  MoreVerticalIcon,
  RestoreIcon,
  SyncIcon,
  TrashIcon,
  WarningIcon,
} from './icons';

interface RowActionsMenuProps {
  product: Product;
  syncing: boolean;
  onSync: () => void;
  onEdit: () => void;
  onToggleStock: () => void;
  onDeactivate: () => void;
  onReactivate: () => void;
  onResolve: () => void;
  onDelete: () => void;
}

interface MenuItem {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

function useMediaQuery(query: string): boolean {
  const getMatches = () =>
    typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(getMatches);

  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

const quickButtonClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-md border disabled:cursor-not-allowed disabled:opacity-60';

export default function RowActionsMenu({
  product,
  syncing,
  onSync,
  onEdit,
  onToggleStock,
  onDeactivate,
  onReactivate,
  onResolve,
  onDelete,
}: RowActionsMenuProps) {
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const dropiProductUrl = product.dropiId
    ? buildDropiProductUrl(product.dropiId, product.name)
    : null;

  const items: MenuItem[] = [];

  const pushGroup = (group: MenuItem[]) => {
    group.forEach((item, index) => {
      items.push({
        ...item,
        separatorBefore: index === 0 && items.length > 0,
      });
    });
  };

  if (!isWide) {
    const quickItems: MenuItem[] = [];
    if (dropiProductUrl) {
      quickItems.push({
        id: 'open-dropi',
        label: 'Abrir en Dropi',
        icon: <LinkIcon />,
        onSelect: () =>
          window.open(dropiProductUrl, '_blank', 'noopener,noreferrer'),
      });
    }
    if (product.dropiId) {
      quickItems.push({
        id: 'sync',
        label: syncing ? 'Sincronizando con Dropi…' : 'Sincronizar con Dropi',
        icon: <SyncIcon spinning={syncing} />,
        onSelect: onSync,
        disabled: syncing,
      });
    }
    quickItems.push({
      id: 'edit',
      label: 'Editar producto',
      icon: <EditIcon />,
      onSelect: onEdit,
    });
    pushGroup(quickItems);
  }

  if (product.isActive) {
    const activeItems: MenuItem[] = [];
    if (product.dropiMissingAt) {
      activeItems.push({
        id: 'resolve',
        label: 'Resolver en Dropi',
        icon: <WarningIcon />,
        onSelect: onResolve,
      });
    }
    activeItems.push(
      {
        id: 'toggle-stock',
        label: 'Alternar stock',
        icon: <ArrowsRightLeftIcon />,
        onSelect: onToggleStock,
      },
      {
        id: 'deactivate',
        label: 'Desactivar',
        icon: <ArchiveIcon />,
        onSelect: onDeactivate,
      }
    );
    pushGroup(activeItems);
  } else {
    pushGroup([
      {
        id: 'reactivate',
        label: 'Reactivar',
        icon: <RestoreIcon />,
        onSelect: onReactivate,
      },
    ]);
    pushGroup([
      {
        id: 'delete',
        label: 'Eliminar…',
        icon: <TrashIcon />,
        onSelect: onDelete,
        danger: true,
      },
    ]);
  }

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const menuWidth = 220;
    const estimatedHeight = Math.min(items.length * 40 + 24, 360);
    let left = rect.right - menuWidth;
    left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));

    let top = rect.bottom + 4;
    if (top + estimatedHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - estimatedHeight - 4);
    }

    setPosition({ top, left });
  }, [items.length]);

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

  function selectItem(item: MenuItem) {
    if (item.disabled) return;
    setOpen(false);
    triggerRef.current?.focus();
    item.onSelect();
  }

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

  return (
    <div className="flex items-center justify-end gap-1.5">
      {isWide && dropiProductUrl && (
        <a
          href={dropiProductUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir en Dropi"
          aria-label={`Abrir ${product.name} en Dropi`}
          className={`${quickButtonClass} border-sky-300 text-sky-700 hover:bg-sky-50`}
        >
          <LinkIcon />
        </a>
      )}

      {isWide && product.dropiId && (
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          title={syncing ? 'Sincronizando con Dropi…' : 'Sincronizar con Dropi'}
          aria-label={
            syncing
              ? 'Sincronizando con Dropi'
              : `Sincronizar ${product.name} con Dropi`
          }
          className={`${quickButtonClass} border-sky-300 text-sky-700 hover:bg-sky-50`}
        >
          <SyncIcon spinning={syncing} />
        </button>
      )}

      {isWide && (
        <button
          type="button"
          onClick={onEdit}
          title="Editar producto"
          aria-label={`Editar ${product.name}`}
          className={`${quickButtonClass} border-slate-300 text-slate-700 hover:bg-slate-50`}
        >
          <EditIcon />
        </button>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        title="Más acciones"
        aria-label={`Más acciones para ${product.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`${quickButtonClass} border-slate-300 text-slate-600 hover:bg-slate-50`}
      >
        <MoreVerticalIcon />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`Acciones para ${product.name}`}
            onKeyDown={handleMenuKeyDown}
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: 220,
              zIndex: 60,
            }}
            className="rounded-md border border-slate-200 bg-white py-1 shadow-lg"
          >
            {items.map((item, index) => (
              <Fragment key={item.id}>
                {item.separatorBefore && (
                  <div
                    role="separator"
                    className="my-1 border-t border-slate-100"
                  />
                )}
                <button
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => selectItem(item)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                    item.danger
                      ? 'text-red-700 hover:bg-red-50'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              </Fragment>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
