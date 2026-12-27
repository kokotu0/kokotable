import { replaceable } from "./replaceable";
// 표 부품이 쓰는 아이콘. lucide-react 를 들이지 않고 여기 둔다 — lucide 1.x 에서 옛 이름(Filter · Loader2 …)이
// 빠져 앱의 lucide 판에 따라 import 가 깨진다. 선 그림은 Lucide(ISC, Copyright (c) Lucide Icons and Contributors,
// https://lucide.dev — 일부 아이콘은 Feather, MIT)에서 옮겼다. 전문은 레지스트리의 LICENSE-THIRD-PARTY.md.
import type { ReactNode, SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

function icon(name: string, paths: string[], extra?: (props: IconProps) => ReactNode): (props: IconProps) => ReactNode {
  function Icon({ size = 16, className, ...props }: IconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        className={className ? `koko-icon shrink-0 ${className}` : "koko-icon shrink-0"} data-icon={name} {...props}
      >
        {paths.map((d) => <path key={d} d={d} />)}
        {extra?.(props)}
      </svg>
    );
  }
  Icon.displayName = `KokoIcon(${name})`;
  return Icon;
}

export const ChevronDownIcon = replaceable("ChevronDownIcon", icon("chevron-down", ["m6 9 6 6 6-6"]));
export const ChevronUpIcon = replaceable("ChevronUpIcon", icon("chevron-up", ["m18 15-6-6-6 6"]));
export const ChevronRightIcon = replaceable("ChevronRightIcon", icon("chevron-right", ["m9 18 6-6-6-6"]));
export const ChevronLeftIcon = replaceable("ChevronLeftIcon", icon("chevron-left", ["m15 18-6-6 6-6"]));
export const ChevronsLeftIcon = replaceable("ChevronsLeftIcon", icon("chevrons-left", ["m11 17-5-5 5-5", "m18 17-5-5 5-5"]));
export const ChevronsRightIcon = replaceable("ChevronsRightIcon", icon("chevrons-right", ["m6 17 5-5-5-5", "m13 17 5-5-5-5"]));
export const ChevronsUpDownIcon = replaceable("ChevronsUpDownIcon", icon("chevrons-up-down", ["m7 15 5 5 5-5", "m7 9 5-5 5 5"]));
export const ArrowUpIcon = replaceable("ArrowUpIcon", icon("arrow-up", ["m5 12 7-7 7 7", "M12 19V5"]));
export const ArrowDownIcon = replaceable("ArrowDownIcon", icon("arrow-down", ["M12 5v14", "m19 12-7 7-7-7"]));
export const ArrowUpDownIcon = replaceable("ArrowUpDownIcon", icon("arrow-up-down", ["m21 16-4 4-4-4", "M17 20V4", "m3 8 4-4 4 4", "M7 4v16"]));
export const XIcon = replaceable("XIcon", icon("x", ["M18 6 6 18", "m6 6 12 12"]));
export const CheckIcon = replaceable("CheckIcon", icon("check", ["M20 6 9 17l-5-5"]));
export const PlusIcon = replaceable("PlusIcon", icon("plus", ["M5 12h14", "M12 5v14"]));
export const MinusIcon = replaceable("MinusIcon", icon("minus", ["M5 12h14"]));
export const SearchIcon = replaceable("SearchIcon", icon("search", ["m21 21-4.34-4.34"], () => <circle cx="11" cy="11" r="8" />));
export const ZoomInIcon = replaceable("ZoomInIcon", icon("zoom-in", ["m21 21-4.35-4.35", "M11 8v6", "M8 11h6"], () => <circle cx="11" cy="11" r="8" />));
export const FilterIcon = replaceable("FilterIcon", icon("filter", ["M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"]));
export const EllipsisIcon = replaceable("EllipsisIcon", icon("ellipsis", [], () => (
  <>
    <circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" />
  </>
)));
export const EllipsisVerticalIcon = replaceable("EllipsisVerticalIcon", icon("ellipsis-vertical", [], () => (
  <>
    <circle cx="12" cy="12" r="1" /><circle cx="12" cy="5" r="1" /><circle cx="12" cy="19" r="1" />
  </>
)));
export const SlidersIcon = replaceable("SlidersIcon", icon("sliders", [
  "M21 4h-7", "M10 4H3", "M21 12h-9", "M8 12H3", "M21 20h-5", "M12 20H3", "M14 2v4", "M8 10v4", "M16 18v4",
]));
export const ColumnsIcon = replaceable("ColumnsIcon", icon("columns", ["M9 3v18", "M15 3v18"], () => <rect width="18" height="18" x="3" y="3" rx="2" />));
export const EyeIcon = replaceable("EyeIcon", icon("eye", ["M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"], () => <circle cx="12" cy="12" r="3" />));
export const EyeOffIcon = replaceable("EyeOffIcon", icon("eye-off", [
  "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
  "M14.084 14.158a3 3 0 0 1-4.242-4.242",
  "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
  "m2 2 20 20",
]));
export const PinIcon = replaceable("PinIcon", icon("pin", [
  "M12 17v5",
  "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
]));
export const GripVerticalIcon = replaceable("GripVerticalIcon", icon("grip-vertical", [], () => (
  <>
    <circle cx="9" cy="12" r="1" /><circle cx="9" cy="5" r="1" /><circle cx="9" cy="19" r="1" />
    <circle cx="15" cy="12" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="15" cy="19" r="1" />
  </>
)));
export const CalendarIcon = replaceable("CalendarIcon", icon("calendar", ["M8 2v4", "M16 2v4", "M3 10h18"], () => <rect width="18" height="18" x="3" y="4" rx="2" />));
export const CopyIcon = replaceable("CopyIcon", icon("copy", ["M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"], () => <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />));
export const DownloadIcon = replaceable("DownloadIcon", icon("download", ["M12 15V3", "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5"]));
export const TrashIcon = replaceable("TrashIcon", icon("trash", ["M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M3 6h18", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"]));
export const PencilIcon = replaceable("PencilIcon", icon("pencil", ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"]));
export const RotateCcwIcon = replaceable("RotateCcwIcon", icon("rotate-ccw", ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"]));
export const LoaderIcon = replaceable("LoaderIcon", icon("loader", ["M21 12a9 9 0 1 1-6.219-8.56"]));
export const AlertCircleIcon = replaceable("AlertCircleIcon", icon("alert-circle", ["M12 8v4", "M12 16h.01"], () => <circle cx="12" cy="12" r="10" />));
export const LayersIcon = replaceable("LayersIcon", icon("layers", [
  "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z",
  "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12",
  "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17",
]));
export const SigmaIcon = replaceable("SigmaIcon", icon("sigma", ["M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2"]));
export const BookmarkIcon = replaceable("BookmarkIcon", icon("bookmark", ["m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"]));
export const FunctionIcon = replaceable("FunctionIcon", icon("function", ["M9 17c2 0 2.8-1 2.8-2.8V10c0-2 1-3.3 3.2-3", "M9 11.2h5.7"], () => <rect width="18" height="18" x="3" y="3" rx="2" />));
export const ShareIcon = replaceable("ShareIcon", icon("share", ["M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", "m16 6-4-4-4 4", "M12 2v13"]));
export const PlayIcon = replaceable("PlayIcon", icon("play", ["M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"]));
export const TableIcon = replaceable("TableIcon", icon("table", ["M12 3v18", "M3 9h18", "M3 15h18"], () => <rect width="18" height="18" x="3" y="3" rx="2" />));
export const ChartBarIcon = replaceable("ChartBarIcon", icon("chart-bar", ["M3 3v16a2 2 0 0 0 2 2h16", "M7 16h8", "M7 11h12", "M7 6h3"]));
