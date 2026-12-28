"use client";

import { useState, useEffect, useRef } from "react";
import { InvitationLink } from "@/components/invitation-link";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useI18n, type Locale } from "@/lib/i18n";
import {
  Menu,
  X,
  Search,
  Users,
  BarChart3,
  Sparkles,
  Calendar,
  Mic,
  Share2,
  Globe,
  User,
  LogIn,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContentInner,
  DropdownMenuItemInner,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

const navLinks = [
  { href: "/rooms", label: "Rooms", icon: Users },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/ai-recommendations", label: "AI Picks", icon: Sparkles },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/voice-commands", label: "Voice", icon: Mic },
  { href: "/share", label: "Share", icon: Share2 },
];

const localeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
};

export default function Header() {
  const header = useRef<HTMLElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchDismissal = useRef<number | undefined>(undefined);
  const [scrolled, setScrolled] = useState(false);
  const languageTrigger = useRef<HTMLButtonElement>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, supportedLocales } = useI18n();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setLangMenuOpen(false);
  }, [pathname]);

  // The menu is portalled outside the desktop controls. Dismiss it when they hide.
  useEffect(() => {
    const trigger = languageTrigger.current;
    if (!langMenuOpen || !trigger) return;
    const observer = new ResizeObserver(() => {
      if (!trigger.getClientRects().length) setLangMenuOpen(false);
    });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [langMenuOpen]);

  useEffect(() => {
    const panel = menuPanel.current;
    if (!mobileMenuOpen || !panel) return;

    // A menu that fits has no scroll range, so let the page take the wheel.
    const updateContainment = () => {
      panel.style.overscrollBehaviorY = panel.scrollHeight > panel.clientHeight ? "contain" : "auto";
    };
    const observer = new ResizeObserver(updateContainment);
    observer.observe(panel);
    if (panel.firstElementChild) observer.observe(panel.firstElementChild);
    updateContainment();
    return () => observer.disconnect();
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const toggle = menuToggle.current;
    const bar = header.current;
    if (!toggle || !bar) return;
    // Follow the actual responsive layout, including changes to the CSS breakpoint.
    let previousTop: number | undefined;
    const fitMenu = () => {
      if (!toggle.getClientRects().length) {
        setMobileMenuOpen(false);
        return;
      }
      // A preview banner can sit above the sticky header until the page scrolls.
      const top = Math.max(0, bar.getBoundingClientRect().top);
      if (top === previousTop) return;
      previousTop = top;
      bar.style.maxHeight = `calc(100dvh - ${top}px)`;
    };
    const layout = new ResizeObserver(fitMenu);
    layout.observe(toggle);
    if (bar.previousElementSibling) layout.observe(bar.previousElementSibling);
    fitMenu();
    window.addEventListener("scroll", fitMenu, { passive: true });
    window.addEventListener("resize", fitMenu);
    // WebKit can leave focus on the document after a pointer selects a language.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      setMobileMenuOpen(false);
      menuToggle.current?.focus({ preventScroll: true });
    };
    const dismissOutside = (event: Event) => {
      // Body focus can be temporary between pointerdown and click inside the menu.
      if (event.type === "focusin" && event.target === document.body) return;
      if (event.target instanceof Node && !header.current?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      layout.disconnect();
      window.removeEventListener("scroll", fitMenu);
      window.removeEventListener("resize", fitMenu);
      bar.style.removeProperty("max-height");
      document.removeEventListener("keydown", escape);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [mobileMenuOpen]);

  const isActive = (href: string) => pathname === href;

  useEffect(() => {
    return () => window.clearTimeout(searchDismissal.current);
  }, [searchOpen]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;
    setSearchOpen(false);
    setMobileMenuOpen(false);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <header
      ref={header}
      className={`sticky top-0 z-50 flex w-full flex-col transition-[background-color,box-shadow] duration-300 ${scrolled
          ? "bg-white/95 backdrop-blur-md shadow-md"
          : "bg-white border-b border-gray-100"
        }`}
    >
      <div className="container mx-auto shrink-0 px-4">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center gap-2 group relative z-50"
          >
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
              <Users className="w-6 h-6 text-white" />
            </div>
            <span className="font-display text-xl font-bold text-foreground hidden sm:block">
              VoteDine
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2 px-2 2xl:px-4 py-2 rounded-lg font-medium transition-all ${active
                      ? "bg-orange-50 text-orange-600"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden xl:flex items-center gap-3">
            {/* Search */}
            <div className="relative">
              {searchOpen ? (
                <form onSubmit={submitSearch} className="flex items-center gap-2 animate-scale-in" role="search">
                  <Input
                    type="search"
                    name="q"
                    aria-label="Search restaurants"
                    placeholder="Search restaurants..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="w-44 2xl:w-64 pl-10 pr-4 py-2 rounded-lg border-gray-200 focus:border-orange-300"
                    autoFocus
                    onFocus={() => window.clearTimeout(searchDismissal.current)}
                    onBlur={() => {
                      searchDismissal.current = window.setTimeout(() => setSearchOpen(false), 200);
                    }}
                  />
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </form>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search restaurants"
                  aria-expanded={searchOpen}
                  className="text-gray-600 hover:text-gray-900"
                >
                  <Search className="w-5 h-5" />
                </Button>
              )}
            </div>

            {/* Language Selector */}
            <DropdownMenu open={langMenuOpen} onOpenChange={setLangMenuOpen} modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={languageTrigger}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Choose language"
                  className="flex items-center gap-1 text-gray-600 hover:text-gray-900"
                >
                  <Globe className="w-4 h-4" />
                  <span className="text-sm font-medium">{locale.toUpperCase()}</span>
                  <ChevronDown className="w-3 h-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContentInner align="end" className="w-48">
                {supportedLocales.map((code) => (
                  <DropdownMenuItemInner
                    key={code}
                    onSelect={() => setLocale(code)}
                    aria-current={locale === code ? "true" : undefined}
                    className="focus:bg-orange-100 aria-[current=true]:font-semibold"
                  >
                    {localeNames[code]}
                  </DropdownMenuItemInner>
                ))}
              </DropdownMenuContentInner>
            </DropdownMenu>

            {/* Auth Buttons */}
            <InvitationLink href="/login">
              <Button
                variant="ghost"
                size="sm"
                className="text-gray-600 hover:text-gray-900"
              >
                <LogIn className="w-4 h-4 mr-2" />
                Sign In
              </Button>
            </InvitationLink>

            <Link href="/rooms">
              <Button
                size="sm"
                className="bg-primary hover:bg-primary/90 text-white font-semibold shadow-md hover:shadow-lg interactive-scale"
              >
                Create Room
              </Button>
            </Link>

            <InvitationLink href="/login" aria-label="Account">
              <Button
                variant="ghost"
                size="sm"
                className="w-10 h-10 rounded-full p-0"
              >
                <div className="w-8 h-8 bg-gradient-to-br from-gray-200 to-gray-300 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-gray-600" />
                </div>
              </Button>
            </InvitationLink>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            ref={menuToggle}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setMobileMenuOpen(!mobileMenuOpen);
            }}
            className="xl:hidden p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-lg transition-colors"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div ref={menuPanel} id="mobile-navigation" className="min-h-0 overflow-y-auto xl:hidden border-t border-gray-100 bg-white animate-slide-up">
          <div className="container mx-auto px-4 py-4">
            <form onSubmit={submitSearch} className="mb-4" role="search">
              <div className="relative">
                <Input
                  type="search"
                  name="q"
                  aria-label="Search restaurants"
                  placeholder="Search restaurants..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-lg border-gray-200"
                />
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </form>

            {/* Mobile Navigation */}
            <nav className="space-y-1 mb-4">
              {navLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all ${active
                        ? "bg-orange-50 text-orange-600"
                        : "text-gray-600 hover:bg-gray-50"
                      }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Mobile Actions */}
            <div className="space-y-2 pt-4 border-t border-gray-100">
              <InvitationLink href="/login" className="block">
                <Button
                  variant="outline"
                  className="w-full justify-center"
                  size="lg"
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign In
                </Button>
              </InvitationLink>
              <Link href="/rooms" className="block">
                <Button
                  className="w-full justify-center bg-primary hover:bg-primary/90 text-white font-semibold"
                  size="lg"
                >
                  Create Room
                </Button>
              </Link>
            </div>

            {/* Mobile Language Selector */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                <Globe className="w-4 h-4" />
                <span className="font-medium">Language</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {supportedLocales.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLocale(code)}
                    aria-pressed={locale === code}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${locale === code
                        ? "bg-orange-500 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
