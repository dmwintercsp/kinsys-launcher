import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DrawerSearch } from './DrawerSearch';
import {getKintoNative} from '../utils/nativeBridge';
import { Search, Settings, X } from 'lucide-react';
import type { Handedness, InstalledApp, RingTarget } from '../types/launcher';
import { extractScrubberLetters, filterAppsByQuery } from '../utils/launcherState';
import { triggerTactileFeedback } from '../utils/haptics';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';
import { useKinto } from './useIntelligence';
import { recentPackages } from './KintoTools';
import { KINTO_TOOLS, type KintoTool } from '../utils/slicesArchitect';
import type { LauncherConfig } from '../types/launcher';

interface OneHandAppDrawerProps {
  apps: InstalledApp[];
  config: LauncherConfig;
  onTool: (tool: KintoTool) => void;
  handedness: Handedness;
  hapticsEnabled: boolean;
  onLaunchApp: (app: InstalledApp) => void;
  onPinApp: (appId: string, target: RingTarget) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function OneHandAppDrawer({
  apps, config, onTool,
  handedness,
  hapticsEnabled,
  onLaunchApp,
  onPinApp,
  onOpenSettings,
  onClose,
}: OneHandAppDrawerProps) {
  const {suggestions} = useKinto();
  const [recent] = useState(() => config.showRecent ? recentPackages() : []);
  const quick = useMemo(() => {
    const pins = config.showFavorites ? config.ring1AppIds.flatMap(id => apps.filter(a => a.id === id)) : [];
    const last = recent.flatMap(pkg => apps.filter(a => a.packageName === pkg && !pins.includes(a)));
    const learned = suggestions.flatMap(s => apps.filter(a => a.id === s.app.id));
    return [...new Set([...pins, ...learned.slice(0, 3), ...last.slice(0, 4)])];
  }, [apps, recent, suggestions, config.showFavorites, config.ring1AppIds]);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [pinMenuAppId, setPinMenuAppId] = useState<string | null>(null);
  const [pinConfirmation, setPinConfirmation] = useState<string | null>(null);

  const [shortcuts,setShortcuts]=useState<{id:string;label:string}[]>([]);
  const [hover,setHover]=useState<string|null>(null);
  const hold=useRef<number|undefined>(undefined);
  const down=useRef({x:0,y:0});
  const held=useRef(false);
  function cancelHold(){window.clearTimeout(hold.current)}
  useEffect(()=>cancelHold,[]);
  function showMenu(app:InstalledApp) {
    triggerTactileFeedback('tick',hapticsEnabled);
    setPinConfirmation(null);
    setPinMenuAppId(app.id);
    try {setShortcuts(JSON.parse(getKintoNative()?.appShortcuts?.(app.packageName)||'[]'))}
    catch {setShortcuts([])}
    requestAnimationFrame(()=>itemRefs.current.get(app.id)?.scrollIntoView({block:'nearest'}));
  }
  const listRef = useRef<HTMLDivElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const app of apps) counts.set(app.category, (counts.get(app.category) ?? 0) + 1);
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [apps]);

  const filteredApps = useMemo(() => {
    const byQuery = [...filterAppsByQuery(apps, query)].sort((a,b)=>a.label.localeCompare(b.label,undefined,{sensitivity:"base"}));
    return selectedCategory === 'All'
      ? byQuery
      : byQuery.filter((a) => a.category === selectedCategory);
  }, [apps, query, selectedCategory]);
  const letters = useMemo(() => extractScrubberLetters(filteredApps), [filteredApps]);

  // Bug fix (Michael, 2026-12-07): the list kept its old scroll position
  // when the search text changed, so matches sat hidden above the
  // viewport. Any filter change starts the list back at the top.
  useEffect(() => {
    setPinMenuAppId(null);
    listRef.current?.scrollTo({ top: 0 });
  }, [query, selectedCategory]);
  const scrubberOnLeft = handedness === 'left';

  const jumpToLetter = (letter: string) => {
    if (letter !== activeLetter) {
      setActiveLetter(letter);
      triggerTactileFeedback('tick', hapticsEnabled);
    }
    const target = filteredApps.find((a) => (a.label[0] ?? '#').toUpperCase() === letter);
    if (target) {
      const el = itemRefs.current.get(target.id);
      if (el && listRef.current) {
        listRef.current.scrollTo({ top: listRef.current.scrollTop + el.getBoundingClientRect().top - listRef.current.getBoundingClientRect().top - 28, behavior: 'auto' });
      }
    }
  };

  const handleScrubPointer = (clientY: number) => {
    const el = scrubberRef.current;
    if (!el || letters.length === 0) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const idx = Math.min(letters.length - 1, Math.floor(frac * letters.length));
    jumpToLetter(letters[idx]);
  };

  const rowAt=(x:number,y:number) => {
    const node=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-drawer-app]');
    if (!node || !listRef.current?.contains(node)) return null;
    return filteredApps.find(a=>a.id===node.dataset.drawerApp) ?? null;
  };

  const handlePinSelect = (app: InstalledApp, target: RingTarget) => {
    onPinApp(app.id, target);
    setPinMenuAppId(null);
    triggerTactileFeedback('confirm', hapticsEnabled);
    const label = target === 'primary' ? 'Favorites' : target === 'work' ? 'Work Ring' : 'Media Ring';
    setPinConfirmation(`Pinned ${app.label} to ${label}`);
    window.setTimeout(() => setPinConfirmation(null), 2200);
  };

  // Exit gestures (Michael): swipe DOWN anywhere on the drawer
  // (when the list is at its top) leaves back to home, and a flick
  // UP starting from the very bottom edge of the screen does too.
  const exitGestureRef = useRef<{
    pointerId: number;
    startY: number;
    listAtTop: boolean;
    nearBottom: boolean;
  } | null>(null);
  const handleDrawerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    exitGestureRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      listAtTop: (listRef.current?.scrollTop ?? 0) <= 2,
      nearBottom: e.clientY > rect.bottom - 44,
    };
  };
  const handleDrawerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = exitGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dy = e.clientY - g.startY;
    if ((g.listAtTop && dy > 64) || (g.nearBottom && dy < -44)) {
      exitGestureRef.current = null;
      triggerTactileFeedback('cancel', hapticsEnabled);
      onClose();
    }
  };
  const handleDrawerPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (exitGestureRef.current?.pointerId === e.pointerId) {
      exitGestureRef.current = null;
    }
  };

  return (
    <div
      onPointerDown={handleDrawerPointerDown}
      onPointerMove={handleDrawerPointerMove}
      onPointerUp={handleDrawerPointerEnd}
      onPointerCancel={handleDrawerPointerEnd}
      className="home-page app-drawer absolute inset-0 z-30 flex flex-col bg-[#0A0D14]/94 backdrop-blur-xl text-white"
      role="dialog"
      aria-label="One-Handed App Drawer"
      data-testid="app-drawer"
    >
      {/* Top quiet header */}
      <div className="drawer-heading flex items-center justify-between px-5 pt-10 pb-3 border-b border-white/10">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-white">All Apps</h2>
          <p className="text-xs text-slate-400 tabular-nums">
            {filteredApps.length} {query ? "matches" : "apps"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Launcher Customization"
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Settings size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close App Drawer"
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {pinConfirmation && (
        <div className="mx-4 mt-2 px-3 py-2 rounded-xl bg-[#D94826]/20 border border-[#D94826]/40 text-xs text-orange-100">
          {pinConfirmation}
        </div>
      )}

      {/* Main Scrollable App List + Edge A-Z Scrubber */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={listRef}
          className={`h-full overflow-y-auto sensu-scroll py-2 space-y-1 ${
            scrubberOnLeft ? 'pl-11 pr-3' : 'pl-3 pr-11'
          }`}
        >
          {query && selectedCategory==='All' && <DrawerSearch query={query} close={onClose}/>}
          {!query && selectedCategory === 'All' && quick.length > 0 && (
            <section aria-label="Quick launch" className="py-1 mb-1 border-b border-white/10">
              <div className="flex gap-1 overflow-x-auto sensu-scroll">
                {quick.map(app => <button key={app.id} type="button" onClick={() => onLaunchApp(app)}
                  className="flex w-[63px] flex-col items-center gap-1 shrink-0 py-2 text-[11px]">
                  <AppIconGlyph app={app} size={32}/><span className="truncate max-w-full">{app.label}</span>
                </button>)}
              </div>
            </section>
          )}
          {filteredApps.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center px-6">
              <p className="text-sm font-medium text-slate-300">
                {query
                  ? `No apps match "${query}"`
                  : `No apps in ${selectedCategory} yet`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-3 px-4 py-2 text-xs font-medium rounded-lg bg-white/10 text-white hover:bg-white/15"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="drawer-grid">{filteredApps.map((app,i) => {
              const letter=(app.label[0]??'#').toUpperCase();
              const divider=i===0 || letter!==(filteredApps[i-1].label[0]??'#').toUpperCase();
              const isPinOpen = pinMenuAppId === app.id;
              return (
                <div
                  key={app.id}
                  ref={(node) => {
                    if (node) itemRefs.current.set(app.id, node);
                    else itemRefs.current.delete(app.id);
                  }}
                  className={hover===app.id || isPinOpen?'rounded-2xl bg-cyan-200/10':'rounded-2xl'}
                >
                  {!query && <span className={'drawer-initial'+(divider?' start':'')} aria-hidden="true">{divider?letter:''}</span>}
                  <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-white/8 transition-colors">
                    <button
                      type="button"
                      data-drawer-app={app.id}
                      aria-expanded={isPinOpen}
                      aria-label={app.label}
                      onPointerDown={e=>{
                        cancelHold();held.current=false;
                        down.current={x:e.clientX,y:e.clientY};
                        hold.current=window.setTimeout(()=>{held.current=true;showMenu(app)},420);
                      }}
                      onPointerMove={e=>{if(Math.hypot(e.clientX-down.current.x,e.clientY-down.current.y)>10) cancelHold()}}
                      onPointerCancel={cancelHold} onPointerUp={cancelHold} onPointerLeave={cancelHold}
                      onContextMenu={e=>{e.preventDefault();cancelHold();if(!held.current)showMenu(app);held.current=true}}
                      onKeyDown={e=>{if(e.key==='ContextMenu'||(e.key==='F10' && e.shiftKey)){e.preventDefault();showMenu(app)}}}
                      onClick={e=>{
                        if(held.current && e.detail){held.current=false;return}
                        if(isPinOpen) setPinMenuAppId(null);else onLaunchApp(app)
                      }}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left py-1 min-h-[44px]"
                    >
                      <AppIconGlyph app={app} size={36} />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">{app.label}</div>
                      </div>
                    </button>
                  </div>
                  {isPinOpen && <div className="px-2 pb-2">
                    {shortcuts.map(shortcut=><button key={shortcut.id} className="block w-full px-2 py-3 text-left text-sm text-cyan-100 truncate"
                      onClick={()=>{if(getKintoNative()?.launchShortcut?.(app.packageName,shortcut.id))onClose();else setPinConfirmation('Shortcut unavailable')}}>
                      {shortcut.label}</button>)}
                    <div className="px-2 text-[10px] tracking-widest text-slate-400 uppercase">Pin to</div>
                    <div className="flex gap-1 pt-1">
                      <button type="button"
                        onClick={() => handlePinSelect(app, 'primary')}
                        className="flex-1 py-2 px-2 text-[11px] font-medium rounded-lg bg-white/12 hover:bg-white/20 text-white whitespace-nowrap"
                      >
                        Favorites
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePinSelect(app, 'work')}
                        className="flex-1 py-2 px-2 text-[11px] font-medium rounded-lg bg-white/12 hover:bg-white/20 text-white whitespace-nowrap"
                      >
                        Work Ring
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePinSelect(app, 'media')}
                        className="flex-1 py-2 px-2 text-[11px] font-medium rounded-lg bg-white/12 hover:bg-white/20 text-white whitespace-nowrap"
                      >
                        Media Ring
                      </button>
                    </div>
                  </div>}
                </div>
              );
            })}</div>
          )}
        </div>

        {/* Ergonomic Edge A-Z Thumb Scrubber */}
        {query.trim() === '' && selectedCategory === 'All' && letters.length > 0 && (
          <div
            ref={scrubberRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              handleScrubPointer(e.clientY);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect=e.currentTarget.getBoundingClientRect();
              const inside=scrubberOnLeft ? e.clientX>rect.right : e.clientX<rect.left;
              const app=inside && config.drawerRelease ? rowAt(e.clientX,e.clientY) : null;
              if(app?.id && hover!==app.id) triggerTactileFeedback('tick',hapticsEnabled);
              setHover(app?.id??null);
              if(!inside || !config.drawerRelease) handleScrubPointer(e.clientY);
            }}
            onPointerUp={e=>{
              const app=config.drawerRelease && hover ? rowAt(e.clientX,e.clientY) : null;
              if(app && app.id===hover) onLaunchApp(app);
              setActiveLetter(null);setHover(null)
            }}
            onLostPointerCapture={()=>{setActiveLetter(null);setHover(null)}}
            onPointerCancel={()=>{setActiveLetter(null);setHover(null)}}
            className={`absolute top-2 bottom-2 w-7 rounded-full bg-white/8 flex flex-col items-center justify-evenly py-1.5 touch-none select-none ${
              scrubberOnLeft ? 'left-2' : 'right-2'
            }`}
            aria-label="Alphabet thumb scrubber"
          >
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                aria-label={`Jump to ${letter}`}
                onClick={() => {
                  jumpToLetter(letter);
                  window.setTimeout(() => setActiveLetter(null), 450);
                }}
                className={`text-[10px] leading-none font-semibold w-5 h-4 flex items-center justify-center rounded-full transition-colors ${
                  activeLetter === letter ? 'bg-[#D94826] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {letter}
              </button>
            ))}
          </div>
        )}

        {/* Floating A-Z Letter Preview Bubble */}
        {activeLetter && !hover && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            aria-hidden="true"
          >
            <div className="w-16 h-16 rounded-full bg-[#D94826] text-white text-2xl font-display font-bold flex items-center justify-center shadow-xl">
              {activeLetter}
            </div>
          </div>
        )}
      </div>

      {/* Thumb-Zone Category Filter (sits with the search field, where
          the thumb already lives — never at the top of the screen) */}
      {config.showCategories && <div className="drawer-filters px-4 pt-2.5 pb-1 bg-[#0A0D14] border-t border-white/10">
        <div
          className="flex gap-1.5 overflow-x-auto sensu-scroll pb-1"
          role="tablist"
          aria-label="Filter apps by category"
        >
          {[{ name: 'All', count: apps.length }, ...categories].map((cat) => {
            const active = selectedCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(cat.name);
                  triggerTactileFeedback('tick', hapticsEnabled);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-medium tabular-nums transition-colors ${
                  active
                    ? 'bg-[#D94826] text-white'
                    : 'bg-white/10 text-slate-300 hover:bg-white/16 hover:text-white'
                }`}
              >
                {cat.name} · {cat.count}
              </button>
            );
          })}
        </div>
      </div>}
      {!query && <div className="drawer-tools grid grid-cols-4 px-3 py-1 bg-[#0A0D14]" aria-label="Kinto tools">
        {KINTO_TOOLS.map(tool => <button key={tool} onClick={() => onTool(tool)}
          type="button" className="flex flex-col items-center justify-center gap-1 min-h-12 text-[11px] capitalize text-slate-200">
          <SliceSymbol iconType={tool} size={17} color="#b8d6fc"/>{tool}
        </button>)}
      </div>}

      {/* Bottom-Anchored Search Field (Always Inside Thumb Zone) */}
      <div className="drawer-search px-4 pt-1 pb-5 bg-[#0A0D14]">
        <label htmlFor="sensu-drawer-search" className="sr-only">
          Search installed apps
        </label>
        <div className="relative flex items-center">
          <Search
            size={16}
            className="absolute left-3.5 text-slate-400 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="sensu-drawer-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, people and alerts"
            className="w-full h-11 pl-10 pr-10 rounded-2xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D94826]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="absolute right-2 w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-white"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
