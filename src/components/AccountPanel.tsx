import { useState } from 'react'
import { AlertTriangle, Check, Cloud, Download, Github, LoaderCircle, LogOut, Mail, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { useAuth } from '../lib/auth'
import { downloadAccountExport } from '../lib/api'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'

const CLOUD_LABELS = {
  guest: 'Local guest save',
  loading: 'Loading cloud save',
  saving: 'Saving to cloud',
  synced: 'Cloud save synced',
  conflict: 'Cloud conflict needs review',
  error: 'Cloud save needs attention',
} as const

export default function AccountPanel() {
  const {
    status: authStatus,
    user,
    providers,
    authRequiredForWorld,
    devMode,
    error,
    requestMagicLink,
    signOut,
    deleteAccount,
  } = useAuth()
  const { cloud, saveCloudNow, forceSaveCloud, restoreCloudSave } = usePet()
  const [email, setEmail] = useState('')
  const [magicResult, setMagicResult] = useState<{ message: string; devLink?: string } | null>(null)
  const [busy, setBusy] = useState<'email' | 'sync' | 'force' | 'restore' | 'export' | 'signout' | 'delete' | ''>('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')

  const sendMagicLink = async () => {
    if (!email.trim()) {
      toast.error('Enter the email address you want to use for sign-in.')
      return
    }
    setBusy('email')
    try {
      const result = await requestMagicLink(email.trim(), '/settings')
      setMagicResult(result)
      toast.success(result.devMode ? 'Development sign-in link created.' : 'Check your inbox for a sign-in link.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not create a sign-in link.')
    } finally {
      setBusy('')
    }
  }

  const exportAccount = async () => {
    setBusy('export')
    try {
      const exported = await downloadAccountExport()
      const url = URL.createObjectURL(exported.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = exported.filename
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Account and cloud-save export downloaded.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Account export failed.')
    } finally {
      setBusy('')
    }
  }

  const signOutNow = async (allDevices: boolean) => {
    setBusy('signout')
    try {
      await signOut(allDevices)
      toast.success(allDevices ? 'Signed out on all devices.' : 'Signed out. Your local guest save is still intact.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not sign out.')
    } finally {
      setBusy('')
    }
  }

  const removeAccount = async () => {
    if (deleteConfirmation !== 'DELETE') return
    setBusy('delete')
    try {
      await deleteAccount()
      setConfirmDelete(false)
      setDeleteConfirmation('')
      toast.success('Account, cloud save and active sessions were deleted.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not delete the account.')
    } finally {
      setBusy('')
    }
  }

  const cloudTone = cloud.status === 'synced'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
    : cloud.status === 'conflict' || cloud.status === 'error'
      ? 'border-amber-200 bg-amber-50 text-amber-950'
      : 'border-border bg-secondary/60 text-foreground'

  return (
    <section className="card-soft overflow-hidden border-border/80" data-testid="account-panel" data-auth-status={authStatus}>
      <div className="grid gap-0 md:grid-cols-[1.05fr_.95fr]">
        <div className="p-7 md:p-8">
          <p className="kicker mb-3">Across your devices</p>
          <h2 className="font-display text-[28px] italic leading-[1.05]">Carry your companion with you.</h2>
          <p className="mt-3 max-w-[520px] text-[12px] leading-relaxed text-muted-foreground">
            Sign in with a one-time email link or GitHub. Virtual Pet never stores a password. Your account
            keeps the companion, room, memories and meadow progress available on another browser.
          </p>

          {authStatus === 'loading' && (
            <div className="mt-6 flex items-center gap-2 text-[12px] text-muted-foreground" data-testid="auth-loading">
              <LoaderCircle size={16} className="animate-spin" /> Checking account service…
            </div>
          )}

          {(authStatus === 'guest' || authStatus === 'error') && (
            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-2 block text-[11px] font-semibold">Email address</span>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="email"
                      value={email}
                      onChange={event => setEmail(event.target.value)}
                      onKeyDown={event => { if (event.key === 'Enter') void sendMagicLink() }}
                      placeholder="you@example.com"
                      autoComplete="email"
                      disabled={authStatus === 'error' || busy === 'email'}
                      className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-[12px] outline-none transition focus:border-neutral-500 disabled:opacity-55"
                      data-testid="auth-email"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendMagicLink()}
                    disabled={authStatus === 'error' || busy === 'email'}
                    className="btn-ink justify-center whitespace-nowrap disabled:opacity-55"
                    data-testid="auth-magic-link"
                  >
                    {busy === 'email' ? <LoaderCircle size={14} className="animate-spin" /> : <Mail size={14} />}
                    Email me a link
                  </button>
                </div>
              </label>

              {providers.github && (
                <button
                  type="button"
                  onClick={() => window.location.assign('/api/auth/github/start?returnTo=/settings')}
                  className="btn-ghost w-full justify-center"
                  data-testid="auth-github"
                >
                  <Github size={15} /> Continue with GitHub
                </button>
              )}

              {magicResult && (
                <div className="rounded-xl border border-border bg-secondary/55 p-3 text-[11.5px] leading-relaxed" data-testid="auth-magic-result">
                  <p className="flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />
                    <span>{magicResult.message}</span>
                  </p>
                  {magicResult.devLink && (
                    <a href={magicResult.devLink} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-foreground underline decoration-border underline-offset-4" data-testid="auth-dev-link">
                      Open local sign-in link <Upload size={12} />
                    </a>
                  )}
                  {devMode && <p className="mt-2 text-[10.5px] text-muted-foreground">Development mode returns the link here instead of sending email.</p>}
                </div>
              )}

              {authStatus === 'error' && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error || 'The account service is unavailable. Guest mode still works.'}
                </p>
              )}
            </div>
          )}

          {authStatus === 'authenticated' && user && (
            <div className="mt-6 space-y-5">
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/40 p-3.5">
                {user.avatarUrl
                  ? <img src={user.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                  : <span className="grid h-10 w-10 place-items-center rounded-full bg-primary font-display text-[16px] italic text-primary-foreground">{user.displayName.slice(0, 1).toUpperCase()}</span>}
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold" data-testid="account-email">{user.email}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted-foreground">Signed in with {user.providers.join(' + ')}</span>
                </span>
              </div>

              <div className={`rounded-xl border p-3.5 text-[11.5px] leading-relaxed ${cloudTone}`} data-testid="cloud-sync-status" data-cloud-status={cloud.status}>
                <p className="flex items-center gap-2 font-semibold">
                  {cloud.status === 'saving' || cloud.status === 'loading' ? <LoaderCircle size={14} className="animate-spin" /> : <Cloud size={14} />}
                  {CLOUD_LABELS[cloud.status]}
                  {cloud.revision > 0 && <span className="ml-auto font-normal opacity-65">v{cloud.revision}</span>}
                </p>
                <p className="mt-1 opacity-75">
                  {cloud.error || (cloud.lastSyncedAt ? `Last synced ${new Date(cloud.lastSyncedAt).toLocaleString()}` : 'The save will sync after the account finishes loading.')}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" disabled={busy === 'sync' || cloud.status === 'loading'} onClick={() => { setBusy('sync'); void saveCloudNow().finally(() => setBusy('')) }} data-testid="save-cloud-now">
                  {busy === 'sync' ? <LoaderCircle size={14} className="animate-spin" /> : <Cloud size={14} />} Save now
                </button>
                {cloud.status === 'conflict' && <button type="button" className="btn-ghost" disabled={busy === 'force'} onClick={() => { setBusy('force'); void forceSaveCloud().finally(() => setBusy('')) }} data-testid="force-cloud-save">
                  {busy === 'force' ? <LoaderCircle size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Keep this device
                </button>}
                <button type="button" className="btn-ghost" disabled={busy === 'restore'} onClick={() => { setBusy('restore'); void restoreCloudSave().finally(() => setBusy('')) }} data-testid="restore-cloud">
                  {busy === 'restore' ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Reload cloud
                </button>
                <button type="button" className="btn-ghost" disabled={busy === 'export'} onClick={() => void exportAccount()} data-testid="export-account">
                  {busy === 'export' ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />} Export account
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border/70 bg-[#f2eee6]/70 p-7 md:border-l md:border-t-0 md:p-8">
          <h3 className="flex items-center gap-2 text-[13.5px] font-semibold"><ShieldCheck size={16} /> Account and privacy</h3>
          <div className="mt-4 space-y-3 text-[11.5px] leading-relaxed text-muted-foreground">
            <p>Passwords are intentionally not stored. Email access proves account ownership; GitHub uses its own verified email and OAuth consent.</p>
            <p>Cloud saves are versioned. If two devices edit at once, the later write is rejected and a local conflict backup is preserved instead of silently overwriting progress.</p>
            <p>You can export or permanently delete the account and its cloud save without contacting support.</p>
            {authRequiredForWorld && <p className="rounded-lg border border-border bg-card/80 p-2.5">This deployment requires an account to join the shared meadow. Guest browsing of Home remains available.</p>}
          </div>

          {authStatus === 'authenticated' && (
            <div className="mt-6 space-y-2.5">
              <button type="button" className="btn-ghost w-full justify-center" disabled={busy === 'signout'} onClick={() => void signOutNow(false)} data-testid="sign-out">
                {busy === 'signout' ? <LoaderCircle size={14} className="animate-spin" /> : <LogOut size={14} />} Sign out
              </button>
              <button type="button" className="btn-ghost w-full justify-center" disabled={busy === 'signout'} onClick={() => void signOutNow(true)} data-testid="sign-out-all">
                <ShieldCheck size={14} /> Sign out all devices
              </button>
              <button type="button" className="btn-ghost w-full justify-center text-red-700" onClick={() => setConfirmDelete(true)} data-testid="delete-account">
                <Trash2 size={14} /> Delete account
              </button>
            </div>
          )}
        </div>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">Delete this account?</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
              This permanently deletes the account, cloud save, linked sign-in methods and every active session. This cannot be undone. Export your data first if needed.
            </DialogDescription>
          </DialogHeader>
          <label className="mt-4 block text-[11.5px] font-semibold">
            Type DELETE to confirm
            <input value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-[12px] outline-none focus:border-neutral-500" data-testid="delete-account-confirmation" />
          </label>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="btn-ghost" onClick={() => { setConfirmDelete(false); setDeleteConfirmation('') }}>Keep account</button>
            <button className="btn-ink bg-red-700 text-white disabled:opacity-45" disabled={deleteConfirmation !== 'DELETE' || busy === 'delete'} onClick={() => void removeAccount()} data-testid="confirm-delete-account">
              {busy === 'delete' ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete permanently
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
