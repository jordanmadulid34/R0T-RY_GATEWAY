import React, { useState, useEffect } from 'react';
import { TabType, ThemeType } from './types';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { BoardPage } from './pages/BoardPage';
import { PresidentsPage } from './pages/PresidentsPage';
import { PartnershipsPage } from './pages/PartnershipsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { NewsPage } from './pages/NewsPage';
import { MembershipPage } from './pages/MembershipPage';
import { ContactPage } from './pages/ContactPage';
import { AnnouncementsFeedPage } from './pages/AnnouncementsFeedPage';
import { AdminDashboard } from './components/AdminDashboard';
import { LoginModal } from './components/LoginModal';
import { SearchOverlay } from './components/SearchOverlay';
import { RotaBotModal } from './components/RotaBotModal';
import { RotaryWheelSVG } from './components/RCMLogo';
import { Sparkles, ShieldAlert, Lock, ShieldCheck } from 'lucide-react';

import { ADMIN_DEMO_MEMBER, MemberProfile } from './data/rcmMemberData';
import { I18nProvider } from './i18n/I18nContext';
import { supabase } from './lib/supabase';

async function fetchUserProfile(authUser: any): Promise<MemberProfile | null> {
  if (!authUser) return null;
  try {
    let record: any = null;

    // 1. Try 'profiles' table
    try {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
        .maybeSingle();
      if (data) record = data;
    } catch (e) {
      // Ignore if table missing
    }

    // 2. Try 'RCM MEMBERS' table if not found
    if (!record) {
      try {
        const { data } = await supabase
          .from('RCM MEMBERS')
          .select('*')
          .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
          .maybeSingle();
        if (data) record = data;
      } catch (e) {
        // Ignore if table missing
      }
    }

    // 3. Try 'Members' table if not found
    if (!record) {
      try {
        const { data } = await supabase
          .from('Members')
          .select('*')
          .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
          .maybeSingle();
        if (data) record = data;
      } catch (e) {
        // Ignore if table missing
      }
    }

    const rawRole = String(
      record?.role ||
      record?.user_role ||
      record?.Role ||
      record?.UserRole ||
      record?.position ||
      record?.Position ||
      authUser.user_metadata?.role ||
      authUser.app_metadata?.role ||
      ''
    ).toLowerCase().trim();

    const isAdmin = rawRole.includes('admin') || rawRole.includes('president') || rawRole === 'admin';

    const fullName =
      record?.full_name ||
      record?.name ||
      record?.Name ||
      record?.fullName ||
      authUser.user_metadata?.full_name ||
      authUser.email?.split('@')[0] ||
      'Member';

    const initials = fullName
      .split(' ')
      .map((n: string) => n[0])
      .filter(Boolean)
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'M';

    return {
      id: record?.id || authUser.id,
      name: fullName,
      initials,
      email: authUser.email || record?.email || record?.Email || '',
      phone: record?.phone || record?.Phone || '',
      role: record?.role || record?.Role || (isAdmin ? 'admin' : 'member'),
      userRole: isAdmin ? 'admin' : 'member',
      classification: record?.classification || record?.Classification || 'Rotary Member',
      company: record?.company || record?.Company || 'Rotary Club of Makati',
      joinYear: record?.join_year || record?.joinYear || 2026,
      rotaryId: record?.rotary_id || record?.rotaryId || `RCM-${authUser.id.slice(0, 6)}`,
      status: record?.status || record?.Status || 'Active Member',
      district: 'District 3830',
    };
  } catch (err) {
    console.error('Error fetching user profile:', err);
    return null;
  }
}

function getInitialTabAndRefFromUrl(): { tab: TabType; refId: string } {
  if (typeof window === 'undefined') {
    return { tab: 'Home', refId: '' };
  }

  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const refId = params.get('appRef') || params.get('ref') || params.get('id') || '';

  let tab: TabType = 'Home';

  if (path.includes('membership') || refId) {
    tab = 'Membership';
  } else if (path.includes('about') || path.includes('board') || path.includes('presidents') || path.includes('partnerships')) {
    if (path.includes('board') || path.includes('leadership')) tab = 'Board of Directors';
    else if (path.includes('presidents')) tab = 'Roster of Presidents';
    else if (path.includes('partnerships') || path.includes('sister')) tab = 'Partnerships';
    else tab = 'About Us';
  } else if (path.includes('project')) {
    tab = 'Projects';
  } else if (path.includes('news')) {
    tab = 'News';
  } else if (path.includes('contact')) {
    tab = 'Contact Us';
  } else if (path.includes('announcement')) {
    tab = 'Announcements';
  } else if (path.includes('admin')) {
    tab = 'Admin';
  }

  return { tab, refId };
}

function AppContent() {
  const [initialUrlInfo] = useState(() => getInitialTabAndRefFromUrl());
  const [activeTab, setActiveTabState] = useState<TabType>(initialUrlInfo.tab);
  const [urlAppRef, setUrlAppRef] = useState<string>(initialUrlInfo.refId);

  const setActiveTab = (tab: TabType) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const pathMap: Record<TabType, string> = {
        'Home': '/',
        'About Us': '/about',
        'Board of Directors': '/board',
        'Roster of Presidents': '/presidents',
        'Partnerships': '/partnerships',
        'Projects': '/projects',
        'News': '/news',
        'Membership': '/membership',
        'Contact Us': '/contact',
        'Announcements': '/announcements',
        'Admin': '/admin',
      };
      const newPath = pathMap[tab] || '/';
      let search = '';
      if (tab === 'Membership' && urlAppRef) {
        search = `?appRef=${encodeURIComponent(urlAppRef)}`;
      }
      try {
        window.history.pushState({}, '', `${newPath}${search}`);
      } catch (e) {
        // Ignore iframe location pushState restrictions if any
      }
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const { tab, refId } = getInitialTabAndRefFromUrl();
      setActiveTabState(tab);
      if (refId) setUrlAppRef(refId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [theme, setTheme] = useState<ThemeType>('dark');
  const [selectedFocusAreaId, setSelectedFocusAreaId] = useState<string>('all');
  const [isSignedIn, setIsSignedIn] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<MemberProfile | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isRotaBotOpen, setIsRotaBotOpen] = useState<boolean>(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        const userObj = await fetchUserProfile(session.user);
        if (userObj) {
          setCurrentUser(userObj);
          setIsSignedIn(true);
        }
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        const userObj = await fetchUserProfile(session.user);
        if (userObj) {
          setCurrentUser(userObj);
          setIsSignedIn(true);
        }
      } else if (event === 'SIGNED_OUT') {
        setIsSignedIn(false);
        setCurrentUser(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const [announcementMarquee, setAnnouncementMarquee] = useState<string>(
    'Weekly Luncheon: Tuesdays 12:00 PM @ The Conservatory, The Manila Peninsula | Guest Speaker: Sec. Ralph Recto'
  );

  const isDark = theme === 'dark';

  // Apply dark class to document body root for global styling
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  // Keyboard shortcut '/' to trigger sitewide search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === '/' && !isInput) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLoginSuccess = (member: MemberProfile) => {
    setCurrentUser(member);
    setIsSignedIn(true);
    setIsLoginModalOpen(false);
    setActiveTab('Membership');
  };

  return (
    <div
      className={`min-h-screen min-w-[1280px] w-full overflow-x-auto flex flex-col font-sans transition-colors duration-300 ${
        isDark ? 'bg-[#0F172A] text-[#CBD5E1]' : 'bg-[#FAF8F3] text-[#243447]'
      }`}
    >
      {/* Sticky Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onSelectFocusArea={(focusId) => setSelectedFocusAreaId(focusId)}
        theme={theme}
        setTheme={setTheme}
        isSignedIn={isSignedIn}
        setIsSignedIn={setIsSignedIn}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenRotaBot={() => setIsRotaBotOpen(true)}
      />

      {/* Main Active Page View */}
      <main className="flex-grow">
        {activeTab === 'Home' && (
          <HomePage
            setActiveTab={setActiveTab}
            onSelectFocusArea={(focusId) => setSelectedFocusAreaId(focusId)}
            theme={theme}
          />
        )}

        {activeTab === 'About Us' && (
          <AboutPage setActiveTab={setActiveTab} theme={theme} />
        )}

        {activeTab === 'Board of Directors' && (
          <BoardPage setActiveTab={setActiveTab} theme={theme} />
        )}

        {activeTab === 'Roster of Presidents' && (
          <PresidentsPage setActiveTab={setActiveTab} theme={theme} />
        )}

        {activeTab === 'Partnerships' && (
          <PartnershipsPage
            setActiveTab={setActiveTab}
            onSelectFocusArea={(focusId) => setSelectedFocusAreaId(focusId)}
            theme={theme}
          />
        )}

        {activeTab === 'Projects' && (
          <ProjectsPage
            setActiveTab={setActiveTab}
            selectedFocusAreaId={selectedFocusAreaId}
            theme={theme}
          />
        )}

        {activeTab === 'News' && (
          <NewsPage
            setActiveTab={setActiveTab}
            theme={theme}
          />
        )}

        {activeTab === 'Membership' && (
          <MembershipPage
            theme={theme}
            isSignedIn={isSignedIn}
            setIsSignedIn={setIsSignedIn}
            currentUser={currentUser}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            initialRefId={urlAppRef}
          />
        )}

        {activeTab === 'Announcements' && (
          <MembershipPage
            theme={theme}
            isSignedIn={isSignedIn}
            setIsSignedIn={setIsSignedIn}
            currentUser={currentUser}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            initialRefId={urlAppRef}
          />
        )}

        {activeTab === 'Admin' && (
          isSignedIn && currentUser && (currentUser.userRole === 'admin' || currentUser.role?.toLowerCase().trim() === 'admin') ? (
            <AdminDashboard
              onNavigate={(page) => {
                if (page === 'announcements') setActiveTab('Announcements');
                else if (page === 'home') setActiveTab('Home');
                else setActiveTab(page as TabType);
              }}
              projects={[]}
              events={[]}
              news={[]}
              announcementMarquee={announcementMarquee}
              onUpdateMarquee={(txt) => setAnnouncementMarquee(txt)}
              onRefreshData={() => {}}
              currentUser={{ id: currentUser.id, name: currentUser.name, role: currentUser.role, email: currentUser.email }}
            />
          ) : (
            <div className="max-w-2xl mx-auto my-16 px-6 py-12 bg-white dark:bg-[#0A2540] border-2 border-amber-500/30 rounded-3xl text-center space-y-6 shadow-2xl">
              <div className="w-16 h-16 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center mx-auto border border-amber-500/20">
                <Lock className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <span className="bg-amber-500/10 text-amber-600 dark:text-amber-400 font-extrabold px-3 py-1 rounded-full text-xs uppercase tracking-wider">
                  Admin Security Protocol
                </span>
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  Application Logs & Admin Control Restricted
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                  Ang Application Logs, membership audit trails, at Club Secretariat control panel ay eksklusibong nakatago at maaari lamang makita ng mga verified Club Administrators.
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={() => setIsLoginModalOpen(true)}
                  className="bg-amber-500 hover:bg-amber-600 text-blue-950 font-extrabold px-6 py-3 rounded-2xl text-xs transition shadow-lg flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign In as Admin / Secretariat</span>
                </button>
                <button
                  onClick={() => setActiveTab('Home')}
                  className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold px-6 py-3 rounded-2xl text-xs transition"
                >
                  Return to Home Page
                </button>
              </div>
            </div>
          )
        )}

        {activeTab === 'Contact Us' && (
          <ContactPage theme={theme} />
        )}
      </main>

      {/* Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        isDark={isDark}
      />

      {/* Footer */}
      <Footer
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        theme={theme}
      />

      {/* Sitewide Search Overlay */}
      <SearchOverlay
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        setActiveTab={setActiveTab}
        onSelectFocusArea={(focusId) => setSelectedFocusAreaId(focusId)}
        theme={theme}
      />

      {/* RotaBot AI Assistant Modal */}
      <RotaBotModal
        isOpen={isRotaBotOpen}
        onClose={() => setIsRotaBotOpen(false)}
        isDark={isDark}
        setActiveTab={setActiveTab}
      />

      {/* Floating Bottom-Right RotaBot AI Trigger Widget */}
      <button
        type="button"
        onClick={() => setIsRotaBotOpen(true)}
        className="fixed bottom-6 right-6 z-40 bg-gradient-to-r from-[#F7A81B] to-[#D98E0E] text-[#0F172A] hover:text-[#0F172A] font-montserrat font-extrabold p-3.5 sm:px-5 sm:py-3.5 rounded-full shadow-2xl flex items-center space-x-2 border-2 border-white/40 transform hover:scale-105 transition-all cursor-pointer group"
        title="Open RotaBot AI Assistant"
      >
        <div className="w-7 h-7 rounded-full bg-[#0F172A] text-[#F7A81B] flex items-center justify-center shrink-0 group-hover:rotate-45 transition-transform p-0.5">
          <RotaryWheelSVG className="w-5 h-5" />
        </div>
        <span className="hidden sm:inline text-xs uppercase tracking-wider font-extrabold">
          RotaBot AI ✨
        </span>
      </button>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  );
}
