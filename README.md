# UP CCC — Uttar Pradesh Care Coordination Centre

Next.js (App Router) analytics, campaign tracking, and telephony dashboard for the **Uttar Pradesh Care Coordination Centre (UP CCC)**, backed by Firebase Auth and Cloud Firestore.

## Folder Structure

```text
├── app/
│   ├── api/                     # Next.js Route Handlers (C-Zentrix, Dhwani CRM, AI, Master Sync)
│   ├── campaign/                # Campaign overview, KPIs, and visual breakdowns
│   ├── contact/                 # Contact & support page
│   ├── czentrix/                # C-Zentrix telephony analytics & sync page
│   ├── privacy/                 # Data protection & privacy policy page
│   ├── profile/                 # User profile & password management page
│   ├── settings/                # Edit mode toggles, platform credentials, agent IDs, admin roster
│   ├── survey-data/             # Beneficiary survey table & filters
│   ├── terms/                   # Terms & conditions page
│   ├── upload/                  # Excel/CSV dataset upload & folder management
│   ├── layout.tsx               # Root layout, fonts, theme & context providers
│   └── page.tsx                 # Main ESIC Care Coordination Centre Dashboard
├── components/
│   ├── auth/                    # AuthGuard & LoginModal
│   ├── campaign/                # CampaignTopSections & UpCccCampaignSections
│   ├── charts/                  # Reusable Recharts visualizations
│   ├── common/                  # AppLoader & PageTitleUpdater
│   ├── dashboard/               # ExecutiveDashboard, OverallCccPerformance, TelephonySummaryThreeCards
│   ├── ingestion/               # FileDropzone for dataset uploads
│   ├── layout/                  # Navbar, sidebar, Connected Sites, & AppLayoutWrapper
│   ├── reports/                 # BeneficiarySurveyPivotReport
│   ├── studio/                  # DynamicWidgetCard
│   ├── table/                   # DynamicSurveyTable
│   ├── theme/                   # ThemeProvider (light/dark mode)
│   └── ui/                      # GlassCard, Badge, ConfirmModal, CustomDropdown, Toast, skeletons
├── context/
│   ├── AuthContext.tsx          # Firebase Auth state & silent anonymous session
│   ├── SidebarContext.tsx       # Responsive sidebar drawer state
│   └── ToastContext.tsx         # Global toast notifications
├── lib/
│   ├── czentrixAgentVisibility.ts  # Allowed C-Zentrix Agent IDs & visibility sync
│   ├── czentrixExtractor.ts     # Node.js C-Zentrix portal extractor & Firestore snapshot sync
│   ├── czentrixMetrics.ts       # Shared per-agent & telephony KPI calculations
│   ├── dashboardLayout.ts       # Dashboard & Campaign edit mode toggles & widget layout config
│   ├── firebase.ts              # Firebase App, Auth, and Firestore initialization
│   ├── firestoreService.ts      # Firestore CRUD for datasets, folders, admins, audit logs, settings
│   ├── parser.ts                # Excel / CSV file parser
│   └── types.ts                 # Shared TypeScript interfaces
├── public/                      # Static logos, favicon, and JSON data snapshots
└── scripts/                     # Python C-Zentrix & CRM correlation scripts
```

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and fill in your Firebase project (`NEXT_PUBLIC_FIREBASE_*`) and optional C-Zentrix credentials (`CZENTRIX_URL`, `CZENTRIX_USERNAME`, `CZENTRIX_PASSWORD`, `CZENTRIX_CAMPAIGN`).

3. **Run locally**:
   ```bash
   npm run dev
   ```

4. **Production build check**:
   ```bash
   npx tsc --noEmit && npm run build
   ```

## Firebase & Vercel Deployment

- **Firebase Authentication**: Enable **Anonymous** (for seamless open-access Firestore sessions) and **Email/Password** (for admin accounts) in Firebase Console.
- **Cloud Firestore Collections**:
  - `app_settings`: `upccc_dashboard_kpi_overrides`, `upccc_campaign_data_overrides`, `upccc_custom_campaigns`, `global_default_scope`, `public_dashboard`, `ekms_hidden_czentrix_agents`
  - `admin_users`: Registered admin profiles
  - `survey_uploads`, `survey_batches`, `survey_folders`, `survey_summaries`, `manual_records`: Survey datasets and records
  - `czentrix_snapshots`, `dhwani_crm_snapshots`: Synced telephony & CRM snapshots
  - `audit_logs`: System activity logs
- **Vercel**: Import the GitHub repository into Vercel, add all `NEXT_PUBLIC_FIREBASE_*` and `CZENTRIX_*` environment variables, and deploy.
