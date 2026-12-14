import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  KeyRound,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { useToast } from './ui/toast';
import {
  getEmailSettings,
  saveEmailSettings,
  testGeminiConnection,
  testSmtpConnection,
} from '../api/email';

const MODEL_OPTIONS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-pro-latest',
];

export function EmailSettingsDialog({ open, onOpenChange, onSaved }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  const [status, setStatus] = useState({
    geminiConfigured: false,
    geminiKeyPreview: '',
    gmailConfigured: false,
    gmailUserMasked: '',
    gmailPasswordPreview: '',
  });

  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-3.5-flash-lite');
  const [gmailUser, setGmailUser] = useState('');
  const [gmailAppPassword, setGmailAppPassword] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderProfile, setSenderProfile] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    getEmailSettings()
      .then((data) => {
        if (!active) return;
        setStatus(data);
        setGeminiApiKey('');
        setGmailAppPassword('');
        setGeminiModel(data.geminiModel || 'gemini-3.5-flash-lite');
        setGmailUser(data.gmailUser || '');
        setSenderName(data.senderName || '');
        setSenderProfile(data.senderProfile || '');
      })
      .catch(() => {
        if (!active) return;
        toast({
          title: 'Could not load settings',
          description: 'Verify the backend server is running.',
          variant: 'destructive',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    try {
      setSaving(true);
      const updated = await saveEmailSettings({
        gemini_api_key: geminiApiKey,
        gemini_model: geminiModel,
        gmail_user: gmailUser,
        gmail_app_password: gmailAppPassword,
        sender_name: senderName,
        sender_profile: senderProfile,
      });
      setStatus(updated);
      setGeminiApiKey('');
      setGmailAppPassword('');
      toast({
        title: 'Email & AI settings saved',
        description: 'Your Gemini and Gmail SMTP configuration is ready.',
        variant: 'success',
      });
      onSaved?.(updated);
      onOpenChange(false);
    } catch (err) {
      toast({
        title: 'Could not save settings',
        description:
          err.response?.data?.error || 'Check your inputs and try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestAi = async () => {
    try {
      setTestingAi(true);
      const res = await testGeminiConnection({
        gemini_api_key: geminiApiKey || undefined,
        gemini_model: geminiModel,
      });
      toast({
        title: 'Gemini AI connected',
        description: `Verified with model ${res.model}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Gemini test failed',
        description:
          err.response?.data?.error || 'Verify your Gemini API key and model.',
        variant: 'destructive',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleTestSmtp = async () => {
    try {
      setTestingSmtp(true);
      const res = await testSmtpConnection({
        gmail_user: gmailUser || undefined,
        gmail_app_password: gmailAppPassword || undefined,
      });
      toast({
        title: 'Gmail SMTP verified',
        description: `Connected as ${res.user}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Gmail SMTP failed',
        description:
          err.response?.data?.error ||
          'Verify your Gmail address and 16-character App Password.',
        variant: 'destructive',
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="border-b bg-zinc-50/70 px-6 py-4">
          <DialogTitle>Email & Gemini AI Settings</DialogTitle>
          <DialogDescription>
            Configure your Gemini API key for iterative drafting, Gmail SMTP for direct sending, and your background profile.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSave}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {loading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Loading settings...
              </div>
            ) : (
              <>
                {/* Gemini AI Configuration */}
                <section className="space-y-3 rounded-xl border bg-zinc-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                      <span>Gemini AI Compose</span>
                    </div>
                    <Badge
                      variant={status.geminiConfigured ? 'success' : 'neutral'}
                    >
                      {status.geminiConfigured ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Key saved ({status.geminiKeyPreview})
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-3 w-3" />
                          Not configured
                        </>
                      )}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="settings-gemini-key">
                        Gemini API Key
                      </Label>
                      <Input
                        id="settings-gemini-key"
                        type="password"
                        value={geminiApiKey}
                        onChange={(e) => setGeminiApiKey(e.target.value)}
                        placeholder={
                          status.geminiConfigured
                            ? 'Enter new key to replace saved key'
                            : 'AIza...'
                        }
                        className="bg-background font-mono text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="settings-gemini-model">Model</Label>
                      <Select
                        value={geminiModel}
                        onValueChange={setGeminiModel}
                      >
                        <SelectTrigger
                          id="settings-gemini-model"
                          className="bg-background"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MODEL_OPTIONS.map((m) => (
                            <SelectItem key={m} value={m}>
                              {m}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      Powers iterative email drafting and one-click tone refinements.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleTestAi}
                      disabled={testingAi}
                      className="h-8 text-xs bg-background shrink-0"
                    >
                      {testingAi && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Test Gemini
                    </Button>
                  </div>
                </section>

                {/* Gmail SMTP Configuration */}
                <section className="space-y-3 rounded-xl border bg-zinc-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Mail className="h-3.5 w-3.5 text-primary" />
                      <span>Gmail SMTP (Direct Send)</span>
                    </div>
                    <Badge
                      variant={status.gmailConfigured ? 'success' : 'neutral'}
                    >
                      {status.gmailConfigured ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Connected ({status.gmailUserMasked})
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-3 w-3" />
                          Not configured
                        </>
                      )}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="settings-gmail-user">Gmail Address</Label>
                      <Input
                        id="settings-gmail-user"
                        type="email"
                        value={gmailUser}
                        onChange={(e) => setGmailUser(e.target.value)}
                        placeholder="you@gmail.com"
                        className="bg-background"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="settings-gmail-pass"
                        className="inline-flex items-center gap-1"
                      >
                        <KeyRound className="h-3 w-3 text-muted-foreground" />
                        Gmail App Password
                      </Label>
                      <Input
                        id="settings-gmail-pass"
                        type="password"
                        value={gmailAppPassword}
                        onChange={(e) => setGmailAppPassword(e.target.value)}
                        placeholder={
                          status.gmailPasswordPreview
                            ? 'Enter new 16-char password to replace'
                            : '16-character Google App Password'
                        }
                        className="bg-background font-mono text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="settings-sender-name">
                        Your Display Name (optional)
                      </Label>
                      <Input
                        id="settings-sender-name"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="e.g. Nitesh Ratre"
                        className="bg-background"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      Use a Google Account App Password (with 2-Step Verification enabled), not your regular Gmail password.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleTestSmtp}
                      disabled={testingSmtp}
                      className="h-8 text-xs bg-background shrink-0"
                    >
                      {testingSmtp && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Test SMTP
                    </Button>
                  </div>
                </section>

                {/* Sender Background Profile */}
                <section className="space-y-2 rounded-xl border bg-zinc-50/50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    <Label htmlFor="settings-profile">
                      Your Candidate Profile (used by Gemini when drafting)
                    </Label>
                  </div>
                  <Textarea
                    id="settings-profile"
                    rows={3}
                    value={senderProfile}
                    onChange={(e) => setSenderProfile(e.target.value)}
                    placeholder="e.g. Full-stack engineer with 3 years experience in React, TypeScript, Node.js, and PostgreSQL. Portfolio: https://..."
                    className="bg-background"
                  />
                </section>
              </>
            )}
          </div>

          <DialogFooter className="border-t bg-zinc-50/70 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || loading}>
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default EmailSettingsDialog;
