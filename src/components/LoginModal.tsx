import React, { useState } from 'react';
import { X, Lock, Mail, KeyRound, AlertCircle, CheckCircle2, UserPlus, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { RotaryWheelSVG } from './RCMLogo';
import { MemberProfile } from '../data/rcmMemberData';
import { supabase } from '../lib/supabase';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (member: MemberProfile) => void;
  isDark: boolean;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');

  // Sign In State
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInError, setSignInError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Sign Up State
  const [signupStep, setSignupStep] = useState<1 | 2 | 3 | 4>(1);
  const [signupEmail, setSignupEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [signupError, setSignupError] = useState('');
  const [signupInfo, setSignupInfo] = useState('');
  const [isSubmittingSignup, setIsSubmittingSignup] = useState(false);

  if (!isOpen) return null;

  // Reset errors when switching tabs
  const handleTabChange = (tab: 'signin' | 'signup') => {
    setActiveTab(tab);
    setSignInError('');
    setSignupError('');
    setSignupInfo('');
  };

  // --- 1. SIGN IN HANDLER ---
  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInEmail.trim() || !signInPassword) {
      setSignInError('Please enter both your registered email address and password.');
      return;
    }

    setIsSigningIn(true);
    setSignInError('');

    try {
      // 1. Verify credentials with Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: signInEmail.trim(),
        password: signInPassword,
      });

      if (authError || !authData.user) {
        setSignInError(authError?.message || 'Invalid email or password. Authentication failed.');
        setIsSigningIn(false);
        return;
      }

      const authUser = authData.user;

      // 2. Fetch user profile across 'profiles', 'RCM MEMBERS', and 'Members' tables
      let userProfile: any = null;

      // 2a. Try 'profiles'
      try {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
          .maybeSingle();
        if (data) userProfile = data;
      } catch (e) {
        // Table may not exist
      }

      // 2b. Try 'RCM MEMBERS'
      if (!userProfile) {
        try {
          const { data } = await supabase
            .from('RCM MEMBERS')
            .select('*')
            .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
            .maybeSingle();
          if (data) userProfile = data;
        } catch (e) {
          // Table may not exist
        }
      }

      // 2c. Try 'Members'
      if (!userProfile) {
        try {
          const { data } = await supabase
            .from('Members')
            .select('*')
            .or(`id.eq.${authUser.id},email.ilike.${authUser.email}`)
            .maybeSingle();
          if (data) userProfile = data;
        } catch (e) {
          // Table may not exist
        }
      }

      // 3. Check role across record properties or auth metadata
      const rawRole = String(
        userProfile?.role ||
        userProfile?.user_role ||
        userProfile?.Role ||
        userProfile?.UserRole ||
        userProfile?.position ||
        userProfile?.Position ||
        authUser.user_metadata?.role ||
        authUser.app_metadata?.role ||
        ''
      ).toLowerCase().trim();

      const isAdmin = rawRole.includes('admin') || rawRole.includes('president') || rawRole === 'admin';

      const fullName =
        userProfile?.full_name ||
        userProfile?.name ||
        userProfile?.Name ||
        userProfile?.fullName ||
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

      const authenticatedUser: MemberProfile = {
        id: userProfile?.id || authUser.id,
        name: fullName,
        initials,
        email: authUser.email || signInEmail.trim(),
        phone: userProfile?.phone || userProfile?.Phone || '',
        role: userProfile?.role || userProfile?.Role || (isAdmin ? 'admin' : 'member'),
        userRole: isAdmin ? 'admin' : 'member',
        classification: userProfile?.classification || userProfile?.Classification || 'Rotary Member',
        company: userProfile?.company || userProfile?.Company || 'Rotary Club of Makati',
        joinYear: userProfile?.join_year || userProfile?.joinYear || 2026,
        rotaryId: userProfile?.rotary_id || userProfile?.rotaryId || `RCM-${authUser.id.slice(0, 6)}`,
        status: userProfile?.status || userProfile?.Status || 'Active Member',
        district: 'District 3830',
      };

      onLoginSuccess(authenticatedUser);
    } catch (err: any) {
      console.error('Supabase authentication error:', err);
      setSignInError(err?.message || 'Authentication error. Please check your credentials and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  // --- 2. SIGN UP STEP 1: CHECK APPLICATION APPROVAL & SEND OTP ---
  const handleCheckApprovalAndSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = signupEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setSignupError('Please enter the email address used in your membership application.');
      return;
    }

    setIsSubmittingSignup(true);
    setSignupError('');
    setSignupInfo('');

    try {
      // Query membership_applications table
      let apps: any[] = [];
      try {
        const { data } = await supabase
          .from('membership_applications')
          .select('*')
          .ilike('email', cleanEmail);
        if (data) apps = data;
      } catch (e) {
        // Table may not exist
      }

      // Query profiles table
      let profiles: any[] = [];
      try {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .ilike('email', cleanEmail);
        if (data) profiles = data;
      } catch (e) {
        // Table may not exist
      }

      // Query RCM MEMBERS table
      let rcmMembers: any[] = [];
      try {
        const { data } = await supabase
          .from('RCM MEMBERS')
          .select('*')
          .ilike('email', cleanEmail);
        if (data) rcmMembers = data;
      } catch (e) {
        // Table may not exist
      }

      // Query Members table
      let members: any[] = [];
      try {
        const { data } = await supabase
          .from('Members')
          .select('*')
          .ilike('email', cleanEmail);
        if (data) members = data;
      } catch (e) {
        // Table may not exist
      }

      const approvedApp = apps?.find((a) => {
        const st = String(a.status || '').toLowerCase();
        return st.includes('approved') || st.includes('admitted') || st.includes('accepted');
      });

      const approvedProfile = [...profiles, ...rcmMembers, ...members]?.find((p) => {
        const st = String(p.status || p.Status || '').toLowerCase();
        const rl = String(p.role || p.Role || p.user_role || '').toLowerCase();
        return st.includes('approved') || st.includes('active') || rl === 'member' || rl === 'admin';
      });

      const matchedRecord = approvedApp || approvedProfile;

      if (!matchedRecord) {
        setSignupError(
          'Your application has not been approved yet, or this email is not on record. Please ensure you enter the exact email used on your membership application.'
        );
        setIsSubmittingSignup(false);
        return;
      }

      // Record applicant name
      const detectedName =
        matchedRecord.full_name || matchedRecord.name || matchedRecord.fullName || cleanEmail.split('@')[0];
      setApplicantName(detectedName);

      // Request OTP via Supabase Auth
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (otpError) {
        console.warn('Supabase signInWithOtp notice:', otpError);
        if (otpError.message?.toLowerCase().includes('rate limit')) {
          setSignupInfo('A verification code was recently sent. Check your email or enter the code below.');
        } else {
          setSignupError(`Unable to send verification code: ${otpError.message}`);
          setIsSubmittingSignup(false);
          return;
        }
      } else {
        setSignupInfo(`A 6-digit verification code has been sent to ${cleanEmail}. Please check your inbox.`);
      }

      setSignupStep(2);
    } catch (err: any) {
      console.error('Error verifying application approval:', err);
      setSignupError(err?.message || 'Failed to verify application status. Please try again.');
    } finally {
      setIsSubmittingSignup(false);
    }
  };

  // --- 2. SIGN UP STEP 2: VERIFY OTP ---
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      setSignupError('Please enter the 6-digit verification code received in your email.');
      return;
    }

    setIsSubmittingSignup(true);
    setSignupError('');
    setSignupInfo('');

    try {
      const cleanEmail = signupEmail.trim().toLowerCase();
      let verifyRes = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: otpCode.trim(),
        type: 'email',
      });

      if (verifyRes.error) {
        verifyRes = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: otpCode.trim(),
          type: 'signup',
        });
      }

      if (verifyRes.error || !verifyRes.data?.session) {
        setSignupError(
          verifyRes.error?.message || 'Invalid or expired verification code. Please check your email and try again.'
        );
        setIsSubmittingSignup(false);
        return;
      }

      setSignupInfo('Email verified successfully! Please set your new password below.');
      setSignupStep(3);
    } catch (err: any) {
      console.error('OTP verification error:', err);
      setSignupError(err?.message || 'Invalid verification code. Please try again.');
    } finally {
      setIsSubmittingSignup(false);
    }
  };

  // --- 2. SIGN UP STEP 3: SET PASSWORD & FINALIZE ACCOUNT ---
  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setSignupError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSignupError('Passwords do not match. Please re-enter your password.');
      return;
    }

    setIsSubmittingSignup(true);
    setSignupError('');
    setSignupInfo('');

    try {
      // Update Auth Password
      const { data: updateData, error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setSignupError(`Failed to update password: ${updateError.message}`);
        setIsSubmittingSignup(false);
        return;
      }

      const currentUser = updateData?.user || (await supabase.auth.getUser()).data.user;

      if (currentUser) {
        // Upsert Profile with role = 'member'
        await supabase.from('profiles').upsert(
          {
            id: currentUser.id,
            email: signupEmail.trim().toLowerCase(),
            full_name: applicantName || signupEmail.trim().toLowerCase().split('@')[0],
            role: 'member',
            user_role: 'member',
            status: 'Active Member',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

        const authenticatedUser: MemberProfile = {
          id: currentUser.id,
          name: applicantName || 'Rotary Member',
          initials: (applicantName || 'Member')
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2),
          email: signupEmail.trim().toLowerCase(),
          phone: '',
          role: 'member',
          userRole: 'member',
          classification: 'Rotary Member',
          company: 'Rotary Club of Makati',
          joinYear: 2026,
          rotaryId: `RCM-${currentUser.id.slice(0, 6)}`,
          status: 'Active Member',
          district: 'District 3830',
        };

        setSignupStep(4);
        setTimeout(() => {
          onLoginSuccess(authenticatedUser);
        }, 1200);
      }
    } catch (err: any) {
      console.error('Failed to set password:', err);
      setSignupError(err?.message || 'Error setting account password. Please try again.');
    } finally {
      setIsSubmittingSignup(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      {/* Modal Container */}
      <div className="relative w-full max-w-lg rounded-[18px] border border-white/10 bg-[#0F172A] text-[#CBD5E1] shadow-2xl overflow-hidden">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 bg-[#16233B] text-[#F8FAFC]">
          <div className="flex items-center space-x-3">
            <RotaryWheelSVG className="w-8 h-8 text-[#F7A81B]" />
            <div>
              <div className="flex items-center space-x-2">
                <span className="bg-[#17458F] text-[#F8FAFC] font-montserrat font-extrabold text-[10px] uppercase px-2 py-0.5 rounded-md tracking-wider">
                  Supabase Auth
                </span>
                <span className="text-[10px] font-montserrat uppercase tracking-wider text-[#CBD5E1]">
                  Rotary Club of Makati
                </span>
              </div>
              <h3 className="font-serif font-bold text-lg text-[#F8FAFC] mt-0.5">
                Membership Portal Authentication
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#F7A81B] border border-[#F7A81B]/30 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Sign In vs Sign Up */}
        <div className="grid grid-cols-2 bg-[#0A1120] border-b border-white/10">
          <button
            type="button"
            onClick={() => handleTabChange('signin')}
            className={`py-3.5 px-4 text-xs font-montserrat font-bold uppercase tracking-wider transition-all flex items-center justify-center space-x-2 cursor-pointer ${
              activeTab === 'signin'
                ? 'bg-[#0F172A] text-[#F7A81B] border-b-2 border-[#F7A81B]'
                : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Sign In</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('signup')}
            className={`py-3.5 px-4 text-xs font-montserrat font-bold uppercase tracking-wider transition-all flex items-center justify-center space-x-2 cursor-pointer ${
              activeTab === 'signup'
                ? 'bg-[#0F172A] text-[#F7A81B] border-b-2 border-[#F7A81B]'
                : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Approved Sign Up</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* TAB 1: SIGN IN FORM */}
          {activeTab === 'signin' && (
            <div className="space-y-6">
              <div className="text-xs text-[#CBD5E1] leading-relaxed">
                Sign in with your registered email and password. Access permissions (including Secretariat Admin rights) are verified directly against your Supabase profile upon sign-in.
              </div>

              <form onSubmit={handleSignInSubmit} className="space-y-4">
                {signInError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{signInError}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50 text-[#94A3B8]" />
                    <input
                      type="email"
                      value={signInEmail}
                      onChange={(e) => {
                        setSignInEmail(e.target.value);
                        setSignInError('');
                      }}
                      placeholder="Enter registered email"
                      required
                      className="w-full pl-10 pr-3 py-3 rounded-xl border border-white/10 bg-white/5 text-[#F8FAFC] text-sm font-sans focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-[#94A3B8]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50 text-[#94A3B8]" />
                    <input
                      type="password"
                      value={signInPassword}
                      onChange={(e) => {
                        setSignInPassword(e.target.value);
                        setSignInError('');
                      }}
                      placeholder="Enter password"
                      required
                      className="w-full pl-10 pr-3 py-3 rounded-xl border border-white/10 bg-white/5 text-[#F8FAFC] text-sm font-sans focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-[#94A3B8]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full font-montserrat font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer bg-[#F7A81B] hover:bg-[#D98E0E] text-[#0F172A] disabled:opacity-50"
                >
                  {isSigningIn ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
                      <span>Verifying Credentials...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>Sign In</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: SIGN UP FOR APPROVED APPLICANTS ONLY */}
          {activeTab === 'signup' && (
            <div className="space-y-6">
              {/* Progress Indicator */}
              <div className="flex items-center justify-between text-[11px] font-montserrat font-bold text-[#CBD5E1] border-b border-white/10 pb-3">
                <span className={signupStep >= 1 ? 'text-[#F7A81B]' : 'opacity-40'}>1. Email Check</span>
                <span className="opacity-30">→</span>
                <span className={signupStep >= 2 ? 'text-[#F7A81B]' : 'opacity-40'}>2. Email OTP</span>
                <span className="opacity-30">→</span>
                <span className={signupStep >= 3 ? 'text-[#F7A81B]' : 'opacity-40'}>3. Password</span>
              </div>

              {/* Status Alert Messages */}
              {signupError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{signupError}</span>
                </div>
              )}

              {signupInfo && (
                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs flex items-start space-x-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
                  <span>{signupInfo}</span>
                </div>
              )}

              {/* SIGNUP STEP 1: Application Email Verification */}
              {signupStep === 1 && (
                <form onSubmit={handleCheckApprovalAndSendOtp} className="space-y-4">
                  <div className="text-xs text-[#CBD5E1] leading-relaxed">
                    Account creation is strictly reserved for applicants whose membership applications have been <strong>Approved</strong> by the Club Secretariat.
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                      Application Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50 text-[#94A3B8]" />
                      <input
                        type="email"
                        value={signupEmail}
                        onChange={(e) => {
                          setSignupEmail(e.target.value);
                          setSignupError('');
                          setSignupInfo('');
                        }}
                        placeholder="e.g. applicant@domain.com"
                        required
                        className="w-full pl-10 pr-3 py-3 rounded-xl border border-white/10 bg-white/5 text-[#F8FAFC] text-sm font-sans focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-[#94A3B8]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingSignup}
                    className="w-full font-montserrat font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer bg-[#F7A81B] hover:bg-[#D98E0E] text-[#0F172A] disabled:opacity-50"
                  >
                    {isSubmittingSignup ? (
                      <>
                        <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
                        <span>Verifying Approval Status...</span>
                      </>
                    ) : (
                      <>
                        <span>Check Status & Send Verification Code</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* SIGNUP STEP 2: Verification Code (OTP) */}
              {signupStep === 2 && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-xs space-y-1 text-[#CBD5E1]">
                    <div><strong className="text-white">Applicant:</strong> {applicantName}</div>
                    <div><strong className="text-white">Email:</strong> {signupEmail}</div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                      6-Digit Emailed Verification Code
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value);
                        setSignupError('');
                      }}
                      placeholder="e.g. 123456"
                      required
                      className="w-full text-center tracking-[0.5em] font-mono text-lg py-3 rounded-xl border border-white/10 bg-white/5 text-[#F7A81B] font-bold focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-white/20"
                    />
                  </div>

                  <div className="flex items-center space-x-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSignupStep(1);
                        setSignupError('');
                        setSignupInfo('');
                      }}
                      className="w-1/3 py-3.5 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-montserrat font-bold uppercase tracking-wider text-[#CBD5E1] transition-all"
                    >
                      Back
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmittingSignup}
                      className="w-2/3 font-montserrat font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer bg-[#F7A81B] hover:bg-[#D98E0E] text-[#0F172A] disabled:opacity-50"
                    >
                      {isSubmittingSignup ? (
                        <>
                          <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
                          <span>Verifying OTP...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Verify Code</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* SIGNUP STEP 3: Set Password */}
              {signupStep === 3 && (
                <form onSubmit={handleSetPassword} className="space-y-4">
                  <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-xs space-y-1 text-[#CBD5E1]">
                    <div><strong className="text-white">Account Owner:</strong> {applicantName}</div>
                    <div><strong className="text-white">Role:</strong> Rotarian Member</div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                      New Password (min 6 characters)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50 text-[#94A3B8]" />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          setSignupError('');
                        }}
                        placeholder="Create password"
                        required
                        className="w-full pl-10 pr-3 py-3 rounded-xl border border-white/10 bg-white/5 text-[#F8FAFC] text-sm font-sans focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-[#94A3B8]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-montserrat font-bold uppercase tracking-wider block text-[#CBD5E1]">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50 text-[#94A3B8]" />
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setSignupError('');
                        }}
                        placeholder="Re-enter password"
                        required
                        className="w-full pl-10 pr-3 py-3 rounded-xl border border-white/10 bg-white/5 text-[#F8FAFC] text-sm font-sans focus:outline-none focus:ring-2 focus:ring-[#F7A81B] transition-all placeholder-[#94A3B8]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingSignup}
                    className="w-full font-montserrat font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer bg-[#F7A81B] hover:bg-[#D98E0E] text-[#0F172A] disabled:opacity-50"
                  >
                    {isSubmittingSignup ? (
                      <>
                        <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
                        <span>Creating Member Account...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Create Account & Complete Registration</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* SIGNUP STEP 4: Success Screen */}
              {signupStep === 4 && (
                <div className="p-6 text-center space-y-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl">
                  <Sparkles className="w-10 h-10 text-emerald-400 mx-auto animate-bounce" />
                  <div>
                    <h4 className="font-serif font-bold text-lg text-white">Account Created Successfully!</h4>
                    <p className="text-xs text-emerald-200 mt-1">
                      Welcome to Rotary Club of Makati, {applicantName}. Logging you in now...
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
