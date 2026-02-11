# 🗂️ Database Migration Consolidation Plan

**Projekt:** Workforce Management System  
**Aktueller Status:** 133 Migrations (August 2025 - November 2025)  
**Ziel:** Konsolidierung auf ~10-15 logische Migrations

---

## 📊 Migrations-Analyse

### Zeitliche Verteilung
- **August 2025:** 2 Migrations (Setup)
- **September 2025:** 54 Migrations (Core Development)
- **Oktober 2025:** 62 Migrations (Feature Expansion)
- **November 2025:** 15 Migrations (Refinements)

### Migrations-Kategorien (basierend auf Stichproben)

| Kategorie | Geschätzte Anzahl | Beschreibung |
|-----------|-------------------|--------------|
| 🏗️ Schema (Tables) | ~30 | CREATE/ALTER TABLE statements |
| 🔐 RLS Policies | ~35 | Row Level Security policies |
| ⚙️ Functions | ~25 | Database functions (SECURITY DEFINER) |
| 🔄 Triggers | ~15 | Trigger definitions |
| 📊 Views | ~8 | Materialized/Regular views |
| 🔧 Indexes | ~10 | Performance indexes |
| 🔀 Data Migrations | ~5 | Data transformations |
| 🐛 Bugfixes | ~5 | Quick fixes |

---

## 🎯 Konsolidierungsplan

### Phase 1: Schema Foundation (1 Migration)
**Datei:** `01_base_schema.sql`

**Inhalt:**
- ✅ Enums (user_role, app_role, vacation_status, shift_swap_status)
- ✅ Core Tables:
  - `users` (ehemals profiles)
  - `projects`
  - `working_hours`
  - `project_agents`
  - `project_teamleaders`
  - `project_wmf`

**Quelle:** Migrations 1-10 (August/September Start)

---

### Phase 2: Time Tracking System (1 Migration)
**Datei:** `02_time_tracking.sql`

**Inhalt:**
- ✅ Tables:
  - `work_sessions` (mit JSONB pauses)
  - `work_plans`
  - `work_corrections`
  - `auto_logout_warnings`
  - `sick_days`
- ✅ Constraints & Indexes

**Quelle:** Migrations rund um work_sessions, pauses, timestamping

---

### Phase 3: Shift Planning System (1 Migration)
**Datei:** `03_shift_planning.sql`

**Inhalt:**
- ✅ Tables:
  - `shift_plans`
  - `shift_assignments`
  - `shift_overrides`
  - `shift_templates`
  - `shift_swap_requests`
  - `weekly_schedules`
  - `peak_time_definitions`
  - `daily_shift_adjustments`

**Quelle:** WMF-Shift-Planning Migrations (Oktober)

---

### Phase 4: Sales & Performance (1 Migration)
**Datei:** `04_sales_feedback.sql`

**Inhalt:**
- ✅ Tables:
  - `sales` (mit bonus calculations)
  - `feedback`
  - `feedback_categories`

**Quelle:** Sales & Feedback Migrations

---

### Phase 5: Vacation & Absence Management (1 Migration)
**Datei:** `05_vacation_absence.sql`

**Inhalt:**
- ✅ Tables:
  - `vacations`
  - `absences`
- ✅ Vacation accrual logic

**Quelle:** Vacation-Management Migrations

---

### Phase 6: Forecasting & Scheduling (1 Migration)
**Datei:** `06_forecasting.sql`

**Inhalt:**
- ✅ Tables:
  - `forecast_requirements`
  - `schedules`

**Quelle:** Forecast & Schedule Uploads

---

### Phase 7: Notifications (1 Migration)
**Datei:** `07_notifications.sql`

**Inhalt:**
- ✅ Table: `notifications`
- ✅ Notification triggers für:
  - Vacation approvals
  - Working hours changes
  - Sales entries
  - Feedback

**Quelle:** Notification-System Migrations

---

### Phase 8: Core Functions (1 Migration)
**Datei:** `08_core_functions.sql`

**Inhalt:**
- ✅ Utility Functions:
  - `get_current_user_id()`
  - `get_current_user_role()`
  - `is_hr()`, `is_wmf()`, `is_teamleader_for_project()`
  - `is_agent_for_project()`, `is_agent_in_teamleader_projects()`
- ✅ Time Calculation Functions:
  - `calculate_work_hours(session_id)`
  - `get_shift_times(shift_type)`
- ✅ Session Management:
  - `get_current_work_session(agent_user_id)`
  - `get_pause_history(session_id)`

**Quelle:** Alle Function-Migrations

---

### Phase 9: Business Logic Functions (1 Migration)
**Datei:** `09_business_functions.sql`

**Inhalt:**
- ✅ Work Session Functions:
  - `update_work_session_with_audit()`
  - `delete_work_session_with_audit()`
  - `log_work_correction()`
- ✅ Vacation Functions:
  - `calculate_vacation_accrual()`
  - `update_all_vacation_accruals()`
- ✅ Sick Day Functions:
  - `mark_agent_sick()`
  - `unmark_agent_sick()`
- ✅ Shift Planning Functions:
  - `auto_create_daily_shifts()`
  - `auto_assign_agents_to_shifts()`
  - `generate_shifts_from_peak_times()`
  - `get_available_agents_for_shift()`
  - `get_shift_coverage()`
  - `get_shift_coverage_status()`
- ✅ Notification Functions:
  - `create_notification()`
- ✅ Reporting Functions:
  - `get_agent_work_summary()`
  - `get_teamleader_live_status()`
  - `get_wmf_live_status()`
  - `get_team_work_summary()`
  - `get_work_summary()`

**Quelle:** Alle Business-Logic Functions

---

### Phase 10: Triggers (1 Migration)
**Datei:** `10_triggers.sql`

**Inhalt:**
- ✅ Timestamp Triggers:
  - `update_updated_at_column()` (universal)
  - `update_shift_plans_timestamp()`
  - `update_weekly_schedules_modified_at()`
- ✅ Work Session Triggers:
  - `sync_pause_fields_from_jsonb()`
  - `update_work_session_hours()`
- ✅ User Triggers:
  - `handle_new_user()` (auto-create working_hours)
  - `handle_user_deletion()`
- ✅ Project Triggers:
  - `set_project_created_by()`
- ✅ Sales Triggers:
  - `apply_sales_defaults()` (bonus calculation)
  - `create_sales_notification()`
- ✅ Vacation Triggers:
  - `update_vacation_balance()`
  - `create_vacation_notification()`
  - `notify_hr_vacation_decision()`
- ✅ Working Hours Triggers:
  - `create_working_hours_notification()`
  - `auto_update_vacation_accrual()`

**Quelle:** Alle Trigger-Migrations

---

### Phase 11: Views (1 Migration)
**Datei:** `11_views.sql`

**Inhalt:**
- ✅ Materialized Views:
  - `agent_work_summary` (zentrale Arbeitszeitübersicht)
- ✅ Refresh Functions:
  - `refresh_agent_work_summary()`

**Quelle:** View-Migrations

---

### Phase 12: RLS Policies - Core Tables (1 Migration)
**Datei:** `12_rls_core.sql`

**Inhalt:**
- ✅ Policies für:
  - `users`
  - `projects`
  - `project_agents`
  - `project_teamleaders`
  - `project_wmf`
  - `working_hours`

**Quelle:** Alle RLS-Policy Migrations für Core Tables

---

### Phase 13: RLS Policies - Work & Time (1 Migration)
**Datei:** `13_rls_work_time.sql`

**Inhalt:**
- ✅ Policies für:
  - `work_sessions`
  - `work_corrections`
  - `work_plans`
  - `sick_days`
  - `auto_logout_warnings`

**Quelle:** RLS für Zeiterfassung

---

### Phase 14: RLS Policies - Shifts & Planning (1 Migration)
**Datei:** `14_rls_shifts.sql`

**Inhalt:**
- ✅ Policies für:
  - `shift_plans`
  - `shift_assignments`
  - `shift_overrides`
  - `shift_templates`
  - `shift_swap_requests`
  - `weekly_schedules`
  - `peak_time_definitions`
  - `daily_shift_adjustments`

**Quelle:** RLS für Schichtplanung

---

### Phase 15: RLS Policies - Sales, Feedback, Vacation (1 Migration)
**Datei:** `15_rls_misc.sql`

**Inhalt:**
- ✅ Policies für:
  - `sales`
  - `feedback`
  - `feedback_categories`
  - `vacations`
  - `absences`
  - `notifications`
  - `schedules`
  - `forecast_requirements`

**Quelle:** RLS für restliche Tabellen

---

## 🔧 Security Fixes (in allen Migrations integriert)

### ⚠️ Bekannte Warnungen zu beheben:

1. **search_path in Functions:**
   ```sql
   -- ❌ ALT
   SECURITY DEFINER
   
   -- ✅ NEU
   SECURITY DEFINER
   SET search_path = public
   ```

2. **Extension Schema:**
   ```sql
   -- Extensions aus public Schema verschieben
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA extensions;
   ```

3. **Postgres Version:**
   - Upgrade auf empfohlene Version in config.toml

4. **Auth OTP Expiry:**
   - Auf empfohlenen Wert setzen (in Supabase Dashboard)

---

## 📋 Migrations-Reihenfolge

```
01_base_schema.sql              → Enums, Core Tables
02_time_tracking.sql            → Work Sessions System
03_shift_planning.sql           → Shift Management
04_sales_feedback.sql           → Sales & Feedback
05_vacation_absence.sql         → Vacation System
06_forecasting.sql              → Forecasting & Schedules
07_notifications.sql            → Notification System
08_core_functions.sql           → Utility Functions
09_business_functions.sql       → Business Logic
10_triggers.sql                 → All Triggers
11_views.sql                    → Materialized Views
12_rls_core.sql                 → RLS Core Tables
13_rls_work_time.sql            → RLS Work/Time
14_rls_shifts.sql               → RLS Shifts
15_rls_misc.sql                 → RLS Misc Tables
```

---

## 🚀 Execution Plan

### Step 1: Backup (KRITISCH!)
```bash
# Full database dump
supabase db dump -f backup_$(date +%Y%m%d_%H%M%S).sql

# Backup specific data (optional)
pg_dump --data-only --table=users > users_data.sql
pg_dump --data-only --table=work_sessions > work_sessions_data.sql
```

### Step 2: Create New Migrations
```bash
# Create folder structure
mkdir -p supabase/migrations_new/{schema,functions,triggers,views,rls}

# Generate 15 consolidated migrations
# (manually combine content from old migrations)
```

### Step 3: Testing Strategy
```bash
# 1. Local test setup
supabase db reset --local
supabase db dump --local -f before_consolidation.sql

# 2. Apply new migrations locally
supabase migration up --local

# 3. Validate
- All tables exist?
- All functions work?
- RLS policies active?
- Data integrity?

# 4. Compare schemas
diff before_consolidation.sql after_consolidation.sql
```

### Step 4: Production Deployment
```bash
# 1. Maintenance window (optional)
# 2. Create production backup
# 3. Apply migrations
supabase db push

# 4. Verify
# 5. Update types
supabase gen types typescript --remote > src/integrations/supabase/types.ts
```

---

## ✅ Success Criteria

- [ ] 133 Migrations → 15 Migrations
- [ ] 14 Security Warnings → 0 Warnings
- [ ] Alle Tables existieren
- [ ] Alle Functions funktionieren
- [ ] RLS Policies greifen
- [ ] Materialized Views aktuell
- [ ] Keine Datenverluste
- [ ] Types regeneriert
- [ ] Tests grün

---

## 📊 Expected Benefits

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Migrations | 133 | 15 | -88.7% |
| Security Warnings | 14 | 0 | -100% |
| Migration Time | ~2-3 min | ~30 sec | -75% |
| Maintainability | Low | High | +++++ |
| Onboarding | Hard | Easy | +++++ |

---

## ⚠️ Risks & Mitigation

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Datenverlust | Low | Critical | Full backup + Test restore |
| RLS falsch | Medium | High | Policy-by-policy verification |
| Function fehlt | Low | Medium | Automated function testing |
| Type mismatch | Low | Low | Regenerate types |
| Downtime | Low | Medium | Off-peak deployment |

---

## 🎯 Next Steps

1. **Review diesen Plan** mit Team
2. **Erstelle Backup-Strategie**
3. **Beginne mit Migration 01**: Base Schema konsolidieren
4. **Teste jede Migration** einzeln lokal
5. **Deploy Step-by-Step** auf Production

---

**Geschätzte Gesamtzeit:** 2-3 Arbeitstage (1 Tag Vorbereitung, 1 Tag Konsolidierung, 1 Tag Testing)

**Empfehlung:** Start mit lokaler Testumgebung, dann schrittweise Migration zu Production.