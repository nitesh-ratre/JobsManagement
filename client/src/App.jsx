import React, { useEffect, useState } from 'react';
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  Link,
} from 'react-router-dom';
import {
  LayoutDashboard,
  Table2,
  Kanban,
  BriefcaseBusiness,
  Plus,
  Mail,
  Settings,
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import JobsTable from './components/JobsTable';
import KanbanBoard from './components/KanbanBoard';
import { Button } from './components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './components/ui/tooltip';
import { JobSheet } from './components/JobSheet';
import { EmailComposeModal } from './components/EmailComposeModal';
import { EmailSettingsDialog } from './components/EmailSettingsDialog';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { path: '/applications', label: 'Applications', icon: Table2 },
  { path: '/kanban', label: 'Board', icon: Kanban },
];

const App = () => {
  const location = useLocation();
  const currentPath = location.pathname;

  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleGlobalCreated = () => {
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.target?.isContentEditable ||
        document.querySelector('[role="dialog"]')
      ) {
        return;
      }
      e.preventDefault();
      setNewSheetOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50/60 text-foreground">
      {/* Clean Single-Row Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          {/* Left: Brand + Primary Navigation */}
          <div className="flex items-center gap-2.5 sm:gap-6 min-w-0">
            <Link
              to="/dashboard"
              aria-label="JobTrack Overview"
              className="flex items-center gap-2 shrink-0 text-foreground hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm">
                <BriefcaseBusiness className="h-4 w-4" />
              </div>
              <span className="sr-only sm:not-sr-only text-sm font-semibold tracking-tight">
                JobTrack
              </span>
            </Link>

            <nav
              className="flex items-center gap-1"
              aria-label="Primary navigation"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentPath.startsWith(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isActive
                        ? 'bg-zinc-100 text-foreground shadow-[inset_0_0_0_1px_rgba(0,0,0,0.05)]'
                        : 'text-muted-foreground hover:bg-zinc-100/70 hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="sr-only sm:not-sr-only">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Global Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Email and Gemini AI settings"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Email & AI Settings</TooltipContent>
            </Tooltip>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setComposeOpen(true)}
              aria-label="Compose email"
              title="Draft email with Gemini AI and send via Gmail"
              className="px-2 sm:px-2.5"
            >
              <Mail className="h-3.5 w-3.5 text-purple-700" />
              <span className="hidden sm:inline">Compose</span>
            </Button>

            <Button
              size="sm"
              onClick={() => setNewSheetOpen(true)}
              title="Add application (Shortcut: N)"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Application</span>
              <span className="sm:hidden">Add</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/dashboard"
              element={<Dashboard refreshKey={refreshKey} />}
            />
            <Route
              path="/applications"
              element={<JobsTable refreshKey={refreshKey} />}
            />
            <Route
              path="/kanban"
              element={<KanbanBoard refreshKey={refreshKey} />}
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </main>

      {/* Global Create Sheet */}
      <JobSheet
        open={newSheetOpen}
        onOpenChange={setNewSheetOpen}
        jobToEdit={null}
        onSuccess={handleGlobalCreated}
      />

      {/* Global Compose Email Modal */}
      <EmailComposeModal
        open={composeOpen}
        onOpenChange={setComposeOpen}
        onSent={handleGlobalCreated}
      />

      {/* Email & Gemini AI Settings */}
      <EmailSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </div>
  );
};

export default App;
