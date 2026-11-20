import { Boxes, Layers3, PackageSearch, Wrench } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

type EquipmentArea = 'catalog' | 'inventory' | 'machines' | 'accessories';

const links: Array<{ area: EquipmentArea; href: string; label: string; icon: typeof Boxes }> = [
  { area: 'catalog', href: '/product-catalog', label: 'Danh mục thiết bị', icon: Layers3 },
  { area: 'inventory', href: '/inventory-movements', label: 'Kho máy', icon: Boxes },
  { area: 'machines', href: '/technical-machines', label: 'Hồ sơ máy', icon: Wrench },
  { area: 'accessories', href: '/accessory-inventory', label: 'Phụ kiện', icon: PackageSearch },
];

export function EquipmentAreaNav({ active }: { active: EquipmentArea }) {
  const location = useLocation();

  return (
    <nav aria-label="Danh mục thiết bị" className="flex w-full gap-1 overflow-x-auto rounded-xl border border-[#d8d2cc] bg-white p-1 shadow-sm sm:w-fit">
      {links.map(({ area, href, label, icon: Icon }) => {
        const selected = area === active;
        const target = area === 'inventory' && active === 'inventory'
          ? `${href}${location.search}`
          : href;

        return (
          <Link
            aria-current={selected ? 'page' : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a43a44] ${selected ? 'bg-[#f8e9eb] text-[#791923]' : 'text-[#737a7d] hover:bg-[#f4f1ee] hover:text-[#3b4144]'}`}
            key={area}
            to={target}
          >
            <Icon aria-hidden="true" size={16} strokeWidth={1.9} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
