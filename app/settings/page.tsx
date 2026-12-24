"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  SurveyFolder,
  AuditLogEntry,
  AdminUserRecord,
  fetchFolders,
  fetchKpiManualOverrides,
  saveKpiManualOverrides,
  KpiManualOverrides,
  recordAuditLog,
  fetchAuditLogs as fetchServiceAuditLogs,
  deleteAuditLogs,
  clearAllAuditLogs,
  fetchAdminRoster,
  registerAdminInRoster,
  updateAdminDetailsInRoster,
  deleteAdminFromRoster,
  subscribeToAdmins,
} from "@/lib/firestoreService";
import {
  getLayoutEditorEnabled,
  setLayoutEditorEnabled,
  getDashboardEditorEnabled,
  setDashboardEditorEnabled,
} from "@/lib/dashboardLayout";
import {
  CZ_AGENT_IDS,
  saveHiddenCZentrixAgents,
  subscribeHiddenCZentrixAgents,
} from "@/lib/czentrixAgentVisibility";
import { syncSnapshotToFirestoreIfNewer } from "@/lib/snapshotSync";
import {
  Users,
  ShieldCheck,
  Crown,
  Save,
  Check,
  RefreshCw,
  Trash2,
  Edit3,
  Pencil,
  Camera,
  UserPlus,
  Mail,
  UserCheck,
  History,
  X,
  FileSpreadsheet,
  Search,
  LogIn,
  Sliders,
  Palette,
  Sparkles,
  PieChart,
  Plus,
  Bell,
  Clock,
  Wrench,
  ExternalLink,
  PhoneCall,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowRight,
  Power,
  CheckSquare,
  Square,
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Globe,
} from "lucide-react";

function formatDateTime(timestamp: number | string | undefined): string {
  if (!timestamp) return "Never";
  const d = new Date(timestamp);
  const datePart = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timePart = d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  return `${datePart} at ${timePart}`;
}

export interface SyncSlotItem {
  id: number;
  label: string;
  time: string;
  active: boolean;
}

type SettingsSection =
  | "telephony_sync"
  | "czentrix_agents"
  | "charts_edit"
  | "access"
  | "logs"
  | "session"
  | "maintenance"
  | "roster";

export default function SettingsPage() {
  const { user, updateAdminName, isMasterAdmin } = useAuth();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [activeSection, setActiveSection] = useState<SettingsSection>("charts_edit");

  const masterAdminOnlySections: SettingsSection[] = [];

  useEffect(() => {
    // All 7 settings sections are now accessible to all authenticated Admins
  }, [mounted, isMasterAdmin, activeSection]);

  // Chart & Graph Edit Mode Toggle States (Dashboard KPI + Campaign)
  const [isLayoutEditorActive, setIsLayoutEditorActive] = useState<boolean>(false);
  const [isDashboardEditorActive, setIsDashboardEditorActive] = useState<boolean>(false);

  useEffect(() => {
    setIsDashboardEditorActive(getDashboardEditorEnabled());
  }, []);

  // C-Zentrix Agent ID Visibility State
  const [hiddenCzAgents, setHiddenCzAgents] = useState<string[]>([]);

  useEffect(() => {
    return subscribeHiddenCZentrixAgents(setHiddenCzAgents);
  }, []);

  const handleToggleCzAgentVisibility = async (agentId: string) => {
    const isCurrentlyHidden = hiddenCzAgents.includes(agentId);
    const nextHidden = isCurrentlyHidden
      ? hiddenCzAgents.filter((id) => id !== agentId)
      : [...hiddenCzAgents, agentId];
    setHiddenCzAgents(nextHidden);
    await saveHiddenCZentrixAgents(nextHidden);
    toast.success(
      isCurrentlyHidden
        ? `Agent #${agentId} is now visible on C-Zentrix.`
        : `Agent #${agentId} and its data are now hidden from C-Zentrix.`
    );
  };

  // Telephony & Auto-Sync Schedule State (4 slots, default unset)
  const [syncSlots, setSyncSlots] = useState<SyncSlotItem[]>([
    { id: 1, label: "Slot 1 (Morning)", time: "", active: false },
    { id: 2, label: "Slot 2 (Mid-Day)", time: "", active: false },
    { id: 3, label: "Slot 3 (Evening)", time: "", active: false },
    { id: 4, label: "Slot 4 (Night Cutoff)", time: "", active: false },
  ]);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [lastSyncFormatted, setLastSyncFormatted] = useState<string>("8 Nov 2026, 3:23 PM");
  const [abandonedAlertThreshold, setAbandonedAlertThreshold] = useState<number>(88);
  const [connectEfficiencyThreshold, setConnectEfficiencyThreshold] = useState<number>(25);

  // Master Platform Sync State
  const [isMasterSyncing, setIsMasterSyncing] = useState(false);

  // C-Zentrix Cloud Credentials (Never saved to localStorage or Firestore)
  const [czId, setCzId] = useState("");
  const [czPassword, setCzPassword] = useState("");
  const [showCzPassword, setShowCzPassword] = useState(false);
  const [isVerifyingCz, setIsVerifyingCz] = useState(false);
  const [czAuthError, setCzAuthError] = useState("");
  const [czConfigured, setCzConfigured] = useState(false);
  const [czConfiguredUser, setCzConfiguredUser] = useState("");

  // Dhwani CRM Cloud Credentials (Saved securely to .env.local on server)
  const [dhwaniId, setDhwaniId] = useState("");
  const [dhwaniPassword, setDhwaniPassword] = useState("");
  const [showDhwaniPassword, setShowDhwaniPassword] = useState(false);
  const [isVerifyingDhwani, setIsVerifyingDhwani] = useState(false);
  const [dhwaniAuthError, setDhwaniAuthError] = useState("");
  const [dhwaniConfigured, setDhwaniConfigured] = useState(false);
  const [dhwaniConfiguredUser, setDhwaniConfiguredUser] = useState("");

  // Admin Roster State
  const [adminRoster, setAdminRoster] = useState<AdminUserRecord[]>([]);
  const [adminToDelete, setAdminToDelete] = useState<AdminUserRecord | null>(null);
  const [isDeletingAdmin, setIsDeletingAdmin] = useState(false);

  // Edit Admin Name State
  const [isEditingName, setIsEditingName] = useState(false);
  const [newNameInput, setNewNameInput] = useState("");

  // Edit Admin Modal State (EKMS 3.0 Manage Team inspired)
  const [editingAdmin, setEditingAdmin] = useState<AdminUserRecord | null>(null);
  const [editAdminName, setEditAdminName] = useState("");
  const [editAdminEmail, setEditAdminEmail] = useState("");
  const [editAdminId, setEditAdminId] = useState("");
  const [editAdminRole, setEditAdminRole] = useState<"Admin" | "Master Admin">("Admin");
  const [editAdminPhotoURL, setEditAdminPhotoURL] = useState("");
  const [editAdminPassword, setEditAdminPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);

  // Add Admin Modal State
  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [newAdminRole, setNewAdminRole] = useState<"Administrator" | "Master Admin" | "Admin">("Administrator");
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logSearchQuery, setLogSearchQuery] = useState("");
  const [logActionFilter, setLogActionFilter] = useState<string>("ALL");
  const [logAdminFilter, setLogAdminFilter] = useState<string>("ALL");

  // Audit Log Selection & Deletion State
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
  const [confirmDeleteLogsModal, setConfirmDeleteLogsModal] = useState<{
    open: boolean;
    type: "selected" | "all";
    count: number;
  }>({ open: false, type: "selected", count: 0 });
  const [isDeletingLogs, setIsDeletingLogs] = useState(false);

  // Page Access Control State (Global + Per-User)
  const [selectedAccessUserEmail, setSelectedAccessUserEmail] = useState<string>("global");
  const [userPageAccess, setUserPageAccess] = useState<Record<string, Record<string, boolean>>>({});
  const [pageAccess, setPageAccess] = useState<Record<string, boolean>>({
    dashboard: true,
    admin_dashboard: true,
    dhwani_crm: true,
    czentrix: true,
    crm_czentrix: true,
    survey_data: true,
    upload: true,
    agents_hub: true,
    data_privacy: true,
  });

  // Session Timeout State
  const [sessionTimeout, setSessionTimeout] = useState<string>("30m");

  // Global Maintenance Mode State
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);

  const loadData = async () => {
    try {
      const [roster, logs] = await Promise.all([
        fetchAdminRoster(),
        fetchServiceAuditLogs(),
      ]);

      setAdminRoster(roster);
      setAuditLogs(logs);
    } catch (err) {
      console.error("Error loading settings data:", err);
    }
  };

  const loadSyncSchedule = async () => {
    try {
      const res = await fetch("/api/czentrix/sync");
      const json = await res.json();
      if (Array.isArray(json?.schedule) && json.schedule.length > 0) {
        setSyncSlots(
          json.schedule.slice(0, 4).map((s: any, idx: number) => {
            if (typeof s === "string") {
              const t = s.trim();
              return {
                id: idx + 1,
                label: `Slot ${idx + 1}`,
                time: t,
                active: Boolean(t && t !== "00:00" && t.includes(":")),
              };
            }
            return {
              id: s.id || idx + 1,
              label: s.label || `Slot ${idx + 1}`,
              time: typeof s.time === "string" ? s.time.trim() : "",
              active: Boolean(s.active && s.time && s.time.trim().includes(":")),
            };
          })
        );
      }
      if (json?.data?.sync_time) {
        const dt = new Date(json.data.sync_time);
        if (!isNaN(dt.getTime())) {
          const formatted = `${dt.getDate()} ${dt.toLocaleString("en-US", { month: "short" })} ${dt.getFullYear()}, ${dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
          setLastSyncFormatted(formatted);
          if (typeof window !== "undefined") {
            localStorage.setItem("czentrix_last_synced_time", json.data.sync_time);
            window.dispatchEvent(new CustomEvent("ekms_czentrix_data_updated", { detail: json.data }));
          }
        }
      }
    } catch {}
  };

  const loadCzCredentialStatus = async () => {
    try {
      const res = await fetch("/api/czentrix/credentials");
      const data = await res.json();
      if (data.configured) {
        setCzConfigured(true);
        setCzConfiguredUser(data.username || "Configured");
      } else {
        setCzConfigured(false);
        setCzConfiguredUser("");
      }
    } catch {}
  };

  const loadDhwaniCredentialStatus = async () => {
    try {
      const res = await fetch("/api/dhwani-crm/credentials");
      const data = await res.json();
      if (data.configured) {
        setDhwaniConfigured(true);
        setDhwaniConfiguredUser(data.username || "Configured");
      } else {
        setDhwaniConfigured(false);
        setDhwaniConfiguredUser("");
      }
    } catch {}
  };

  useEffect(() => {
    setMounted(true);
    setIsLayoutEditorActive(getLayoutEditorEnabled());
    loadData();
    loadSyncSchedule();
    loadCzCredentialStatus();
    loadDhwaniCredentialStatus();

    // Hydrate local preferences
    try {
      const savedAccess = localStorage.getItem("ekms_page_access_control");
      if (savedAccess) setPageAccess(JSON.parse(savedAccess));

      const savedUserAccess = localStorage.getItem("ekms_user_page_access");
      if (savedUserAccess) setUserPageAccess(JSON.parse(savedUserAccess));

      const savedTimeout = localStorage.getItem("ekms_session_timeout");
      if (savedTimeout) setSessionTimeout(savedTimeout);

      const savedMaint = localStorage.getItem("ekms_maintenance_mode");
      if (savedMaint) setMaintenanceMode(savedMaint === "true");

      const savedAbandoned = localStorage.getItem("ekms_abandoned_threshold");
      if (savedAbandoned) setAbandonedAlertThreshold(Number(savedAbandoned) || 88);

      const savedConnect = localStorage.getItem("ekms_connect_threshold");
      if (savedConnect) setConnectEfficiencyThreshold(Number(savedConnect) || 25);
    } catch {}

    const handleEditorToggleEvent = (e: any) => {
      if (typeof e.detail === "boolean") {
        setIsLayoutEditorActive(e.detail);
      }
    };
    window.addEventListener("ekms_layout_editor_toggle_updated", handleEditorToggleEvent);

    // Auto-sync real-time when any user is added/updated in Firebase
    const unsubscribeAdmins = subscribeToAdmins((updatedRoster) => {
      setAdminRoster(updatedRoster);
    });

    const handleRosterUpdatedEvent = (e: any) => {
      if (Array.isArray(e.detail)) {
        setAdminRoster(e.detail);
      }
    };
    window.addEventListener("ekms_admin_roster_updated", handleRosterUpdatedEvent);

    return () => {
      unsubscribeAdmins();
      window.removeEventListener("ekms_admin_roster_updated", handleRosterUpdatedEvent);
      window.removeEventListener("ekms_layout_editor_toggle_updated", handleEditorToggleEvent);
    };
  }, []);

  // Toggle Campaign Edit Mode (Enables editing all campaign KPIs & charts)
  const handleToggleLayoutEditor = () => {
    const nextVal = !isLayoutEditorActive;
    setIsLayoutEditorActive(nextVal);
    setLayoutEditorEnabled(nextVal);

    recordAuditLog({
      action: "UPDATE_LAYOUT_EDITOR",
      target: "Campaign Page & Dashboard Campaigns",
      performedBy: user?.email || "Admin",
      details: `Campaign Edit Mode set to ${nextVal ? "ENABLED" : "DISABLED"}`,
    }).catch(() => {});

    if (nextVal) {
      toast.success("Campaign Edit Mode ENABLED! You can now edit all campaign KPIs & charts.");
    } else {
      toast.success("Campaign Edit Mode DISABLED.");
    }
  };

  // Toggle Dashboard KPI Edit Mode (Enables editing main Dashboard 9 KPIs)
  const handleToggleDashboardEditor = () => {
    const nextVal = !isDashboardEditorActive;
    setIsDashboardEditorActive(nextVal);
    setDashboardEditorEnabled(nextVal);

    recordAuditLog({
      action: "UPDATE_DASHBOARD_KPI_EDITOR",
      target: "Main Dashboard KPIs",
      performedBy: user?.email || "Admin",
      details: `Dashboard KPI Edit Mode set to ${nextVal ? "ENABLED" : "DISABLED"}`,
    }).catch(() => {});

    if (nextVal) {
      toast.success("Dashboard KPI Edit Mode ENABLED! You can now edit main Dashboard KPIs.");
    } else {
      toast.success("Dashboard KPI Edit Mode DISABLED.");
    }
  };

  // Auto-Sync Slot Handlers: Update Time, Inactivate / Activate, Erase Time
  const handleSlotTimeChange = (index: number, newTime: string) => {
    setSyncSlots((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        time: newTime,
        active: Boolean(newTime && newTime.trim() !== ""),
      };
      return copy;
    });
  };

  const handleToggleSlotActive = (index: number) => {
    setSyncSlots((prev) => {
      const copy = [...prev];
      const current = copy[index];
      if (!current.time && !current.active) {
        toast.error("Please enter a time before activating this slot.");
        return prev;
      }
      copy[index] = { ...current, active: !current.active };
      return copy;
    });
  };

  const handleEraseSlotTime = (index: number) => {
    setSyncSlots((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], time: "", active: false };
      return copy;
    });
    toast.success(`Cleared ${syncSlots[index]?.label || "slot"}. Click Save to apply.`);
  };

  // Save 4-box Daily Auto-Sync Schedule
  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await fetch("/api/czentrix/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_schedule", slots: syncSlots }),
      });
      const data = await res.json();
      if (data.success) {
        const activeCount = syncSlots.filter((s) => s.active && s.time).length;
        toast.success(
          activeCount > 0
            ? `Daily sync schedule saved! ${activeCount} slot(s) active.`
            : "Schedule saved. All auto-sync slots are currently inactive."
        );
        await recordAuditLog({
          action: "UPDATE_SETTINGS",
          target: "Telephony Sync Schedule",
          performedBy: user?.email || "Admin",
          details: `Updated daily auto-sync slots: ${syncSlots
            .map((s) => `${s.label}: ${s.time || "Unset"} (${s.active ? "Active" : "Inactive"})`)
            .join("; ")}`,
        });
      } else {
        toast.error(data.error || "Failed to update schedule");
      }
    } catch (err: any) {
      toast.error("Error saving schedule: " + err.message);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSaveTelephonyRules = async () => {
    try {
      localStorage.setItem("ekms_abandoned_threshold", String(abandonedAlertThreshold));
      localStorage.setItem("ekms_connect_threshold", String(connectEfficiencyThreshold));
      await handleSaveSchedule();
      toast.success("Telephony sync schedule and thresholds saved successfully!");
    } catch {
      toast.error("Failed to save telephony rules");
    }
  };

  const handleRunMasterSync = async () => {
    setIsMasterSyncing(true);
    toast.info("Starting Master Platform Synchronization (C-Zentrix + Dhwani CRM + Correlated Intelligence from 1 September 2026)...");
    try {
      const res = await fetch("/api/master-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from_date: "2026-09-01" }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Master Synchronization Completed Successfully!");
        setLastSyncFormatted(new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }));
        Promise.all([
          fetch(`/api/czentrix/sync?t=${Date.now()}`, { cache: "no-store" })
            .then((r) => r.json())
            .then((d) => d?.data && syncSnapshotToFirestoreIfNewer("ekms_czentrix_latest", d.data))
            .catch(() => {}),
          fetch(`/api/dhwani-crm/sync?t=${Date.now()}`, { cache: "no-store" })
            .then((r) => r.json())
            .then((d) => d?.data && syncSnapshotToFirestoreIfNewer("ekms_dhwani_crm_latest", d.data))
            .catch(() => {}),
        ]).catch(() => {});
      } else {
        toast.error(json.message || "Master Sync encountered an error");
      }
    } catch (err: any) {
      toast.error("Failed to run Master Sync: " + err.message);
    } finally {
      setIsMasterSyncing(false);
    }
  };

  // Handle C-Zentrix Cloud Credentials Update (Directly updates .env.local, vanishes from UI immediately, zero Firebase/LocalStorage)
  const handleUpdateCzCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setCzAuthError("");

    if (!czId.trim() || !czPassword.trim()) {
      setCzAuthError("Please enter both C-Zentrix ID and Password.");
      return;
    }

    setIsVerifyingCz(true);
    try {
      const res = await fetch("/api/czentrix/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: czId.trim(), password: czPassword.trim() }),
      });
      const data = await res.json();

      if (data.success) {
        toast.success("C-Zentrix credentials verified and securely saved to environment!");
        setCzConfigured(true);
        setCzConfiguredUser(data.username || "Configured");
        setCzAuthError("");
        // Immediately vanish credentials from input fields and state memory
        setCzId("");
        setCzPassword("");
        setShowCzPassword(false);
        await recordAuditLog({
          action: "UPDATE_SETTINGS",
          target: "Telephony Credentials",
          performedBy: user?.email || "Admin",
          details: `Updated and verified C-Zentrix Cloud Dialer credentials for user: ${data.username || "operator"}.`,
        });
      } else {
        const errorMsg = data.error || "Authentication failed: Invalid C-Zentrix ID or Password.";
        setCzAuthError(errorMsg);
        toast.error(errorMsg);
      }
    } catch (err: any) {
      const errorMsg = "Verification request failed: " + (err.message || "Network error");
      setCzAuthError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsVerifyingCz(false);
    }
  };

  // Handle Dhwani CRM Cloud Credentials Update (Directly updates .env.local, vanishes from UI immediately)
  const handleUpdateDhwaniCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setDhwaniAuthError("");

    if (!dhwaniId.trim() || !dhwaniPassword.trim()) {
      setDhwaniAuthError("Please enter both Dhwani CRM Admin ID / Email and Password.");
      return;
    }

    setIsVerifyingDhwani(true);
    try {
      const res = await fetch("/api/dhwani-crm/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: dhwaniId.trim(), password: dhwaniPassword.trim() }),
      });
      const data = await res.json();

      if (data.success) {
        toast.success("Dhwani CRM credentials verified and securely saved to environment!");
        setDhwaniConfigured(true);
        setDhwaniConfiguredUser(data.username || "Active");
        setDhwaniId("");
        setDhwaniPassword("");
        setShowDhwaniPassword(false);
        setDhwaniAuthError("");

        await recordAuditLog({
          action: "UPDATE_SETTINGS",
          target: "Dhwani CRM Credentials",
          performedBy: user?.email || "Admin",
          details: `Updated and verified Dhwani CRM credentials for user: ${data.username || "admin"}.`,
        });
      } else {
        const errorMsg = data.error || data.details || "Authentication failed: Invalid Dhwani CRM ID or Password.";
        setDhwaniAuthError(errorMsg);
        toast.error(errorMsg);
      }
    } catch (err: any) {
      const errorMsg = "Verification request failed: " + (err.message || "Network error");
      setDhwaniAuthError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsVerifyingDhwani(false);
    }
  };

  // Admin Name Update
  const handleSaveAdminName = async () => {
    if (!newNameInput.trim()) return;
    try {
      await updateAdminName(newNameInput.trim());
      setAdminRoster((prev) =>
        prev.map((a) =>
          a.email.toLowerCase() === user?.email?.toLowerCase()
            ? { ...a, name: newNameInput.trim() }
            : a
        )
      );
      setIsEditingName(false);
      toast.success("Display name updated!");
    } catch {
      toast.error("Failed to update name");
    }
  };

  // Open Edit Admin Details Modal
  const handleOpenEditAdminModal = (admin: AdminUserRecord) => {
    setEditingAdmin(admin);
    setEditAdminName(admin.name || "");
    setEditAdminEmail(admin.email || "");
    setEditAdminId(admin.adminId || admin.email.split("@")[0] || "");
    setEditAdminRole(admin.role === "Master Admin" || admin.role === "Administrator" ? "Master Admin" : "Admin");
    setEditAdminPhotoURL(admin.photoURL || "");
    setEditAdminPassword("");
    setShowEditPassword(false);
  };

  // Profile Photo Upload (Convert image to Data URL)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Profile photo size should be under 2MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEditAdminPhotoURL(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Save Admin Details & Password
  const handleSaveAdminDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    if (!editAdminEmail.trim() || !editAdminName.trim()) {
      toast.error("Name and Email are required.");
      return;
    }

    setIsSavingAdmin(true);
    try {
      await updateAdminDetailsInRoster({
        originalEmail: editingAdmin.email,
        email: editAdminEmail.trim(),
        name: editAdminName.trim(),
        role: editAdminRole,
        adminId: editAdminId.trim(),
        photoURL: editAdminPhotoURL,
        password: editAdminPassword.trim() || undefined,
      });

      await recordAuditLog({
        action: "UPDATE_ADMIN",
        performedBy: user?.email || "Admin",
        target: editAdminEmail.trim(),
        details: `Updated details for admin ${editAdminName.trim()} (${editAdminEmail.trim()}) [Role: ${editAdminRole}]${editAdminPassword.trim() ? " including new password" : ""}`,
      });

      // Clear password state so it vanishes immediately from website state
      setEditAdminPassword("");
      setShowEditPassword(false);

      const updated = await fetchAdminRoster();
      setAdminRoster(updated);
      setEditingAdmin(null);
      toast.success(`Admin ${editAdminName.trim()} updated successfully!`);
    } catch (err: any) {
      toast.error("Failed to update admin: " + err.message);
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const formatLastActive = (timestamp?: number): string => {
    if (!timestamp) return "Just now";
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 120) return "Just now";
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    return `${months}mo ago`;
  };

  const formatAdminDate = (timestamp?: number): string => {
    if (!timestamp) return "Recent";
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return "Recent";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Add Admin Handler
  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) {
      toast.error("Please provide a valid Email Address or Admin ID");
      return;
    }
    if (!newAdminPassword.trim() || newAdminPassword.trim().length < 6) {
      toast.error("Please enter a password (at least 6 characters)");
      return;
    }

    setIsAddingAdmin(true);
    try {
      const cleanEmail = newAdminEmail.trim().toLowerCase();
      const cleanName = newAdminName.trim() || cleanEmail.split("@")[0];

      await registerAdminInRoster({
        email: cleanEmail,
        name: cleanName,
        role: "Admin",
        password: newAdminPassword.trim(),
      });

      await recordAuditLog({
        action: "ADD_ADMIN",
        performedBy: user?.email || "Admin",
        target: cleanEmail,
        details: `Added new admin ${cleanName} (${cleanEmail})`,
      });

      const updated = await fetchAdminRoster(true);
      setAdminRoster(updated);
      setShowAddAdminModal(false);
      setNewAdminEmail("");
      setNewAdminName("");
      setNewAdminPassword("");
      setShowNewAdminPassword(false);
      toast.success(`Admin ${cleanEmail} saved successfully!`);
    } catch (err: any) {
      toast.error("Failed to register admin: " + err.message);
    } finally {
      setIsAddingAdmin(false);
    }
  };

  // Delete Admin Handler
  const handleDeleteAdminConfirm = async () => {
    if (!adminToDelete) return;
    setIsDeletingAdmin(true);
    const emailToDelete = adminToDelete.email;

    try {
      await deleteAdminFromRoster(emailToDelete);

      await recordAuditLog({
        action: "DELETE_ADMIN",
        performedBy: user?.email || "Admin",
        target: emailToDelete,
        details: `Removed admin account ${emailToDelete}`,
      });

      setAdminRoster((prev) => prev.filter((a) => a.email.toLowerCase() !== emailToDelete));
      toast.success(`Admin ${emailToDelete} removed.`);
      setAdminToDelete(null);
    } catch (err: any) {
      toast.error("Error removing admin: " + err.message);
    } finally {
      setIsDeletingAdmin(false);
    }
  };

  // Page Access Control Handler (Global or Per-Selected-User)
  const handleTogglePageAccess = (pageKey: string) => {
    if (selectedAccessUserEmail === "global") {
      setPageAccess((prev) => {
        const nextVal = !prev[pageKey];
        const updated = { ...prev, [pageKey]: nextVal };
        try {
          localStorage.setItem("ekms_page_access_control", JSON.stringify(updated));
        } catch {}
        toast.success(
          `Global policy updated: ${pageKey.replace(/_/g, " ").toUpperCase()} is now ${
            nextVal ? "ENABLED" : "RESTRICTED"
          }`
        );
        return updated;
      });
      return;
    }

    const currentVal =
      userPageAccess[selectedAccessUserEmail]?.[pageKey] ??
      pageAccess[pageKey] ??
      true;
    const nextVal = !currentVal;

    setUserPageAccess((prev) => {
      const userPerms = {
        ...(prev[selectedAccessUserEmail] || pageAccess),
        [pageKey]: nextVal,
      };
      const updated = { ...prev, [selectedAccessUserEmail]: userPerms };
      try {
        localStorage.setItem("ekms_user_page_access", JSON.stringify(updated));
        if (user?.email && user.email.toLowerCase() === selectedAccessUserEmail.toLowerCase()) {
          localStorage.setItem("ekms_page_access_control", JSON.stringify(userPerms));
          setPageAccess(userPerms);
        }
      } catch {}
      return updated;
    });

    const targetAdmin = displayRoster.find(
      (a) => a.email.toLowerCase() === selectedAccessUserEmail.toLowerCase()
    );
    const targetName = targetAdmin?.name || selectedAccessUserEmail;
    toast.success(
      `${pageKey.replace(/_/g, " ").toUpperCase()} ${nextVal ? "enabled" : "restricted"} for ${targetName}`
    );
  };

  const handleSetAllPagesAccess = (enable: boolean) => {
    const allKeys = [
      "dashboard",
      "admin_dashboard",
      "dhwani_crm",
      "czentrix",
      "crm_czentrix",
      "survey_data",
      "upload",
      "agents_hub",
      "data_privacy",
    ];
    const newPerms: Record<string, boolean> = {};
    allKeys.forEach((k) => {
      newPerms[k] = enable;
    });

    if (selectedAccessUserEmail === "global") {
      setPageAccess(newPerms);
      try {
        localStorage.setItem("ekms_page_access_control", JSON.stringify(newPerms));
      } catch {}
      toast.success(`All pages ${enable ? "enabled" : "restricted"} globally`);
      return;
    }

    setUserPageAccess((prev) => {
      const updated = { ...prev, [selectedAccessUserEmail]: newPerms };
      try {
        localStorage.setItem("ekms_user_page_access", JSON.stringify(updated));
        if (user?.email && user.email.toLowerCase() === selectedAccessUserEmail.toLowerCase()) {
          localStorage.setItem("ekms_page_access_control", JSON.stringify(newPerms));
          setPageAccess(newPerms);
        }
      } catch {}
      return updated;
    });

    const targetAdmin = displayRoster.find(
      (a) => a.email.toLowerCase() === selectedAccessUserEmail.toLowerCase()
    );
    const targetName = targetAdmin?.name || selectedAccessUserEmail;
    toast.success(`All pages ${enable ? "granted" : "restricted"} for ${targetName}`);
  };

  // Session Timeout Handler
  const handleSelectTimeout = (timeout: string) => {
    setSessionTimeout(timeout);
    try {
      localStorage.setItem("ekms_session_timeout", timeout);
    } catch {}
    toast.success(`Session timeout policy set to ${timeout}`);
  };

  // Global Maintenance Mode Handler
  const handleToggleMaintenance = () => {
    const nextVal = !maintenanceMode;
    setMaintenanceMode(nextVal);
    try {
      localStorage.setItem("ekms_maintenance_mode", String(nextVal));
    } catch {}
    toast.success(`Global maintenance mode ${nextVal ? "ACTIVATED" : "DEACTIVATED"}`);
  };

  // Audit Logs Functions
  const refreshLogs = async () => {
    setLoadingLogs(true);
    try {
      const logs = await fetchServiceAuditLogs();
      setAuditLogs(logs);
      setSelectedLogIds([]);
      toast.success("Audit logs refreshed!");
    } catch {
      toast.error("Failed to refresh audit logs.");
    } finally {
      setLoadingLogs(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (logActionFilter !== "ALL" && !log.action.includes(logActionFilter)) {
        return false;
      }
      if (
        logAdminFilter !== "ALL" &&
        (log.performedBy || log.adminEmail || "").toLowerCase() !== logAdminFilter.toLowerCase()
      ) {
        return false;
      }
      if (logSearchQuery.trim()) {
        const q = logSearchQuery.toLowerCase();
        const matchesTarget = log.target?.toLowerCase().includes(q);
        const matchesDetails = log.details?.toLowerCase().includes(q);
        const matchesPerformer = log.performedBy?.toLowerCase().includes(q);
        const matchesAction = log.action?.toLowerCase().includes(q);
        if (!matchesTarget && !matchesDetails && !matchesPerformer && !matchesAction) return false;
      }
      return true;
    });
  }, [auditLogs, logActionFilter, logAdminFilter, logSearchQuery]);

  // Log Selection Handlers
  const handleToggleSelectAllLogs = () => {
    if (selectedLogIds.length === filteredLogs.length && filteredLogs.length > 0) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(filteredLogs.map((l) => l.id));
    }
  };

  const handleToggleSelectLogRow = (id: string) => {
    setSelectedLogIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Delete Audit Logs (Selected or Bulk All)
  const handleConfirmDeleteLogs = async () => {
    setIsDeletingLogs(true);
    try {
      if (confirmDeleteLogsModal.type === "all") {
        await clearAllAuditLogs();
        setAuditLogs([]);
        setSelectedLogIds([]);
        toast.success("All system audit logs deleted successfully.");
      } else {
        const toDelete = [...selectedLogIds];
        await deleteAuditLogs(toDelete);
        setAuditLogs((prev) => prev.filter((l) => !toDelete.includes(l.id)));
        setSelectedLogIds([]);
        toast.success(`Deleted ${toDelete.length} selected audit log record(s).`);
      }
    } catch (err: any) {
      toast.error("Failed to delete audit logs: " + err.message);
    } finally {
      setIsDeletingLogs(false);
      setConfirmDeleteLogsModal({ open: false, type: "selected", count: 0 });
    }
  };

  const uniqueAdmins = useMemo(() => {
    const s = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.performedBy) s.add(l.performedBy);
    });
    return Array.from(s);
  }, [auditLogs]);

  const handleExportLogsCsv = () => {
    if (filteredLogs.length === 0) {
      toast.error("No audit records to export");
      return;
    }
    const headers = ["Timestamp", "Date & Time", "Action Type", "Operator", "Target", "Details"];
    const rows = filteredLogs.map((l) => [
      l.timestamp,
      formatDateTime(l.timestamp),
      l.action,
      l.performedBy || l.adminName || l.adminEmail || "Admin",
      l.target || l.targetName || "System",
      `"${(l.details || l.actionLabel || "").replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `ekms_audit_logs_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredLogs.length} audit records!`);
  };

  const displayRoster = useMemo(() => {
    const list = adminRoster.map((adm) => ({
      ...adm,
      role: "Admin",
    }));
    if (user?.email && !list.some((a) => a.email.toLowerCase() === user.email.toLowerCase())) {
      list.unshift({
        uid: user.uid || `uid_${user.email.toLowerCase().replace(/[^a-zA-Z0-9]/g, "_")}`,
        email: user.email,
        name: user.name || user.email.split("@")[0],
        role: "Admin",
        avatarInitial: (user.name || user.email).charAt(0).toUpperCase(),
        lastLoginAt: Date.now(),
      });
    }
    return list;
  }, [adminRoster, user]);

  const selectedAdminForAccess = useMemo(() => {
    if (selectedAccessUserEmail === "global") return null;
    return (
      displayRoster.find(
        (a) => a.email.toLowerCase() === selectedAccessUserEmail.toLowerCase()
      ) || null
    );
  }, [displayRoster, selectedAccessUserEmail]);

  const renderActionBadge = (action: string) => {
    const act = (action || "").toUpperCase();
    const label = act.replace(/_/g, " ");

    if (act.includes("DELETE") || act.includes("REMOVE")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
          <Trash2 className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    if (act.includes("LAYOUT") || act.includes("EDITOR")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800">
          <Sliders className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    if (act.includes("CHART") || act.includes("KPI")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
          <PieChart className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    if (act.includes("CREATE") || act.includes("ADD")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
          <Plus className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    if (act.includes("EDIT") || act.includes("UPDATE") || act.includes("RENAME") || act.includes("RESIZE")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
          <Edit3 className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
        <LogIn className="w-3 h-3" />
        <span>{label}</span>
      </span>
    );
  };

  const activeSlotsCount = syncSlots.filter((s) => s.active && s.time).length;

  const allNavItems: { id: SettingsSection; label: string; icon: any; badge?: string; badgeColor?: string; masterOnly?: boolean }[] = [
    {
      id: "charts_edit",
      label: "Chart & Graph Edit Mode",
      icon: Sliders,
      badge: isLayoutEditorActive ? "ACTIVE" : undefined,
      badgeColor: "bg-emerald-500 text-white",
      masterOnly: false,
    },
    { id: "access", label: "Page Access Control", icon: ShieldCheck, masterOnly: false },
    { id: "logs", label: "System Audit Logs", icon: History, masterOnly: false },
    { id: "session", label: "Session Timeout Policy", icon: Clock, masterOnly: false },
    { id: "maintenance", label: "Global Maintenance Mode", icon: Wrench, masterOnly: false },
    { id: "telephony_sync", label: "Platforms Control", icon: Bell, masterOnly: false },
    {
      id: "czentrix_agents",
      label: "C-Zentrix Agent IDs",
      icon: PhoneCall,
      badge: `${CZ_AGENT_IDS.length - hiddenCzAgents.length}/${CZ_AGENT_IDS.length}`,
      masterOnly: false,
    },
    { id: "roster", label: "Admins", icon: Users, badge: String(displayRoster.length), masterOnly: false },
  ];

  const navItems = allNavItems;

  return (
    <AuthGuard pageTitle="System Settings & Admin Controls">
      <div className="w-full space-y-5 animate-in fade-in duration-150">
        {/* Master-Detail 2-Column Layout (Left Navigation Menu + Right Content Panel perfectly top-aligned) */}
        <div className="flex flex-col lg:flex-row items-start gap-5 min-w-0">
          {/* LEFT SMALL WINDOW / SIDEBAR NAVIGATION */}
          <div className="w-full lg:w-72 shrink-0 space-y-1.5 bg-white dark:bg-[#0f172a] p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs self-start">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full text-left p-3.5 rounded-xl flex items-center justify-between text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#065fd4] text-white font-bold shadow-xs"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md ${
                        item.badgeColor || (isActive ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500")
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* RIGHT BIG WINDOW / CONTENT PANEL */}
          <div className="flex-1 w-full min-w-0 self-start space-y-5">

            {/* ================= TAB 1: TELEPHONY & SYNC RULES ================= */}
            {activeSection === "telephony_sync" && (
              <div className="space-y-5">
                {/* Master Platform Synchronization Hero Banner */}
                <GlassCard className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 border border-blue-200 dark:border-blue-900 flex items-center justify-center shadow-2xs shrink-0">
                        <RefreshCw className={`w-5 h-5 ${isMasterSyncing ? "animate-spin" : ""}`} />
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                        Master Platform Synchronization
                      </h3>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                      {/* Last Synced Indicator */}
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                        <Clock className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Last Synced: <strong className="font-bold text-slate-900 dark:text-white font-mono">{lastSyncFormatted || "Never"}</strong></span>
                      </div>

                      {/* Solid Master Sync Button */}
                      <button
                        type="button"
                        onClick={handleRunMasterSync}
                        disabled={isMasterSyncing}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 active:bg-blue-800 text-white shadow-2xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <RefreshCw className={`w-4 h-4 ${isMasterSyncing ? "animate-spin" : ""}`} />
                        <span>{isMasterSyncing ? "Synchronizing All Data..." : "Run Master Sync (All Platforms)"}</span>
                      </button>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard className="p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 border border-blue-200 dark:border-blue-800 shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        C-Zentric Connect
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-md border ${
                        czConfigured
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                      }`}
                    >
                      {czConfigured ? `Connected (${czConfiguredUser || "Active"})` : "Not Configured"}
                    </span>

                    <button
                      type="button"
                      onClick={handleSaveTelephonyRules}
                      disabled={savingSchedule}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSchedule ? "Saving Rules..." : "Save Rules"}</span>
                    </button>
                  </div>
                </div>

                {/* C-Zentrix Cloud Credentials Form (Inside C-Zentric Connect Box) */}
                {czAuthError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                    <div className="flex-1">{czAuthError}</div>
                  </div>
                )}

                <form onSubmit={handleUpdateCzCredentials} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* C-Zentrix ID / Username */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        C-Zentrix ID / Username
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={czId}
                          onChange={(e) => {
                            setCzId(e.target.value);
                            if (czAuthError) setCzAuthError("");
                          }}
                          placeholder="Enter C-Zentrix username"
                          autoComplete="off"
                          className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#065fd4]"
                        />
                      </div>
                    </div>

                    {/* C-Zentrix Password */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        C-Zentrix Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showCzPassword ? "text" : "password"}
                          value={czPassword}
                          onChange={(e) => {
                            setCzPassword(e.target.value);
                            if (czAuthError) setCzAuthError("");
                          }}
                          placeholder="Enter C-Zentrix portal password"
                          autoComplete="new-password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#065fd4]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCzPassword(!showCzPassword)}
                          title={showCzPassword ? "Hide password" : "Show password"}
                          className="absolute right-2.5 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          {showCzPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isVerifyingCz || !czId.trim() || !czPassword.trim()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isVerifyingCz ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying &amp; Saving...</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          <span>Update C-Zentrix Credentials</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                <div className="border-t border-slate-200 dark:border-slate-800 my-2" />

                {/* 4 BOXES FOR DAILY AUTOMATIC SYNC TIME SLOTS */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Daily Auto-Sync Schedule
                    </label>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                        activeSlotsCount > 0
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300"
                          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {activeSlotsCount > 0 ? `${activeSlotsCount} SLOTS ACTIVE` : "ALL SLOTS INACTIVE"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {syncSlots.map((slot, idx) => {
                      const isSlotActive = Boolean(slot.active && slot.time);

                      return (
                        <div
                          key={slot.id || idx}
                          className={`p-3.5 rounded-2xl bg-white dark:bg-[#1e293b] border space-y-2.5 shadow-2xs transition-all ${
                            isSlotActive
                              ? "border-emerald-300 dark:border-emerald-800/80"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {/* Slot Header + Status Indicator + Active Toggle */}
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                              {slot.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isSlotActive ? "bg-emerald-500 animate-pulse" : "bg-slate-300 dark:bg-slate-600"
                                }`}
                                title={isSlotActive ? "Active" : "Inactive"}
                              />
                              <button
                                type="button"
                                onClick={() => handleToggleSlotActive(idx)}
                                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md cursor-pointer transition-colors ${
                                  slot.active
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200"
                                }`}
                              >
                                {slot.active ? "Active" : "Inactive"}
                              </button>
                            </div>
                          </div>

                          {/* Time Input + Erase Button */}
                          <div className="relative flex items-center">
                            <input
                              type="time"
                              value={slot.time || ""}
                              onChange={(e) => handleSlotTimeChange(idx, e.target.value)}
                              placeholder="--:--"
                              className="w-full pl-2.5 pr-8 py-2 text-sm font-bold font-mono rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0f172a] text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                            />
                            {slot.time && (
                              <button
                                type="button"
                                onClick={() => handleEraseSlotTime(idx)}
                                title="Erase time"
                                className="absolute right-2 p-1 text-slate-400 hover:text-rose-600 cursor-pointer rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-1 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleSaveSchedule}
                      disabled={savingSchedule}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSchedule ? "Saving..." : "Save Auto-Sync Schedule"}</span>
                    </button>
                  </div>
                </div>
              </GlassCard>

              {/* ================= DHWANI CRM CONNECT ================= */}
              <GlassCard className="p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 shrink-0">
                      <Globe className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        Dhwani CRM Connect
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-md border ${
                        dhwaniConfigured
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                      }`}
                    >
                      {dhwaniConfigured ? `Connected (${dhwaniConfiguredUser || "Active"})` : "Not Configured"}
                    </span>
                  </div>
                </div>

                {dhwaniAuthError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                    <div className="flex-1">{dhwaniAuthError}</div>
                  </div>
                )}

                <form onSubmit={handleUpdateDhwaniCredentials} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Dhwani CRM ID / Username */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Dhwani CRM Admin ID / Email
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={dhwaniId}
                          onChange={(e) => {
                            setDhwaniId(e.target.value);
                            if (dhwaniAuthError) setDhwaniAuthError("");
                          }}
                          placeholder="e.g. admin@piramalswasthya.org or username"
                          autoComplete="off"
                          className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-teal-500"
                        />
                      </div>
                    </div>

                    {/* Dhwani CRM Password */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Dhwani CRM Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showDhwaniPassword ? "text" : "password"}
                          value={dhwaniPassword}
                          onChange={(e) => {
                            setDhwaniPassword(e.target.value);
                            if (dhwaniAuthError) setDhwaniAuthError("");
                          }}
                          placeholder="Enter Dhwani CRM password"
                          autoComplete="new-password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-teal-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowDhwaniPassword(!showDhwaniPassword)}
                          title={showDhwaniPassword ? "Hide password" : "Show password"}
                          className="absolute right-2.5 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          {showDhwaniPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isVerifyingDhwani || !dhwaniId.trim() || !dhwaniPassword.trim()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isVerifyingDhwani ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying &amp; Saving...</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          <span>Update Dhwani CRM Credentials</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </GlassCard>
            </div>
          )}

            {/* ================= TAB: C-ZENTRIX AGENT IDS ================= */}
            {activeSection === "czentrix_agents" && (
              <GlassCard className="p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 border border-blue-200 dark:border-blue-800 shrink-0">
                      <PhoneCall className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        C-Zentrix Agent IDs
                      </h3>
                    </div>
                  </div>

                  <Link
                    href="/czentrix"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <span>Open C-Zentrix</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="space-y-3">
                  {CZ_AGENT_IDS.map((agentId) => {
                    const isVisible = !hiddenCzAgents.includes(agentId);
                    return (
                      <div
                        key={agentId}
                        className={`p-4 sm:p-5 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                          isVisible
                            ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60"
                            : "border-rose-200/80 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 opacity-80"
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-black shrink-0 border ${
                              isVisible
                                ? "bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                : "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800"
                            }`}
                          >
                            #{agentId.slice(-2)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm sm:text-base font-bold font-mono text-slate-900 dark:text-white">
                                Agent #{agentId}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                                  isVisible
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                    : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-800"
                                }`}
                              >
                                {isVisible ? "Visible" : "Hidden"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isVisible}
                          aria-label={`Toggle visibility for Agent #${agentId}`}
                          onClick={() => handleToggleCzAgentVisibility(agentId)}
                          className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                            isVisible ? "bg-[#065fd4]" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              isVisible ? "translate-x-7" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 2: CHART & GRAPH EDIT MODE ================= */}
            {activeSection === "charts_edit" && (
              <GlassCard className="p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shrink-0">
                      <Sliders className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        Dashboard &amp; Campaign Edit Mode
                      </h3>
                    </div>
                  </div>
                </div>

                {/* 1. Edit Dashboard KPIs Toggle */}
                <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Edit Dashboard KPIs
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        isDashboardEditorActive
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {isDashboardEditorActive ? "ACTIVE (ON)" : "DISABLED (OFF)"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer"
                    >
                      <span>Open Dashboard</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isDashboardEditorActive}
                      onClick={handleToggleDashboardEditor}
                      className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        isDashboardEditorActive ? "bg-[#065fd4]" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          isDashboardEditorActive ? "translate-x-8" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* 2. Edit Campaign Toggle */}
                <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Edit Campaign Data &amp; Charts
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        isLayoutEditorActive
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {isLayoutEditorActive ? "ACTIVE (ON)" : "DISABLED (OFF)"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <Link
                      href="/campaign"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer"
                    >
                      <span>Open Campaign Page</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isLayoutEditorActive}
                      onClick={handleToggleLayoutEditor}
                      className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        isLayoutEditorActive ? "bg-[#065fd4]" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          isLayoutEditorActive ? "translate-x-8" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 3: PAGE ACCESS CONTROL ================= */}
            {activeSection === "access" && (
              <GlassCard className="p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        Page Access Control
                      </h3>
                    </div>
                  </div>

                  {/* User Selector Dropdown */}
                  <div className="flex items-center gap-2 self-start sm:self-auto w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <select
                        value={selectedAccessUserEmail}
                        onChange={(e) => setSelectedAccessUserEmail(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1e293b] text-slate-900 dark:text-white shadow-2xs focus:outline-hidden focus:border-[#065fd4] cursor-pointer"
                      >
                        <option value="global">Global Access (All Users)</option>
                        {displayRoster.map((admin) => (
                          <option key={admin.email} value={admin.email.toLowerCase()}>
                            {admin.name || admin.email} ({admin.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Active Selected Target User Banner */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedAdminForAccess ? (
                      <div className="w-10 h-10 rounded-full bg-[#065fd4] text-white font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0">
                        {selectedAdminForAccess.avatarInitial || selectedAdminForAccess.name.charAt(0).toUpperCase()}
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 text-[#065fd4] font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0">
                        <Globe className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {selectedAdminForAccess ? selectedAdminForAccess.name : "Global Baseline Policy"}
                        </span>
                        {selectedAdminForAccess ? (
                          <span
                            className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md ${
                              selectedAdminForAccess.role === "Admin" || selectedAdminForAccess.role === "Master Admin"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300"
                                : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300"
                            }`}
                          >
                            {selectedAdminForAccess.role}
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200">
                            ALL OPERATORS
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {selectedAdminForAccess
                          ? selectedAdminForAccess.email
                          : "Default permissions when no individual user override is set"}
                      </div>
                    </div>
                  </div>

                  {/* Bulk Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetAllPagesAccess(true)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                    >
                      Grant All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetAllPagesAccess(false)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                    >
                      Restrict All
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    { key: "admin_dashboard", label: "Calls Dashboard", path: "/" },
                    { key: "campaign", label: "Campaign", path: "/campaign" },
                    { key: "survey_data", label: "Beneficiary Survey Data & Filters", path: "/survey-data" },
                    { key: "upload", label: "Dataset Upload & Ingestion Center", path: "/upload" },
                    { key: "data_privacy", label: "Data Protection & Privacy Policy", path: "/privacy" },
                  ].map((item) => {
                    const isEnabled =
                      selectedAccessUserEmail === "global"
                        ? pageAccess[item.key] ?? true
                        : userPageAccess[selectedAccessUserEmail]?.[item.key] ?? pageAccess[item.key] ?? true;

                    return (
                      <div
                        key={item.key}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1e293b] flex items-center justify-between gap-4 shadow-2xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block">
                              {item.label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">{item.path}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          onClick={() => handleTogglePageAccess(item.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                            isEnabled ? "bg-[#065fd4]" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              isEnabled ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 5: SYSTEM AUDIT LOGS (SELECT & BULK DELETE) ================= */}
            {activeSection === "logs" && (
              <GlassCard className="p-5 sm:p-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0">
                      <History className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                          System Audit Logs
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#065fd4]/10 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-900">
                          {auditLogs.length} Total Logs
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                    {/* Delete Selected Button */}
                    {selectedLogIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteLogsModal({
                            open: true,
                            type: "selected",
                            count: selectedLogIds.length,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-all cursor-pointer"
                        title="Delete selected audit log records"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Selected ({selectedLogIds.length})</span>
                      </button>
                    )}

                    {/* Bulk Delete All Logs Button */}
                    {auditLogs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteLogsModal({
                            open: true,
                            type: "all",
                            count: auditLogs.length,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900/50 shadow-xs transition-all cursor-pointer"
                        title="Permanently clear all audit logs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All Logs</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleExportLogsCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-xs transition-all cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Export (.csv)</span>
                    </button>

                    <button
                      type="button"
                      onClick={refreshLogs}
                      disabled={loadingLogs}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                      title="Refresh Audit Logs"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingLogs ? "animate-spin text-[#065fd4]" : ""}`} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search audit trail by operator, target, or details..."
                      value={logSearchQuery}
                      onChange={(e) => setLogSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={logActionFilter}
                      onChange={(e) => setLogActionFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden"
                    >
                      <option value="ALL">All Actions ({auditLogs.length})</option>
                      <option value="LAYOUT">Layout &amp; Editor</option>
                      <option value="CHART">Charts &amp; Graphs</option>
                      <option value="KPI">KPI Cards</option>
                      <option value="UPLOAD">Uploads &amp; Datasets</option>
                      <option value="DELETE">Deletions</option>
                      <option value="LOGIN">Admin Logins</option>
                    </select>

                    <select
                      value={logAdminFilter}
                      onChange={(e) => setLogAdminFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden"
                    >
                      <option value="ALL">All Operators</option>
                      {uniqueAdmins.map((adm) => (
                        <option key={adm} value={adm}>
                          {adm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Audit Logs Table with Selectable Rows */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="max-h-[520px] overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 z-10">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center">
                            <input
                              type="checkbox"
                              checked={
                                filteredLogs.length > 0 &&
                                selectedLogIds.length === filteredLogs.length
                              }
                              onChange={handleToggleSelectAllLogs}
                              className="rounded cursor-pointer accent-[#065fd4]"
                              title="Select all filtered logs"
                            />
                          </th>
                          <th className="py-2.5 px-3">Date &amp; Time</th>
                          <th className="py-2.5 px-3">Action</th>
                          <th className="py-2.5 px-3">Operator</th>
                          <th className="py-2.5 px-3">Target</th>
                          <th className="py-2.5 px-3">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#0f172a]">
                        {filteredLogs.map((log) => {
                          const isSelected = selectedLogIds.includes(log.id);

                          return (
                            <tr
                              key={log.id || String(log.timestamp)}
                              className={`transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-blue-50/70 dark:bg-blue-950/30"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                              }`}
                              onClick={() => handleToggleSelectLogRow(log.id)}
                            >
                              <td
                                className="py-2.5 px-3 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleSelectLogRow(log.id)}
                                  className="rounded cursor-pointer accent-[#065fd4]"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                                {formatDateTime(log.timestamp)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{renderActionBadge(log.action)}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 font-bold whitespace-nowrap">
                                {log.performedBy || log.adminName || log.adminEmail || "Administrator"}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {log.target || log.targetName || log.targetFolder || "System"}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-xs truncate" title={log.details}>
                                {log.details || log.actionLabel || "—"}
                              </td>
                            </tr>
                          );
                        })}

                        {filteredLogs.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-10 text-slate-400 text-xs font-mono">
                              No audit log records match your filter criteria.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 6: SESSION TIMEOUT POLICY ================= */}
            {activeSection === "session" && (
              <GlassCard className="p-5 sm:p-7 space-y-6">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Session Timeout Policy
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: "15m", label: "15 Minutes" },
                    { id: "30m", label: "30 Minutes (Recommended)" },
                    { id: "1h", label: "1 Hour" },
                    { id: "4h", label: "4 Hours" },
                    { id: "8h", label: "8 Hours (Full Shift)" },
                    { id: "never", label: "Never (Persistent Login)" },
                  ].map((opt) => {
                    const isSelected = sessionTimeout === opt.id;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectTimeout(opt.id)}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer shadow-2xs ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-indigo-950/40 border-2 border-[#065fd4] dark:border-blue-500"
                            : "bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-bold ${
                              isSelected ? "text-[#065fd4] dark:text-blue-400" : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {opt.label}
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-[#065fd4] dark:text-blue-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 7: GLOBAL MAINTENANCE MODE ================= */}
            {activeSection === "maintenance" && (
              <GlassCard className="p-5 sm:p-7 space-y-6">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 shrink-0">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Global Maintenance Mode
                    </h3>
                  </div>
                </div>

                <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1e293b] flex items-center justify-between gap-5 shadow-2xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        Activate Portal Maintenance Mode
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          maintenanceMode
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {maintenanceMode ? "ACTIVE" : "STANDBY"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={maintenanceMode}
                    onClick={handleToggleMaintenance}
                    className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      maintenanceMode ? "bg-amber-600" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        maintenanceMode ? "translate-x-8" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </GlassCard>
            )}

            {/* ================= TAB 8: ADMINS (EKMS 3.0 MANAGE TEAM INSPIRED) ================= */}
            {activeSection === "roster" && (
              <GlassCard className="p-5 sm:p-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                          Admins
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {displayRoster.length} Admins
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowAddAdminModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer hover:scale-[1.02]"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Admin</span>
                    </button>

                    <button
                      onClick={() => fetchAdminRoster().then(setAdminRoster)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors cursor-pointer"
                      title="Refresh Admins"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Grid of Admin Cards (small boxes inspired by EKMS 3.0 Manage Team) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 pt-2">
                  {displayRoster.map((admin) => {
                    const isCurrentUser = user?.email?.toLowerCase() === admin.email.toLowerCase();

                    return (
                      <div
                        key={admin.uid || admin.email}
                        className={`rounded-2xl border transition-all flex flex-col justify-between p-4.5 relative group shadow-xs hover:shadow-md ${
                          isCurrentUser
                            ? "bg-blue-50/50 dark:bg-[#1e293b] border-2 border-blue-400 dark:border-blue-500"
                            : "bg-white dark:bg-[#1e293b] border border-slate-200/90 dark:border-slate-800"
                        }`}
                      >
                        {/* Top Bar: Action Buttons */}
                        <div className="flex items-center justify-end gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/60">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditAdminModal(admin)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#065fd4] hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Edit Admin Details & Password"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            {!isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => setAdminToDelete(admin)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Delete Admin"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Center: Large Avatar Circle + Name + Role */}
                        <div className="flex flex-col items-center text-center py-2">
                          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#065fd4] text-white flex items-center justify-center text-2xl font-black shadow-md ring-4 ring-slate-100 dark:ring-slate-800 shrink-0 overflow-hidden">
                            {admin.photoURL ? (
                              <img
                                src={admin.photoURL}
                                alt={admin.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{admin.avatarInitial || admin.name?.charAt(0).toUpperCase() || "A"}</span>
                            )}
                          </div>

                          <h4
                            className="mt-3 text-sm sm:text-base font-black text-slate-900 dark:text-white truncate max-w-full px-2"
                            title={admin.name}
                          >
                            {admin.name || "Admin"}
                          </h4>

                          <div className="mt-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60">
                              <ShieldCheck className="w-3 h-3 text-[#065fd4]" />
                              <span>ADMIN</span>
                            </span>
                          </div>
                        </div>

                        {/* Footer: Email with comfortable gap */}
                        <div className="mt-4 pt-3.5 pb-1 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-center">
                          <div
                            className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate px-2"
                            title={admin.email}
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                            <span className="truncate">{admin.email}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            )}
          </div>
        </div>

        {/* Modal: Add Admin */}
        {showAddAdminModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
            <GlassCard className="w-full max-w-md p-6 space-y-4 shadow-2xl border-slate-300 dark:border-slate-700">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#065fd4]" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Add New Admin</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddAdminModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddAdminSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address or Admin ID *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="admin@company.org or ID"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Full Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Ramesh Gupta"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showNewAdminPassword ? "text" : "password"}
                      required
                      minLength={6}
                      placeholder="Enter password (min 6 characters)"
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewAdminPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      title={showNewAdminPassword ? "Hide password" : "Show password"}
                    >
                      {showNewAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddAdminModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingAdmin}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isAddingAdmin ? "Adding..." : "Add Admin"}
                  </button>
                </div>
              </form>
            </GlassCard>
          </div>
        )}

        {/* Modal: Edit Admin Details (EKMS 3.0 Manage Team inspired) */}
        {editingAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
            <GlassCard className="w-full max-w-md p-6 space-y-4 shadow-2xl border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1e293b]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#065fd4]" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Admin Details</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAdmin(null);
                    setEditAdminPassword("");
                    setShowEditPassword(false);
                  }}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveAdminDetailsSubmit} className="space-y-3.5">
                {/* Profile Photo Area */}
                <div className="flex items-center gap-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <div className="w-14 h-14 rounded-full bg-[#065fd4] text-white flex items-center justify-center text-xl font-bold overflow-hidden shadow-xs ring-2 ring-blue-300 dark:ring-blue-700 shrink-0">
                    {editAdminPhotoURL ? (
                      <img src={editAdminPhotoURL} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <span>{editAdminName?.charAt(0).toUpperCase() || editingAdmin.avatarInitial || "A"}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Profile Photo
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-all">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handlePhotoUpload}
                        />
                      </label>
                      {editAdminPhotoURL && (
                        <button
                          type="button"
                          onClick={() => setEditAdminPhotoURL("")}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* WORK EMAIL * */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    WORK EMAIL *
                  </label>
                  <input
                    type="email"
                    required
                    value={editAdminEmail}
                    onChange={(e) => setEditAdminEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>

                {/* FULL NAME * */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    FULL NAME *
                  </label>
                  <input
                    type="text"
                    required
                    value={editAdminName}
                    onChange={(e) => setEditAdminName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>

                {/* ADMIN ID & ROLE */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ADMIN ID
                    </label>
                    <input
                      type="text"
                      value={editAdminId}
                      onChange={(e) => setEditAdminId(e.target.value)}
                      placeholder="e.g. ESIC002A"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      SYSTEM ROLE
                    </label>
                    <select
                      value={editAdminRole}
                      onChange={(e) => setEditAdminRole(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4] cursor-pointer"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Master Admin">👑 Master Admin</option>
                    </select>
                  </div>
                </div>

                {/* SET / UPDATE PASSWORD SECTION (WITH EYE TOGGLE) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                    <span>SET / UPDATE PASSWORD</span>
                    <span className="text-[10px] font-normal text-slate-400">Optional</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showEditPassword ? "text" : "password"}
                      value={editAdminPassword}
                      onChange={(e) => setEditAdminPassword(e.target.value)}
                      placeholder="Enter new password to update..."
                      className="w-full pl-3 pr-10 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword(!showEditPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                      title={showEditPassword ? "Hide password" : "Show password"}
                    >
                      {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>Saved securely and never exposed in website storage.</span>
                  </p>
                </div>

                {/* Footer Buttons */}
                <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAdmin(null);
                      setEditAdminPassword("");
                      setShowEditPassword(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingAdmin}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAdmin ? "Saving..." : "Save Admin"}
                  </button>
                </div>
              </form>
            </GlassCard>
          </div>
        )}

        {/* Modal: Confirm Delete Admin */}
        <ConfirmModal
          isOpen={Boolean(adminToDelete)}
          title="Remove Admin Account"
          message={`Are you sure you want to remove admin privileges for "${adminToDelete?.email}"? They will no longer be able to log in or manage databases.`}
          confirmText={isDeletingAdmin ? "Removing..." : "Remove Admin"}
          cancelText="Cancel"
          type="danger"
          onConfirm={handleDeleteAdminConfirm}
          onCancel={() => setAdminToDelete(null)}
        />

        {/* Modal: Confirm Delete Audit Logs (Selected or Bulk All) */}
        <ConfirmModal
          isOpen={confirmDeleteLogsModal.open}
          title={
            confirmDeleteLogsModal.type === "all"
              ? "Clear All System Audit Logs"
              : `Delete ${confirmDeleteLogsModal.count} Audit Log(s)`
          }
          message={
            confirmDeleteLogsModal.type === "all"
              ? `Are you sure you want to permanently delete all ${confirmDeleteLogsModal.count} system audit logs? This action cannot be undone.`
              : `Are you sure you want to permanently delete the ${confirmDeleteLogsModal.count} selected audit log record(s)?`
          }
          confirmText={isDeletingLogs ? "Deleting..." : "Permanently Delete"}
          cancelText="Cancel"
          type="danger"
          onConfirm={handleConfirmDeleteLogs}
          onCancel={() => setConfirmDeleteLogsModal({ open: false, type: "selected", count: 0 })}
        />
      </div>
    </AuthGuard>
  );
}
