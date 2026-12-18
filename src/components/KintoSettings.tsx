import { SoftwareUpdate, useUpdateState } from './SoftwareUpdate';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, House, Orbit, LayoutGrid, PanelRight, Gamepad2, ShieldCheck,
  SlidersHorizontal, Eclipse, Search, ArrowUp, ArrowDown, X } from 'lucide-react';
import type { LauncherConfig, InstalledApp } from '../types/launcher';
import { isNativeShell, nativeGetGrantStatus, nativeOpenGrant } from '../utils/nativeBridge';
import { MAX_RING1_APPS } from '../utils/launcherState';
import { resolvePinnedAnchors } from '../utils/auraOrbital';
import { AppIconGlyph } from './AppIconGlyph';
import { SensuAiArtifact } from './SensuAiArtifact';
import './kintoSettings.css';
import { IntelligenceSettings } from './IntelligenceBrief';
import { useKinto } from './useIntelligence';
import { Sparkles, Download } from 'lucide-react';

const sections = [
  ['home', 'Home screen', 'Clock, cards and local weather', House, '#9fd6ff'],
  ['aura', 'AURA', 'Orb, placement and pinned apps', Eclipse, '#d8c5ff'],
  ['drawer', 'App drawer', 'Favorites, recents and categories', LayoutGrid, '#9ee1d3'],
  ['arc', 'Arc', 'Fan, swipe handle and actions', Orbit, '#ffb7a3'],
  ['panel', 'Edge Panel', 'Separate shortcut panel', PanelRight, '#b2ceff'],
  ['games', 'Game mode', 'Pause handles in games and other apps', Gamepad2, '#bae6bc'],
  ['intelligence', 'Kinto Intelligence', 'Solicitation Shield, suggestions and on-device AI', Sparkles, '#d8c5ff'],
  ['access', 'Permissions', 'Home app, overlays, lock and data', ShieldCheck, '#a4dbe9'],
  ['system', 'Preferences', 'Haptics and reset', SlidersHorizontal, '#c0c8da'],
  ['updates', 'Software update', 'Version and automatic checks', Download, '#93edda'],
] as const;
export type Page = 'index' | typeof sections[number][0];
export const titleFor = (page: Page) => sections.find(([id]) => id === page)?.[1] ?? 'Kinto Settings';
type Props = {
  config: LauncherConfig;
  apps: InstalledApp[];
  update: (patch: Partial<LauncherConfig>) => void;
  navigate: (page: Page) => void;
};

export function SettingsIndex({config, navigate}: Pick<Props, 'config' | 'navigate'>) {
  const [build] = useUpdateState();
  const status = {arc: config.arcEnabled, panel: config.panelEnabled, games: config.hideEdgeInGames,
    aura: config.artifactEnabled};
  return <div className="ks-index sensu-scroll">
    {['Workspace', 'Edge controls', 'System'].map((group, i) =>
      <section key={group}>
        <h3>{group}</h3>
        <div className="ks-group">
          {sections.slice(i*3, i===2 ? sections.length : i*3+3).filter(([id])=>id!=='updates'||build).map(([page, title, detail, Icon, color]) =>
            <button key={page} type="button" data-testid={'settings-'+page} onClick={()=>navigate(page)}>
              <span className="ks-symbol" style={{color,background:color+'15'}}><Icon size={20} strokeWidth={1.7}/></span>
              <span className="grow text-left">{title}<small>{page==='updates' && build?.version ? (build.next ? 'Update available · '+build.next : 'KinSys Arc Test · '+build.version) : detail}</small></span>
              {page in status && <span className="text-xs" style={{color:status[page as keyof typeof status] ? color : '#98a1b1'}}>
                {status[page as keyof typeof status] ? 'On' : 'Off'}
              </span>}
              <ChevronRight size={16} color="#7f90a4"/>
            </button>)}
        </div>
      </section>)}
  </div>;
}

function Toggle({label, checked, change, detail}: {label:string; checked:boolean; change:()=>void; detail?:string}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={change}>
    <span className="grow text-left">{label}{detail && <small>{detail}</small>}</span>
    <span className="ks-switch"><i/></span>
  </button>;
}

const permissions = [
  ['home','defaultHome','Default home app','Return to Kinto with the Home gesture.'],
  ['overlay','overlay','Appear on top','Show enabled handles over other apps.'],
  ['usage','usageAccess','Usage access','Detect game and app changes and show recent apps. Processed on this phone.'],
  ['arc-lock','arcLock','Arc Lock','Accessibility → Installed apps → Arc Lock. Only locks on request. It cannot read your screen or perform gestures.'],
  ['write-settings','writeSettings','Modify system settings','Adjust screen brightness and rotation.'],
  ['dnd','dndAccess','Do Not Disturb','Change interruption settings from Arc.'],
  ['notifications','notificationAccess','Notification access','Use notifications for AURA and now playing.'],
  ['location','location','Approximate location','Request local conditions from Open-Meteo.'],
  ['audio','audioCapture','Audio permission','Let the visualizer respond to music.'],
] as const;
function Access({only}: {only?:string}) {
  const [grants, setGrants] = useState(nativeGetGrantStatus);
  useEffect(() => {
    const sync = () => setGrants(nativeGetGrantStatus());
    window.addEventListener('focus', sync);
    window.addEventListener('kinsys-resume', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('kinsys-resume', sync);
    };
  }, []);
  if (!isNativeShell()) return <p>Manage permissions on Android.</p>;
  return <div className="ks-group">
    {permissions.filter(([key])=> !only || key===only).map(([key, prop, label, detail])=>
      <button type="button" key={key} onClick={()=>nativeOpenGrant(key)}>
        <span className="grow text-left">{label}<small>{detail}</small></span>
        <span className="text-[#abd3ff] text-xs">{grants?.[prop] ? 'Enabled' : 'Set up'}</span><ChevronRight size={14}/>
      </button>)}
    {grants?.deviceAdmin && !only && <button type="button" onClick={()=>nativeOpenGrant('security')}>
      <span className="text-left">Old lock permission<small>Open Security and turn off Kinto under Device admin apps.</small></span>
    </button>}
  </div>;
}

function AppPicker({apps, ids, change, max}: {
  apps: InstalledApp[]; ids: string[]; change: (ids: string[]) => void; max?: number;
}) {
  const [query, setQuery] = useState('');
  const selected = ids.flatMap(id => apps.filter(app => app.id === id));
  const current = selected.map(a => a.id);
  const filtered = apps.filter(a => !current.includes(a.id) &&
    (a.label+' '+a.packageName).toLowerCase().includes(query.trim().toLowerCase()));
  const move = (from:number, to:number) => {
    const next = [...current];
    [next[from],next[to]] = [next[to],next[from]];
    change(next);
  };
  const full = max != null && selected.length >= max;
  return <>
    <div className="ks-group">
      {selected.map((app,i)=><div className="ks-row" key={app.id}>
        <AppIconGlyph app={app} size={28}/><span className="grow truncate">{app.label}</span>
        {max && <>
          <button className="ks-mini" disabled={!i} aria-label={'Move up '+app.label} onClick={()=>move(i,i-1)}><ArrowUp size={16}/></button>
          <button className="ks-mini" disabled={i===current.length-1} aria-label={'Move down '+app.label} onClick={()=>move(i,i+1)}><ArrowDown size={16}/></button>
        </>}
        <button className="ks-mini" aria-label={'Remove '+app.label} onClick={()=>change(current.filter(id=>id!==app.id))}><X size={17}/></button>
      </div>)}
    </div>
    {full ? <p>Remove an app to free a slot.</p> : <>
      <label className="ks-search"><Search size={17}/><input type="search" placeholder="Find an installed app"
        value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="ks-group ks-apps">
        {filtered.map(app=><button type="button" key={app.id} onClick={()=>change([...current,app.id])}>
          <AppIconGlyph app={app} size={30}/><span className="grow text-left truncate">{app.label}</span>
          <span className="text-xs text-[#b6cee9]">{app.category}</span>
        </button>)}
        {!filtered.length && <p>No matching apps</p>}
      </div>
    </>}
  </>;
}

export function SettingsPage({page, config:c, update, apps, navigate, reset, children}: Props & {
  page: Page; reset:()=>void; children?:ReactNode;
}) {
  const [confirm, setConfirm] = useState(false);
  const {suggestions, memory} = useKinto();
  const toggle = (key: keyof LauncherConfig, label: string, detail?:string) =>
    <Toggle label={label} detail={detail} checked={Boolean(c[key])} change={()=>update({[key]: !c[key]})}/>;
  const range = (key:'artifactFluidity'|'artifactStarDensity', label:string, min:number, max:number) =>
    <label className="ks-range">{label}<span>{Math.round(c[key]*100)}%</span>
      <input aria-label={label} type="range" min={min} max={max} step={5} value={Math.round(c[key]*100)}
        onChange={e=>update({[key]:Number(e.target.value)/100})}/></label>;
  const side = (key:'panelSide'|'auraAlignment', values:string[]) =>
    <div className="ks-side">{values.map(value=><button key={value} type="button" aria-pressed={c[key]===value}
      onClick={()=>update({[key]:value})}>{value}</button>)}</div>;
  return <div className="ks-page sensu-scroll" data-testid={'settings-page-'+page}>
    {page==='updates' && <SoftwareUpdate/>}
    {page==='intelligence' && <IntelligenceSettings apps={apps}/>}
    {page==='home' && <>
      <h3>At a glance</h3>
      <div className="ks-group">
        {toggle('showClock','Clock')}
        {c.showClock && toggle('clock12','12-hour time')}
        {toggle('showDate','Date')}
        {toggle('showDeviceLevels','Brightness and volume')}
        {toggle('showMedia','Now playing','Show the player during a media session.')}
        {toggle('showSudoku','Sudoku card','Sudoku stays available in All Apps.')}
      </div>
      {children}
      {c.weatherEnabled && <Access only="location"/>}
    </>}
    {page==='aura' && <>
      {c.artifactEnabled && <div className="ks-orb">
        <SensuAiArtifact cognitiveState="idle" palette={c.artifactPalette} fluidity={c.artifactFluidity}
          starDensity={c.artifactStarDensity} interactive={false} className="w-28 h-28" testId="aura-preview"/>
      </div>}
      {children}
      {c.artifactEnabled && <>
        <div className="ks-group"><button onClick={()=>navigate('intelligence')}>Kinto Intelligence<ChevronRight size={16}/></button></div>
        <h3>Horizontal alignment</h3>
        {side('auraAlignment',['left','center','right'])}
        <h3>Motion and light</h3>
        <div className="ks-group">{range('artifactFluidity','Fluidity',50,150)}{range('artifactStarDensity','Star density',0,100)}</div>
        <h3>Pinned apps</h3>
        <p>Choose up to four apps to sit around AURA.</p>
        <div className="ks-group"><Toggle checked={c.auraPins===null} label="Use automatic pins"
          detail="Keep favorites first. Use suggestions and installed apps to fill all four slots."
          change={()=>update({auraPins:c.auraPins===null ? [] : null})}/></div>
        {c.auraPins===null ? <div className="ks-row">{resolvePinnedAnchors(c,apps,4,isNativeShell() ? suggestions.map(s=>s.app.id) : undefined, memory.hidden).map(({app})=>
          <AppIconGlyph app={app} key={app.id} size={32}/>)}</div> :
          <AppPicker apps={apps} ids={c.auraPins} max={4} change={auraPins=>update({auraPins})}/>}
      </>}
    </>}
    {page==='drawer' && <>
      <div className="ks-group">{toggle('showCategories','Category filters')}{toggle('showRecent','Recent apps')}
        {toggle('showFavorites','Favorites')}{toggle('drawerRelease','Release to launch')}</div>
      <p>Hold an app for shortcuts and pins. With release to launch on, slide inward from the alphabet onto an app and lift to open it.</p>
      {c.showFavorites && <>
        <h3>Favorites</h3><p>Choose up to {MAX_RING1_APPS} apps. These also come first in the Arc Apps ring.</p>
        <AppPicker apps={apps} ids={c.ring1AppIds} max={MAX_RING1_APPS} change={ring1AppIds=>update({ring1AppIds})}/>
      </>}
    </>}
    {page==='panel' && <>
      <div className="ks-group">{toggle('panelEnabled','Edge Panel','An optional Kinto panel with a separate tab and its own pinned apps.')}</div>
      {c.panelEnabled && <>
        <h3>Panel side</h3>{side('panelSide',['left','right'])}
        <p>Tap or swipe the short tab to open the panel. Use Edit to choose apps.</p>
        <Access only="overlay"/>
      </>}
      <p>This setting only controls Kinto. Samsung Edge panels have their own switch in One UI.</p>
    </>}
    {page==='games' && <>
      <div className="ks-group">
        {toggle('hideEdgeInGames','Pause in games','Remove both Kinto handles and their touch areas while playing.')}
        {toggle('hideEdgeInFullscreenMedia','Pause in video and camera apps')}
      </div>
      <Access only="usage"/>
      <p>Allow usage access to follow app changes outside Kinto. Without it, Kinto can pause for apps it launches until you return Home.</p>
      <h3>Always pause in selected apps</h3>
      <p>Add any game Android missed. These exclusions also work with automatic game detection off.</p>
      <AppPicker apps={apps} ids={c.excludedAppIds} change={excludedAppIds=>update({excludedAppIds})}/>
    </>}
    {page==='access' && <Access/>}
    {page==='system' && <>
      <div className="ks-group">{toggle('hapticsEnabled','Haptic feedback')}</div>
      <h3>Launcher preferences</h3>
      <div className="ks-group">
        {!confirm ? <button onClick={()=>setConfirm(true)}>Reset Kinto settings</button> :
          <div className="p-4"><p>Restore the default layout, app selections and gestures? Android permissions will stay unchanged.</p>
            <div className="ks-side"><button onClick={()=>setConfirm(false)}>Cancel</button>
              <button onClick={()=>{reset();navigate('index')}}>Reset settings</button></div></div>}
      </div>
    </>}
  </div>;
}

export function ArcPreferences({config,update,navigate}: Pick<Props,'config'|'update'|'navigate'>) {
  return <div className="ks-group">
    <Toggle label="Arc" checked={config.arcEnabled} change={()=>update({arcEnabled:!config.arcEnabled})}
      detail="Swipe inward to open the fan. Tapping the handle does nothing."/>
    <button onClick={()=>navigate('games')}>Game mode and paused apps<ChevronRight size={16}/></button>
    <button onClick={()=>navigate('access')}>Overlay and lock permissions<ChevronRight size={16}/></button>
  </div>;
}
