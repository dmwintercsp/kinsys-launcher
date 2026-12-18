import {
  Copy, Package, Clipboard, Users, ArrowLeftRight,
  BatteryCharging,
  Bell,
  Bluetooth,
  Briefcase,
  Calculator,
  Calendar,
  Camera,
  Clock,
  CloudSun,
  Code2,
  Compass,
  FileText,
  Flashlight,
  Folder,
  Gamepad2,
  Grid3X3,
  Hash,
  History,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  MinusCircle,
  Moon,
  Music,
  Phone,
  Play,
  PlayCircle,
  Radio,
  RotateCw,
  Scan,
  Settings,
  Signal,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Wallet,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import { isNativeShell } from '../utils/nativeBridge';
import type { AppIconName, InstalledApp, SliceIconType } from '../types/launcher';

interface AppIconGlyphProps {
  app: InstalledApp;
  size?: number;
  monochrome?: boolean;
  monochromeColor?: string;
  className?: string;
}

export function renderLucideAppIcon(name: AppIconName, size: number, color: string) {
  const props = { size, color, strokeWidth: 2 };
  switch (name) {
    case 'camera':
      return <Camera {...props} />;
    case 'message':
      return <MessageSquare {...props} />;
    case 'phone':
      return <Phone {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'map':
      return <MapPin {...props} />;
    case 'music':
      return <Music {...props} />;
    case 'calendar':
      return <Calendar {...props} />;
    case 'file-text':
      return <FileText {...props} />;
    case 'mail':
      return <Mail {...props} />;
    case 'clock':
      return <Clock {...props} />;
    case 'calculator':
      return <Calculator {...props} />;
    case 'image':
      return <ImageIcon {...props} />;
    case 'cloud-sun':
      return <CloudSun {...props} />;
    case 'folder':
      return <Folder {...props} />;
    case 'settings':
      return <Settings {...props} />;
    case 'radio':
      return <Radio {...props} />;
    case 'code':
      return <Code2 {...props} />;
    case 'hash':
      return <Hash {...props} />;
    case 'play':
      return <Play {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'gamepad':
      return <Gamepad2 {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'grid-3x3':
      return <Grid3X3 {...props} />;
  }
}

export function AppIconGlyph({
  app,
  size = 36,
  monochrome = false,
  monochromeColor,
  className = '',
}: AppIconGlyphProps) {
  if (isNativeShell() && app.id !== 'sudoku' && app.packageName) {
    return (
      <span key={app.packageName} className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
        style={{width: size, height: size}} aria-hidden="true">
        <span className="hidden">{renderLucideAppIcon(app.iconName, size * 0.8, monochromeColor ?? app.accentFg)}</span>
        <img key={app.packageName} alt="" loading="lazy" draggable={false}
          src={`/icons/${encodeURIComponent(app.packageName)}`}
          style={{width: size, height: size, objectFit: 'contain'}}
          onError={e => {
            e.currentTarget.hidden = true;
            (e.currentTarget.previousElementSibling as HTMLElement).style.display = 'block';
          }} />
      </span>
    );
  }
  if (monochromeColor) {
    const glyphSize = Math.round(size * 0.74);
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 transition-colors duration-0 ${className}`}
        style={{
          width: size,
          height: size,
        }}
        aria-hidden="true"
      >
        {renderLucideAppIcon(app.iconName, glyphSize, monochromeColor)}
      </span>
    );
  }

  const glyphSize = Math.round(size * 0.52);
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[28%] shrink-0 transition-[filter,transform] duration-150 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: app.accentBg,
        filter: monochrome ? 'grayscale(1) contrast(1.05) brightness(0.85)' : 'none',
      }}
      aria-hidden="true"
    >
      {renderLucideAppIcon(app.iconName, glyphSize, app.accentFg)}
    </span>
  );
}

interface SliceSymbolProps {
  iconType: SliceIconType;
  size: number;
  color: string;
  isTorchOn?: boolean;
}

export function SliceSymbol({ iconType, size, color, isTorchOn = false }: SliceSymbolProps) {
  const strokeWidth = 2;
  switch (iconType) {
    case 'group-social': return <Users size={size} color={color}/>;
    case 'group-game': return <Gamepad2 size={size} color={color}/>;
    case 'group-chat': return <MessageSquare size={size} color={color}/>;
    case 'group-maps': return <MapPin size={size} color={color}/>;
    case 'group-music': return <Music size={size} color={color}/>;
    case 'group-photos': return <ImageIcon size={size} color={color}/>;
    case 'people': return <Users size={size} color={color} aria-hidden="true" />;
    case 'clipboard': return <Clipboard size={size} color={color} aria-hidden="true" />;
    case 'compass': return <Compass size={size} color={color} aria-hidden="true" />;
    case 'weather': return <CloudSun size={size} color={color} aria-hidden="true" />;
    case 'all-apps':
      return <LayoutGrid size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sub-work':
      return <Briefcase size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sub-media':
      return <PlayCircle size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sub-recents':
      return <History size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'flashlight':
      return (
        <Flashlight
          size={size}
          color={isTorchOn ? color : color}
          strokeWidth={strokeWidth}
          aria-hidden="true"
        />
      );
    case 'screenshot':
      return <Scan size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'dnd':
      return <MinusCircle size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'lock':
      return <Lock size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'rotate':
      return <RotateCw size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'assistant':
      return <Mic size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'previous-app':
      return <ArrowLeftRight size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'play-pause':
      return <Play size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'settings':
      return <Settings size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'wifi':
      return <Wifi size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'bluetooth':
      return <Bluetooth size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'mobile-data':
      return <Signal size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'dark-theme':
      return <Moon size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'battery-saver':
      return (
        <BatteryCharging size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />
      );
    case 'close-bg-app':
      return <XCircle size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'quick-settings':
      return (
        <SlidersHorizontal size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />
      );
    case 'notifications':
      return <Bell size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sys-back':
      return <Undo2 size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sys-home':
      return <Home size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'close-panel':
      return <X size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'smart-code': return <Copy size={size} color={color} aria-hidden="true" />;
    case 'smart-event': return <Calendar size={size} color={color} aria-hidden="true" />;
    case 'smart-delivery': return <Package size={size} color={color} aria-hidden="true" />;
    case 'aura-smart':
      return <Sparkles size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
    default:
      return null;
  }
}
