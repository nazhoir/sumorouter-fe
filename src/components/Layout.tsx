import { Breadcrumbs, Button, DropdownMenu, LinkButton, Loader, Sidebar, useSidebar } from '@cloudflare/kumo'
import {
  PuzzlePieceIcon,
  HandshakeIcon,
  LifebuoyIcon,
  PackageIcon,
  GiftIcon,
  CaretDownIcon,
  ChartLineUpIcon,
  ChatsCircleIcon,
  CpuIcon,
  BookOpenTextIcon,
  CreditCardIcon,
  KeyIcon,
  ListIcon,
  MoonIcon,
  RocketLaunchIcon,
  SignOutIcon,
  SunIcon,
  TranslateIcon,
  UserCircleIcon,
  WalletIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Fragment, Suspense, useEffect, useRef, type ComponentType } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LANGS, useI18n, type Lang, type MessageKey } from '../i18n'
import { api, billingConfigQuery } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatBalance, setCurrency } from '../lib/format'
import { supportQuery } from '../lib/support'
import { useColorMode } from '../lib/theme'
import { Announcements } from './Announcements'
import { Logo, Maskot } from './ui'

function ThemeToggle() {
  const { isDark, toggle } = useColorMode()
  const { t } = useI18n()
  return (
    <Button
      variant="ghost"
      shape="square"
      size="sm"
      icon={isDark ? <SunIcon /> : <MoonIcon />}
      aria-label={t(isDark ? 'header.lightMode' : 'header.darkMode')}
      title={t(isDark ? 'header.lightMode' : 'header.darkMode')}
      onClick={toggle}
    />
  )
}

function LanguageMenu() {
  const { lang, setLang, t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="ghost" size="sm" icon={<TranslateIcon />} aria-label={t('header.language')} title={t('header.language')}>
            <span className="font-medium uppercase">{lang}</span>
          </Button>
        }
      />
      <DropdownMenu.Content>
        {/* Base UI requires menu labels to live inside a group. */}
        <DropdownMenu.RadioGroup value={lang} onValueChange={(v: Lang) => setLang(v)}>
          <DropdownMenu.Label>{t('header.language')}</DropdownMenu.Label>
          {LANGS.map((l) => (
            <DropdownMenu.RadioItem key={l.value} value={l.value} closeOnClick>
              {l.label}
              <DropdownMenu.RadioItemIndicator />
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

function UserMenu() {
  const { me, logout } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  if (!me) return null
  const initial = (me.name || me.email).charAt(0).toUpperCase()
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="ghost" size="sm" aria-label={t('user.account')}>
            <span className="grid size-6 place-items-center rounded-full bg-kumo-brand text-xs font-semibold text-white">{initial}</span>
            <span className="hidden max-w-40 truncate md:inline">{me.email}</span>
            <CaretDownIcon className="hidden md:block" />
          </Button>
        }
      />
      <DropdownMenu.Content>
        <DropdownMenu.Group>
          <DropdownMenu.Label>
            <span className="block">{me.name || t('user.account')}</span>
            <span className="block font-normal text-kumo-subtle">{me.email}</span>
          </DropdownMenu.Label>
        </DropdownMenu.Group>
        <DropdownMenu.Separator />
        <DropdownMenu.Item icon={UserCircleIcon} onClick={() => navigate('/settings')}>{t('settings.title')}</DropdownMenu.Item>
        <DropdownMenu.Item icon={WalletIcon} onClick={() => navigate('/billing')}>{t('user.topUp')}</DropdownMenu.Item>
        <DropdownMenu.Item icon={KeyIcon} onClick={() => navigate('/keys')}>{t('nav.apiKeys')}</DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          icon={SignOutIcon}
          variant="danger"
          onClick={() => {
            logout()
            navigate('/login')
          }}
        >
          {t('user.signOut')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

// ---------------- sign-in pages ----------------

/** Minimal shell for login, register and the OAuth callback: no marketing pages, just the form. */
/** Shown while a page's code loads (pages are split into their own chunks). */
function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Loader size="lg" />
    </div>
  )
}

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh bg-kumo-recessed lg:grid-cols-[1.05fr_1fr]">
      {/* Left panel: the river at dusk, like the KaliRouter sign-in page. */}
      <aside className="relative hidden overflow-hidden bg-kumo-deep p-12 text-kumo-on-deep lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:self-start 2xl:p-16">
        <div className="latar-kontur-terang absolute inset-0" aria-hidden />
        <div className="relative">
          <Logo terang />
        </div>
        <div className="relative max-w-md space-y-5 xl:max-w-lg 2xl:max-w-xl">
          <p className="font-display text-[clamp(2.1rem,0.9rem+1.7vw,3rem)] leading-[1.12] text-kumo-on-deep">
            Satu kunci untuk <em className="text-kumo-accent-on-deep">semua model</em>, satu tagihan yang mudah dibaca.
          </p>
          <p className="text-sm text-kumo-on-deep/60">API yang kompatibel dengan OpenAI, Anthropic dan setiap alat favoritmu.</p>
          <Maskot pose="sapa" size={176} className="maskot-masuk" gelap />
        </div>
        <div className="relative flex items-center gap-2 text-xs text-kumo-on-deep/50">
          <span className="size-2 rounded-full bg-kumo-water-on-deep" aria-hidden />
          Sungai mengalir ke banyak muara
        </div>
      </aside>
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-[58px] items-center justify-end gap-1 px-4">
          <LanguageMenu />
          <ThemeToggle />
        </header>
        <main className="flex w-full flex-1 items-start justify-center px-4 pt-4 pb-16 sm:items-center sm:pt-0">
          <div className="w-full max-w-sm">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}

// ---------------- dashboard ----------------

interface NavItem {
  to: string
  label: MessageKey
  icon: ComponentType<{ className?: string }>
  /** Only while the affiliate program is on. */
  affiliate?: boolean
  /** Only while there is a Support page (contacts or tickets). */
  support?: boolean
  /** Only while support tickets are on. */
  tickets?: boolean
  /** Only while a free token package is active. */
  freeTokens?: boolean
  /** A collapsible entry: these are its pages (and `to` is unused). */
  children?: NavItem[]
}

/** The pages themselves, with collapsible entries opened up. */
const leaves = (items: NavItem[]): NavItem[] => items.flatMap((i) => i.children ?? [i])

const NAV: { label: MessageKey; items: NavItem[] }[] = [
  {
    label: 'nav.group.overview',
    items: [
      { to: '/quickstart', label: 'nav.quickstart', icon: RocketLaunchIcon },
      { to: '/integrations', label: 'nav.integrations', icon: PuzzlePieceIcon },
      { to: '/usage', label: 'nav.usage', icon: ChartLineUpIcon },
      { to: '/free-tokens', label: 'nav.freeQuota', icon: GiftIcon, freeTokens: true },
      { to: '/packages', label: 'nav.packages', icon: PackageIcon },
    ],
  },
  {
    label: 'nav.group.build',
    items: [
      { to: '/docs', label: 'nav.apiDocs', icon: BookOpenTextIcon },
      { to: '/playground', label: 'nav.playground', icon: ChatsCircleIcon },
      { to: '/keys', label: 'nav.apiKeys', icon: KeyIcon },
      { to: '/models', label: 'nav.models', icon: CpuIcon },
    ],
  },
  {
    label: 'nav.group.account',
    items: [
      { to: '/billing', label: 'nav.billing', icon: CreditCardIcon },
      { to: '/settings', label: 'nav.account', icon: UserCircleIcon },
      { to: '/affiliate', label: 'nav.affiliate', icon: HandshakeIcon, affiliate: true },
      { to: '/support', label: 'nav.support', icon: LifebuoyIcon, support: true },
    ],
  },
]

const isActive = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`)

/** Logo shrinks to the mark when the desktop sidebar is collapsed to icons. */
function SidebarBrand() {
  const { state, isMobile } = useSidebar()
  return (
    <Link to="/quickstart" className="flex items-center">
      <Logo compact={state === 'collapsed' && !isMobile} />
    </Link>
  )
}

/** Closes the mobile sidebar sheet after navigating to another page. */
function CloseMobileSidebarOnNavigate() {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()
  useEffect(() => {
    if (isMobile) setOpenMobile(false)
  }, [pathname, isMobile, setOpenMobile])
  return null
}

function AppHeader() {
  const { me } = useAuth()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { isMobile, toggleSidebar } = useSidebar()

  const group = NAV.find((g) => leaves(g.items).some((i) => isActive(pathname, i.to)))
  const page = group && leaves(group.items).find((i) => isActive(pathname, i.to))

  return (
    // 58px + kumo-line border match Kumo's Sidebar.Header so the two bars line up.
    <header className="sticky top-0 z-10 flex h-[58px] shrink-0 items-center gap-2 border-b border-kumo-line bg-kertas/85 px-4 backdrop-blur-md">
      {isMobile && (
        <Button variant="ghost" shape="square" size="sm" icon={<ListIcon />} aria-label={t('nav.openMenu')} onClick={toggleSidebar} />
      )}
      {isMobile && <Link to="/quickstart"><Logo compact /></Link>}
      {group && page && (
        <Breadcrumbs className="ml-1 hidden min-w-0 sm:flex">
          <Breadcrumbs.Link href={group.items[0].to}>{t(group.label)}</Breadcrumbs.Link>
          <Breadcrumbs.Separator />
          <Breadcrumbs.Current>{t(page.label)}</Breadcrumbs.Current>
        </Breadcrumbs>
      )}
      <div className="ml-auto flex items-center gap-1">
        <LinkButton
          href="/billing"
          variant="outline"
          size="sm"
          icon={<WalletIcon />}
          title={t('header.balance')}
          className="mr-1 rounded-full border-kali-dalam/25 bg-kumo-base font-semibold"
        >
          <span className="font-mono">{formatBalance(me?.balance_nano ?? 0)}</span>
        </LinkButton>
        <LanguageMenu />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  )
}

export function AppLayout() {
  const { me } = useAuth()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { data: billing } = useQuery({ ...billingConfigQuery, enabled: !!me })
  // The formatters read the deployment currency from module state; set it before the pages below render.
  setCurrency(billing)
  const { data: affiliate } = useQuery({ queryKey: ['affiliate'], queryFn: () => api<{ enabled: boolean }>('/me/affiliate'), enabled: !!me, staleTime: 60_000 })
  const { data: support } = useQuery({ ...supportQuery, enabled: !!me })
  const { data: freeTokens } = useQuery({ queryKey: ['free-tokens', 'status'], queryFn: () => api<{ active: boolean }>('/me/free-tokens/status'), enabled: !!me, staleTime: 60_000 })
  const shown = (i: NavItem) =>
    (!i.affiliate || !!affiliate?.enabled) && (!i.support || !!support?.visible) && (!i.tickets || !!support?.tickets_enabled) && (!i.freeTokens || !!freeTokens?.active)
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter(shown) }))
  // Each page opens at the top; the content area, not the window, is what scrolls.
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="flex h-screen flex-col bg-kumo-recessed">
    <Announcements />
    <Sidebar.Provider defaultOpen contained className="min-h-0 flex-1 overflow-hidden bg-kumo-recessed">
      <Sidebar className="[--sidebar-bg:var(--kertas-2)]">
        <Sidebar.Header>
          <SidebarBrand />
        </Sidebar.Header>
        <Sidebar.Content>
          {groups.map((g) => (
            <Fragment key={g.label}>
              <Sidebar.Group>
                <Sidebar.GroupLabel><span className="font-mono text-[11px] uppercase tracking-[0.16em]">{t(g.label)}</span></Sidebar.GroupLabel>
                <Sidebar.Menu>
                  {g.items.map((item) =>
                    item.children ? (
                      <Sidebar.MenuItem key={item.label}>
                        <Sidebar.Collapsible defaultOpen={item.children.some((c) => isActive(pathname, c.to))}>
                          <Sidebar.CollapsibleTrigger
                            render={
                              <Sidebar.MenuButton icon={item.icon} tooltip={t(item.label)}>
                                {t(item.label)}
                                <Sidebar.MenuChevron />
                              </Sidebar.MenuButton>
                            }
                          />
                          <Sidebar.CollapsibleContent>
                            <Sidebar.MenuSub>
                              {item.children.map((c) => (
                                <Sidebar.MenuSubButton key={c.to} href={c.to} active={isActive(pathname, c.to)}>
                                  {t(c.label)}
                                </Sidebar.MenuSubButton>
                              ))}
                            </Sidebar.MenuSub>
                          </Sidebar.CollapsibleContent>
                        </Sidebar.Collapsible>
                      </Sidebar.MenuItem>
                    ) : (
                      <Sidebar.MenuButton
                        key={item.to}
                        href={item.to}
                        icon={item.icon}
                        tooltip={t(item.label)}
                        active={isActive(pathname, item.to)}
                      >
                        {t(item.label)}
                      </Sidebar.MenuButton>
                    ),
                  )}
                </Sidebar.Menu>
              </Sidebar.Group>
            </Fragment>
          ))}
        </Sidebar.Content>
        <Sidebar.Footer>
          <Sidebar.Trigger />
        </Sidebar.Footer>
      </Sidebar>

      <CloseMobileSidebarOnNavigate />
      <div key={`${billing?.currency ?? ''}:${billing?.epoch ?? 0}`} ref={scroller} className="latar-kontur flex min-w-0 flex-1 flex-col overflow-y-auto bg-kumo-recessed [background-attachment:local]">
        <AppHeader />
        {/* The playground fills the whole content area, edge to edge. */}
        <main className={`mx-auto w-full flex-1 ${pathname === '/playground' ? '' : 'max-w-6xl px-4 py-8 sm:px-6 lg:py-10'}`}>
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </Sidebar.Provider>
    </div>
  )
}
