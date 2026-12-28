import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  CreateChatSheet,
  type CreateChatSheetMethods,
} from '@tloncorp/app/features/top/CreateChatSheet';
import {
  type DesktopNavigation,
  DesktopTitleBarContext,
  type WorkspaceSidebar,
} from '@tloncorp/app/navigation/desktop/titleBar';
import { ContactAvatar, Icon } from '@tloncorp/app/ui';
import { createDevLogger } from '@tloncorp/shared';
import {
  type MouseEvent,
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import '../styles/desktopWindow.css';

const logger = createDevLogger('DesktopWindow', false);
const isMac = () => navigator.platform.includes('Mac');
const NavigationHost = createContext<HTMLDivElement | null>(null);
const WorkspaceSidebarContext = createContext<WorkspaceSidebar | null>(null);

function reportWindowError(error: unknown) {
  logger.trackError('Desktop window action failed', { error });
}

function showUpdates(event: MouseEvent<HTMLButtonElement>) {
  const { left, bottom } = event.currentTarget.getBoundingClientRect();
  invoke('show_updates_menu', { x: left, y: bottom + 4 }).catch(
    reportWindowError
  );
}

function WindowButtons() {
  const [maximized, setMaximized] = useState(false);
  const appWindow = useMemo(() => getCurrentWindow(), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      appWindow.isMaximized().then(setMaximized).catch(reportWindowError);
    };
    const resized = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 100);
    };
    refresh();
    window.addEventListener('resize', resized);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', resized);
    };
  }, [appWindow]);

  const maximize = maximized ? 'Restore' : 'Maximize';
  return (
    <div className="window-actions">
      <button
        type="button"
        title="Minimize"
        aria-label="Minimize"
        onClick={() => appWindow.minimize().catch(reportWindowError)}
      >
        <svg viewBox="0 0 16 16">
          <path d="M2 8.5h12" />
        </svg>
      </button>
      <button
        type="button"
        title={maximize}
        aria-label={maximize}
        onClick={() => appWindow.toggleMaximize().catch(reportWindowError)}
      >
        <svg viewBox="0 0 16 16">
          <path
            d={
              maximized
                ? 'M5.5 4.5v-3h9v9h-3 M2.5 4.5h9v9h-9z'
                : 'M2.5 2.5h11v11h-11z'
            }
          />
        </svg>
      </button>
      <button
        type="button"
        title="Close"
        aria-label="Close"
        className="window-close"
        onClick={() => appWindow.close().catch(reportWindowError)}
      >
        <svg viewBox="0 0 16 16">
          <path d="M3 3l10 10M13 3L3 13" />
        </svg>
      </button>
    </div>
  );
}

const tabs = [
  ['Home', 'Home', 'HomeFilled'],
  ['Messages', 'Messages', 'MessagesFilled'],
  ['Activity', 'Notifications', 'NotificationsFilled'],
] as const;

function AppNavigation({
  activeTab,
  userId,
  botId,
  activityUnread,
  botUnread,
  onSelectTab,
  onSearch,
  onQuickJump,
  onInvite,
}: DesktopNavigation) {
  const mac = isMac();
  const host = useContext(NavigationHost);
  const titleBar = useContext(DesktopTitleBarContext);
  const workspaceSidebar = useContext(WorkspaceSidebarContext);
  const createChat = useRef<CreateChatSheetMethods>(null);
  if (!host || !titleBar) return null;
  const { createChatButton } = titleBar;
  const sidebarLabel = workspaceSidebar?.expanded
    ? 'Collapse workspaces'
    : 'Expand workspaces';
  return createPortal(
    <>
      <nav aria-label="Main navigation">
        {workspaceSidebar && (
          <>
            <button
              type="button"
              title={sidebarLabel}
              aria-label={sidebarLabel}
              aria-expanded={workspaceSidebar.expanded}
              onClick={workspaceSidebar.toggle}
              data-testid="ToggleDesktopSidebar"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <rect x="1.75" y="3" width="16.5" height="14" rx="2.5" />
                <path d="M7 3v14" />
                {workspaceSidebar.expanded && (
                  <path
                    d="M3 5h3v10H3z"
                    fill="currentColor"
                    stroke="none"
                    opacity=".25"
                  />
                )}
              </svg>
            </button>
            <span className="bar-divider" />
          </>
        )}
        {tabs.map(([tab, icon, selected]) => (
          <button
            key={tab}
            type="button"
            title={tab}
            aria-label={tab}
            data-testid={tab + 'NavIcon'}
            aria-current={activeTab === tab ? 'page' : undefined}
            onClick={() => onSelectTab(tab)}
          >
            <Icon.Graphic
              type={activeTab === tab ? selected : icon}
              width={19}
              height={19}
              color="currentColor"
            />
            <span className="tab-label">{tab}</span>
            {tab === 'Activity' && activityUnread && (
              <span className="bar-unread" aria-label="Unread activity" />
            )}
          </button>
        ))}
        {botId && (
          <button
            type="button"
            aria-label="Bot chat"
            title={botId}
            data-testid="BotNavIcon"
            aria-current={activeTab === 'BotChat' ? 'page' : undefined}
            onClick={() => onSelectTab('BotChat')}
          >
            <ContactAvatar
              contactId={botId}
              size="custom"
              width={20}
              height={20}
              borderRadius="$xs"
            />
            {botUnread && (
              <span className="bar-unread" aria-label="Unread messages" />
            )}
          </button>
        )}
      </nav>
      <div className="bar-search">
        <button
          type="button"
          title="Search messages, files and notes"
          data-testid="HomeSearchTrigger"
          onClick={onSearch}
        >
          <Icon.Graphic
            type="Search"
            width={17}
            height={17}
            color="currentColor"
          />
          Search<span className="search-detail">&nbsp;everywhere</span>
        </button>
        <button
          type="button"
          title="Jump to a workspace, channel or DM"
          aria-label="Quick jump"
          aria-keyshortcuts={mac ? 'Meta+k' : 'Control+k'}
          onClick={onQuickJump}
        >
          <kbd>{mac ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>
      </div>
      <CreateChatSheet ref={createChat} />
      <div className="bar-tools">
        <button
          ref={createChatButton}
          type="button"
          className="bar-new"
          title="New message or workspace"
          aria-label="New message or workspace"
          data-testid="CreateChatSheetTrigger"
          onClick={() => createChat.current?.open()}
        >
          <Icon.Graphic
            type="Add"
            width={19}
            height={19}
            color="currentColor"
          />
          <span className="tab-label">New</span>
        </button>
        <button
          type="button"
          title="Invite people"
          aria-label="Invite people"
          data-testid="PersonalInviteNavIcon"
          onClick={onInvite}
        >
          <Icon.Graphic
            type="AddPerson"
            width={19}
            height={19}
            color="currentColor"
          />
        </button>
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          data-testid="SettingsNavIcon"
          aria-current={activeTab === 'Settings' ? 'page' : undefined}
          onClick={() => onSelectTab('Settings')}
        >
          <Icon.Graphic
            type="Settings"
            width={19}
            height={19}
            color="currentColor"
          />
        </button>
        <button
          type="button"
          title={'Profile and contacts · ' + userId}
          aria-label="Profile and contacts"
          data-testid="AvatarNavIcon"
          aria-current={activeTab === 'Contacts' ? 'page' : undefined}
          onClick={() => onSelectTab('Contacts')}
        >
          <ContactAvatar
            contactId={userId}
            size="custom"
            width={21}
            height={21}
            borderRadius="$xs"
          />
        </button>
      </div>
    </>,
    host
  );
}

export function DesktopWindow({ children }: { children: ReactNode }) {
  const mac = isMac();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [workspaceSidebar, setWorkspaceSidebar] =
    useState<WorkspaceSidebar | null>(null);
  const createChatButton = useRef<HTMLButtonElement>(null);
  const titleBar = useMemo(
    () => ({
      setWorkspaceSidebar,
      createChatButton,
      Navigation: AppNavigation,
    }),
    []
  );

  return (
    <DesktopTitleBarContext.Provider value={titleBar}>
      <div className="sato-window">
        <header
          className="sato-titlebar"
          data-mac={mac}
          data-tauri-drag-region="deep"
        >
          <div ref={setHost} className="bar-navigation" />
          {!mac && (
            <>
              <button
                type="button"
                className="bar-updates"
                aria-label="Updates"
                title="Updates"
                aria-haspopup="menu"
                onClick={showUpdates}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="10" cy="10" r="8" />
                  <path d="M10 6v8m-3-3 3 3 3-3" />
                </svg>
              </button>
              <WindowButtons />
            </>
          )}
        </header>
        <NavigationHost.Provider value={host}>
          <WorkspaceSidebarContext.Provider value={workspaceSidebar}>
            <div className="window-content">{children}</div>
          </WorkspaceSidebarContext.Provider>
        </NavigationHost.Provider>
      </div>
    </DesktopTitleBarContext.Provider>
  );
}
