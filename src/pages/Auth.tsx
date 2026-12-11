import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, User, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import logoImage from '@/assets/logo-plenya.png';

const translateLoginError = (msg: string, t: (key: string) => string): string => {
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login') || lower.includes('invalid credentials')) return t('auth.error_invalid_credentials');
  if (lower.includes('email not confirmed') || lower.includes('not confirmed')) return t('auth.error_email_not_confirmed');
  if (lower.includes('rate limit') || lower.includes('too many')) return t('auth.error_rate_limit');
  return t('auth.error_check_credentials');
};

const translateSignupError = (msg: string, t: (key: string) => string): string => {
  const lower = msg.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already been registered') || lower.includes('user already')) return t('auth.error_user_exists');
  if (lower.includes('password') && (lower.includes('weak') || lower.includes('at least') || lower.includes('characters'))) return t('auth.error_weak_password');
  if (lower.includes('rate limit') || lower.includes('too many')) return t('auth.error_rate_limit');
  return t('auth.error_try_again');
};

const Auth: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signIn, signUp, user } = useAuth();
  const { toast } = useToast();

  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  useEffect(() => {
    if (user) navigate('/');
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await signIn(email, password);
      if (error) throw error;
      toast({ title: t('auth.login_success'), description: t('auth.login_success_desc') });
      navigate('/');
    } catch (error: any) {
      toast({ title: t('auth.error_login'), description: translateLoginError(error.message || '', t), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !fullName) return;
    if (!acceptedTerms) {
      toast({ title: t('auth.error'), description: t('auth.must_accept_terms'), variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const { error } = await signUp(email, password, fullName);
      if (error) throw error;
      toast({ title: t('auth.signup_success', { name: fullName }), description: t('auth.signup_success_desc') });
    } catch (error: any) {
      toast({ title: t('auth.error_signup'), description: translateSignupError(error.message || '', t), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
        redirectTo: `${window.location.origin}/reset-password`
      });
      if (error) throw error;
      toast({ title: t('auth.email_sent'), description: t('auth.email_sent_desc') });
      setShowForgotPassword(false);
      setForgotEmail('');
    } catch (error: any) {
      toast({ title: t('auth.error'), description: error.message || t('auth.error_send_email'), variant: 'destructive' });
    } finally {
      setForgotLoading(false);
    }
  };

  if (showForgotPassword) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <motion.div className="w-full max-w-sm" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="text-center mb-8">
            <motion.img src={logoImage} alt="Plenya Logo" className="w-28 h-28 mx-auto mb-2 object-contain" animate={{ scale: [1, 1.02, 1] }} transition={{ duration: 3, repeat: Infinity }} />
            <h1 className="text-2xl font-bold text-foreground mb-1">{t('auth.forgot_password_title')}</h1>
            <p className="text-muted-foreground">{t('auth.forgot_password_subtitle')}</p>
          </div>
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input type="email" placeholder={t('auth.email')} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} className="pl-10 h-12" required />
            </div>
            <Button type="submit" className="w-full h-12 text-lg font-semibold phase-gradient text-white" disabled={forgotLoading}>
              {forgotLoading ? t('auth.sending') : t('auth.send_link')}
            </Button>
            <button type="button" onClick={() => setShowForgotPassword(false)} className="w-full flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-4 h-4" /> {t('auth.back_to_login')}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <motion.div className="w-full max-w-sm" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <div className="text-center mb-8">
          <motion.img src={logoImage} alt="Plenya Logo" className="w-28 h-28 mx-auto mb-2 object-contain" animate={{ scale: [1, 1.02, 1] }} transition={{ duration: 3, repeat: Infinity }} />
          <h1 className="text-3xl font-bold text-foreground mb-1">{t('auth.plenya')}</h1>
          <p className="text-muted-foreground">{t('auth.tagline')}</p>
        </div>

        <div className="flex mb-6 bg-secondary/50 rounded-full p-1">
          <button onClick={() => setIsLogin(true)} className={`flex-1 py-2 rounded-full text-sm font-medium transition-all ${isLogin ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}>
            {t('auth.login')}
          </button>
          <button onClick={() => setIsLogin(false)} className={`flex-1 py-2 rounded-full text-sm font-medium transition-all ${!isLogin ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}>
            {t('auth.signup')}
          </button>
        </div>

        <AnimatePresence mode="wait">
          {isLogin ? (
            <motion.form key="login" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} onSubmit={handleLogin} className="space-y-4">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type="email" placeholder={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12" required />
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type={showPassword ? 'text' : 'password'} placeholder={t('auth.password')} value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10 pr-10 h-12" required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <Button type="submit" className="w-full h-12 text-lg font-semibold phase-gradient text-white" disabled={loading}>
                {loading ? t('auth.signing_in') : t('auth.login')}
              </Button>
              <button type="button" onClick={() => setShowForgotPassword(true)} className="w-full text-sm text-primary hover:underline">
                {t('auth.forgot_password')}
              </button>
            </motion.form>
          ) : (
            <motion.form key="signup" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} onSubmit={handleSignup} className="space-y-4">
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type="text" placeholder={t('auth.full_name')} value={fullName} onChange={(e) => setFullName(e.target.value)} className="pl-10 h-12" required />
              </div>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type="email" placeholder={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12" required />
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type={showPassword ? 'text' : 'password'} placeholder={t('auth.password_min')} value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10 pr-10 h-12" minLength={6} required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              <div className="flex items-start gap-3 py-1">
                <Checkbox
                  id="terms"
                  checked={acceptedTerms}
                  onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
                  className="mt-0.5"
                />
                <label htmlFor="terms" className="text-xs leading-relaxed text-muted-foreground cursor-pointer">
                  {t('auth.accept_terms')}{' '}
                  <Link to="/termos" target="_blank" className="text-primary underline hover:text-primary/80">
                    {t('auth.terms_link')}
                  </Link>{' '}
                  {t('auth.and')}{' '}
                  <Link to="/privacidade" target="_blank" className="text-primary underline hover:text-primary/80">
                    {t('auth.privacy_link')}
                  </Link>.
                </label>
              </div>

              <Button type="submit" className="w-full h-12 text-lg font-semibold phase-gradient text-white" disabled={loading || !acceptedTerms}>
                {loading ? t('auth.creating_account') : t('auth.signup')}
              </Button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export default Auth;