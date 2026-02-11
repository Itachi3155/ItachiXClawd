export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          comment: string | null
          created_at: string
          end_date: string
          id: string
          marked_by: string
          project_id: string | null
          start_date: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          end_date: string
          id?: string
          marked_by: string
          project_id?: string | null
          start_date: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          end_date?: string
          id?: string
          marked_by?: string
          project_id?: string | null
          start_date?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "absences_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      auto_logout_warnings: {
        Row: {
          created_at: string
          id: string
          session_id: string
          warning_sent_at: string
          warning_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          session_id: string
          warning_sent_at?: string
          warning_type: string
        }
        Update: {
          created_at?: string
          id?: string
          session_id?: string
          warning_sent_at?: string
          warning_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_logout_warnings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "work_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_shift_adjustments: {
        Row: {
          adjusted_by: string | null
          adjusted_required_agents: number
          created_at: string | null
          date: string
          id: string
          project_id: string | null
          reason: string
          time_end: string
          time_start: string
        }
        Insert: {
          adjusted_by?: string | null
          adjusted_required_agents: number
          created_at?: string | null
          date: string
          id?: string
          project_id?: string | null
          reason: string
          time_end: string
          time_start: string
        }
        Update: {
          adjusted_by?: string | null
          adjusted_required_agents?: number
          created_at?: string | null
          date?: string
          id?: string
          project_id?: string | null
          reason?: string
          time_end?: string
          time_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_shift_adjustments_adjusted_by_fkey"
            columns: ["adjusted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_shift_adjustments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          agent_id: string
          archived: boolean
          categories: Json
          created_at: string
          id: string
          improvement: string | null
          next_steps: string | null
          strengths: string | null
          teamleader_id: string
          total_score: number
          updated_at: string
        }
        Insert: {
          agent_id: string
          archived?: boolean
          categories?: Json
          created_at?: string
          id?: string
          improvement?: string | null
          next_steps?: string | null
          strengths?: string | null
          teamleader_id: string
          total_score: number
          updated_at?: string
        }
        Update: {
          agent_id?: string
          archived?: boolean
          categories?: Json
          created_at?: string
          id?: string
          improvement?: string | null
          next_steps?: string | null
          strengths?: string | null
          teamleader_id?: string
          total_score?: number
          updated_at?: string
        }
        Relationships: []
      }
      feedback_categories: {
        Row: {
          created_at: string
          created_by: string
          display_order: number
          example: string | null
          id: string
          name: string
          project_id: string
          updated_at: string
          weight: number
        }
        Insert: {
          created_at?: string
          created_by: string
          display_order?: number
          example?: string | null
          id?: string
          name: string
          project_id: string
          updated_at?: string
          weight?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          display_order?: number
          example?: string | null
          id?: string
          name?: string
          project_id?: string
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      forecast_requirements: {
        Row: {
          created_at: string
          created_by: string
          id: string
          month: string
          project_id: string
          required_monthly_hours: number
          required_weekly_hours: number
          sick_leave_rate: number | null
          updated_at: string
          vacation_rate: number | null
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          month: string
          project_id: string
          required_monthly_hours?: number
          required_weekly_hours?: number
          sick_leave_rate?: number | null
          updated_at?: string
          vacation_rate?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          month?: string
          project_id?: string
          required_monthly_hours?: number
          required_weekly_hours?: number
          sick_leave_rate?: number | null
          updated_at?: string
          vacation_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "forecast_requirements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          agent_id: string
          created_at: string
          created_by_name: string
          created_by_role: string
          id: string
          message: string
          read: boolean
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          created_by_name: string
          created_by_role: string
          id?: string
          message: string
          read?: boolean
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          created_by_name?: string
          created_by_role?: string
          id?: string
          message?: string
          read?: boolean
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      peak_time_definitions: {
        Row: {
          active: boolean | null
          applies_to_days: number[]
          created_at: string | null
          created_by: string | null
          id: string
          name: string
          notes: string | null
          project_id: string | null
          required_agents: number
          time_end: string
          time_start: string
          updated_at: string | null
        }
        Insert: {
          active?: boolean | null
          applies_to_days: number[]
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          project_id?: string | null
          required_agents: number
          time_end: string
          time_start: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          applies_to_days?: number[]
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          project_id?: string | null
          required_agents?: number
          time_end?: string
          time_start?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "peak_time_definitions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_time_definitions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_agents: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          project_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          project_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_agents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_salary_config: {
        Row: {
          bonus_column_names: Json
          bonus_columns: number
          created_at: string
          created_by: string
          id: string
          project_id: string
          ranking_bonus_amounts: Json | null
          ranking_bonus_enabled: boolean | null
          updated_at: string
        }
        Insert: {
          bonus_column_names?: Json
          bonus_columns?: number
          created_at?: string
          created_by: string
          id?: string
          project_id: string
          ranking_bonus_amounts?: Json | null
          ranking_bonus_enabled?: boolean | null
          updated_at?: string
        }
        Update: {
          bonus_column_names?: Json
          bonus_columns?: number
          created_at?: string
          created_by?: string
          id?: string
          project_id?: string
          ranking_bonus_amounts?: Json | null
          ranking_bonus_enabled?: boolean | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_salary_config_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_teamleaders: {
        Row: {
          created_at: string
          id: string
          project_id: string
          teamleader_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          teamleader_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          teamleader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_teamleaders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_teamleaders_teamleader_id_fkey"
            columns: ["teamleader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_wmf: {
        Row: {
          created_at: string
          id: string
          project_id: string
          wmf_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          wmf_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          wmf_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_wmf_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_wmf_wmf_id_fkey"
            columns: ["wmf_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_entries: {
        Row: {
          agent_id: string
          base_salary: number
          bonuses: Json
          created_at: string
          gross_salary: number
          id: string
          income_tax: number
          month: string
          net_salary: number
          pension_contribution: number
          ranking_position: number | null
          tax_base: number
          tax_class: number | null
          total_salary: number
          updated_at: string
          uploaded_by: string
        }
        Insert: {
          agent_id: string
          base_salary?: number
          bonuses?: Json
          created_at?: string
          gross_salary?: number
          id?: string
          income_tax?: number
          month: string
          net_salary?: number
          pension_contribution?: number
          ranking_position?: number | null
          tax_base?: number
          tax_class?: number | null
          total_salary?: number
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          agent_id?: string
          base_salary?: number
          bonuses?: Json
          created_at?: string
          gross_salary?: number
          id?: string
          income_tax?: number
          month?: string
          net_salary?: number
          pension_contribution?: number
          ranking_position?: number | null
          tax_base?: number
          tax_class?: number | null
          total_salary?: number
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_entries_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          agent_id: string
          bonus_amount: number | null
          calls: number
          cancellations: number
          category: string
          conversion_rate: number | null
          created_at: string
          created_by: string
          date: string
          id: string
          netto_conversion_rate: number | null
          project_id: string
          sales: number
          teamleader_id: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          bonus_amount?: number | null
          calls?: number
          cancellations?: number
          category: string
          conversion_rate?: number | null
          created_at?: string
          created_by: string
          date?: string
          id?: string
          netto_conversion_rate?: number | null
          project_id: string
          sales?: number
          teamleader_id: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          bonus_amount?: number | null
          calls?: number
          cancellations?: number
          category?: string
          conversion_rate?: number | null
          created_at?: string
          created_by?: string
          date?: string
          id?: string
          netto_conversion_rate?: number | null
          project_id?: string
          sales?: number
          teamleader_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_teamleader_id_fkey"
            columns: ["teamleader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      schedules: {
        Row: {
          agent_id: string | null
          created_at: string
          file_url: string | null
          id: string
          project_id: string
          schedule_data: Json | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string
        }
        Insert: {
          agent_id?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          project_id: string
          schedule_data?: Json | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          project_id?: string
          schedule_data?: Json | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedules_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_assignments: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          shift_id: string
          status: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          shift_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          shift_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_assignments_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_assignments_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shift_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_overrides: {
        Row: {
          agent_id: string
          break_end: string | null
          break_start: string | null
          created_at: string
          created_by: string
          date: string
          id: string
          shift_end: string
          shift_start: string
          shift_type: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          break_end?: string | null
          break_start?: string | null
          created_at?: string
          created_by: string
          date: string
          id?: string
          shift_end: string
          shift_start: string
          shift_type: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          break_end?: string | null
          break_start?: string | null
          created_at?: string
          created_by?: string
          date?: string
          id?: string
          shift_end?: string
          shift_start?: string
          shift_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_overrides_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_plans: {
        Row: {
          adjustment_id: string | null
          created_at: string
          created_by: string
          date: string
          end_time: string
          id: string
          is_auto_generated: boolean | null
          notes: string | null
          peak_time_id: string | null
          project_id: string
          required_agents: number
          skill_requirement: string | null
          start_time: string
          updated_at: string
        }
        Insert: {
          adjustment_id?: string | null
          created_at?: string
          created_by: string
          date: string
          end_time: string
          id?: string
          is_auto_generated?: boolean | null
          notes?: string | null
          peak_time_id?: string | null
          project_id: string
          required_agents: number
          skill_requirement?: string | null
          start_time: string
          updated_at?: string
        }
        Update: {
          adjustment_id?: string | null
          created_at?: string
          created_by?: string
          date?: string
          end_time?: string
          id?: string
          is_auto_generated?: boolean | null
          notes?: string | null
          peak_time_id?: string | null
          project_id?: string
          required_agents?: number
          skill_requirement?: string | null
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_plans_adjustment_id_fkey"
            columns: ["adjustment_id"]
            isOneToOne: false
            referencedRelation: "daily_shift_adjustments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_plans_peak_time_id_fkey"
            columns: ["peak_time_id"]
            isOneToOne: false
            referencedRelation: "peak_time_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_plans_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_swap_requests: {
        Row: {
          approved_by_wmf_id: string | null
          created_at: string
          id: string
          requester_agent_id: string
          requester_message: string | null
          requester_shift_id: string
          status: Database["public"]["Enums"]["shift_swap_status"]
          target_agent_id: string
          target_response: string | null
          target_shift_id: string
          updated_at: string
          wmf_response: string | null
        }
        Insert: {
          approved_by_wmf_id?: string | null
          created_at?: string
          id?: string
          requester_agent_id: string
          requester_message?: string | null
          requester_shift_id: string
          status?: Database["public"]["Enums"]["shift_swap_status"]
          target_agent_id: string
          target_response?: string | null
          target_shift_id: string
          updated_at?: string
          wmf_response?: string | null
        }
        Update: {
          approved_by_wmf_id?: string | null
          created_at?: string
          id?: string
          requester_agent_id?: string
          requester_message?: string | null
          requester_shift_id?: string
          status?: Database["public"]["Enums"]["shift_swap_status"]
          target_agent_id?: string
          target_response?: string | null
          target_shift_id?: string
          updated_at?: string
          wmf_response?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_swap_requests_approved_by_wmf_id_fkey"
            columns: ["approved_by_wmf_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_swap_requests_requester_agent_id_fkey"
            columns: ["requester_agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_swap_requests_requester_shift_id_fkey"
            columns: ["requester_shift_id"]
            isOneToOne: false
            referencedRelation: "shift_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_swap_requests_target_agent_id_fkey"
            columns: ["target_agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_swap_requests_target_shift_id_fkey"
            columns: ["target_shift_id"]
            isOneToOne: false
            referencedRelation: "shift_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_templates: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          is_default: boolean | null
          name: string
          project_id: string | null
          template_data: Json
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_default?: boolean | null
          name: string
          project_id?: string | null
          template_data: Json
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_default?: boolean | null
          name?: string
          project_id?: string | null
          template_data?: Json
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_templates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sick_days: {
        Row: {
          agent_id: string
          created_at: string
          date: string
          id: string
          marked_by: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          date: string
          id?: string
          marked_by: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          date?: string
          id?: string
          marked_by?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sick_requests: {
        Row: {
          agent_id: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          date: string
          id: string
          project_id: string
          reason: string | null
          status: string
          updated_at: string
          wmf_feedback: string | null
        }
        Insert: {
          agent_id: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          date: string
          id?: string
          project_id: string
          reason?: string | null
          status?: string
          updated_at?: string
          wmf_feedback?: string | null
        }
        Update: {
          agent_id?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          date?: string
          id?: string
          project_id?: string
          reason?: string | null
          status?: string
          updated_at?: string
          wmf_feedback?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sick_requests_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sick_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sick_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string
          created_at: string
          email: string
          employment_start_date: string | null
          id: string
          monthly_contract_hours: number | null
          name: string
          role: Database["public"]["Enums"]["user_role"]
          tax_class: number | null
          updated_at: string
        }
        Insert: {
          auth_user_id: string
          created_at?: string
          email: string
          employment_start_date?: string | null
          id?: string
          monthly_contract_hours?: number | null
          name: string
          role?: Database["public"]["Enums"]["user_role"]
          tax_class?: number | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          email?: string
          employment_start_date?: string | null
          id?: string
          monthly_contract_hours?: number | null
          name?: string
          role?: Database["public"]["Enums"]["user_role"]
          tax_class?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      vacations: {
        Row: {
          agent_id: string
          created_at: string
          end_date: string
          id: string
          project_id: string
          reason: string | null
          start_date: string
          status: Database["public"]["Enums"]["vacation_status"]
          updated_at: string
          wmf_feedback: string | null
        }
        Insert: {
          agent_id: string
          created_at?: string
          end_date: string
          id?: string
          project_id: string
          reason?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["vacation_status"]
          updated_at?: string
          wmf_feedback?: string | null
        }
        Update: {
          agent_id?: string
          created_at?: string
          end_date?: string
          id?: string
          project_id?: string
          reason?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["vacation_status"]
          updated_at?: string
          wmf_feedback?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vacations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vacations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_schedules: {
        Row: {
          agent_id: string
          break_end: string
          break_start: string
          created_at: string
          created_by: string
          day_off: number
          id: string
          modified_at: string
          modified_by: string | null
          planned_large_break_duration: number | null
          planned_large_break_start: string | null
          shift_end: string | null
          shift_start: string | null
          shift_type: string
          week_start: string
          work_days: number[] | null
        }
        Insert: {
          agent_id: string
          break_end: string
          break_start: string
          created_at?: string
          created_by: string
          day_off: number
          id?: string
          modified_at?: string
          modified_by?: string | null
          planned_large_break_duration?: number | null
          planned_large_break_start?: string | null
          shift_end?: string | null
          shift_start?: string | null
          shift_type: string
          week_start: string
          work_days?: number[] | null
        }
        Update: {
          agent_id?: string
          break_end?: string
          break_start?: string
          created_at?: string
          created_by?: string
          day_off?: number
          id?: string
          modified_at?: string
          modified_by?: string | null
          planned_large_break_duration?: number | null
          planned_large_break_start?: string | null
          shift_end?: string | null
          shift_start?: string | null
          shift_type?: string
          week_start?: string
          work_days?: number[] | null
        }
        Relationships: []
      }
      work_corrections: {
        Row: {
          action_type: string
          created_at: string
          id: string
          new_values: Json
          old_values: Json
          session_id: string
          teamleader_id: string
          timestamp: string
        }
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          new_values: Json
          old_values: Json
          session_id: string
          teamleader_id: string
          timestamp?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          new_values?: Json
          old_values?: Json
          session_id?: string
          teamleader_id?: string
          timestamp?: string
        }
        Relationships: []
      }
      work_plans: {
        Row: {
          agent_id: string
          created_at: string
          date: string
          id: string
          planned_break_duration: number | null
          planned_end: string
          planned_hours: number
          planned_start: string
          project_id: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          date: string
          id?: string
          planned_break_duration?: number | null
          planned_end: string
          planned_hours: number
          planned_start: string
          project_id: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          date?: string
          id?: string
          planned_break_duration?: number | null
          planned_end?: string
          planned_hours?: number
          planned_start?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      work_sessions: {
        Row: {
          agent_id: string
          created_at: string
          current_pause_start: string | null
          date: string
          delta_hours: number | null
          end_time: string | null
          gross_hours: number | null
          id: string
          large_pauses: Json | null
          net_hours: number | null
          pause_large_end: string | null
          pause_large_start: string | null
          pause_large_total_minutes: number | null
          pause_small_end: string | null
          pause_small_start: string | null
          pause_small_total_minutes: number | null
          planned_hours: number | null
          productive_hours: number | null
          project_id: string
          small_pauses: Json | null
          start_time: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          current_pause_start?: string | null
          date?: string
          delta_hours?: number | null
          end_time?: string | null
          gross_hours?: number | null
          id?: string
          large_pauses?: Json | null
          net_hours?: number | null
          pause_large_end?: string | null
          pause_large_start?: string | null
          pause_large_total_minutes?: number | null
          pause_small_end?: string | null
          pause_small_start?: string | null
          pause_small_total_minutes?: number | null
          planned_hours?: number | null
          productive_hours?: number | null
          project_id: string
          small_pauses?: Json | null
          start_time?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          current_pause_start?: string | null
          date?: string
          delta_hours?: number | null
          end_time?: string | null
          gross_hours?: number | null
          id?: string
          large_pauses?: Json | null
          net_hours?: number | null
          pause_large_end?: string | null
          pause_large_start?: string | null
          pause_large_total_minutes?: number | null
          pause_small_end?: string | null
          pause_small_start?: string | null
          pause_small_total_minutes?: number | null
          planned_hours?: number | null
          productive_hours?: number | null
          project_id?: string
          small_pauses?: Json | null
          start_time?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_sessions_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      working_hours: {
        Row: {
          agent_id: string
          base_vacation_days: number | null
          created_at: string
          id: string
          last_vacation_update: string | null
          plus_minus_hours: number
          remaining_vacation_days: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          agent_id: string
          base_vacation_days?: number | null
          created_at?: string
          id?: string
          last_vacation_update?: string | null
          plus_minus_hours?: number
          remaining_vacation_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agent_id?: string
          base_vacation_days?: number | null
          created_at?: string
          id?: string
          last_vacation_update?: string | null
          plus_minus_hours?: number
          remaining_vacation_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "working_hours_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "working_hours_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      auto_assign_agents_to_shifts: {
        Args: { p_date: string; p_project_id: string }
        Returns: {
          assigned_count: number
          conflicts: Json
          unassigned_count: number
        }[]
      }
      auto_create_daily_shifts: {
        Args: { p_date: string; p_project_id: string }
        Returns: number
      }
      auto_logout_stale_sessions: { Args: never; Returns: number }
      calculate_planned_hours_from_shift_type: {
        Args: { p_shift_type: string }
        Returns: number
      }
      calculate_vacation_accrual: {
        Args: { agent_user_id: string }
        Returns: number
      }
      calculate_work_hours: { Args: { session_id: string }; Returns: undefined }
      cleanup_old_schedules: { Args: never; Returns: undefined }
      cleanup_old_vacation_requests: { Args: never; Returns: undefined }
      create_notification: {
        Args: {
          p_agent_id: string
          p_created_by_name: string
          p_created_by_role: string
          p_message: string
          p_title: string
          p_type: string
        }
        Returns: string
      }
      current_profile_id: { Args: never; Returns: string }
      delete_work_session_with_audit:
        | {
            Args: { p_session_id: string; p_teamleader_id: string }
            Returns: boolean
          }
        | {
            Args: {
              p_reason?: string
              p_session_id: string
              p_teamleader_id: string
            }
            Returns: boolean
          }
      generate_shifts_from_peak_times: {
        Args: { p_date: string; p_project_id: string }
        Returns: {
          peak_time_id: string
          required_agents: number
          time_end: string
          time_start: string
        }[]
      }
      get_agent_distribution_status: {
        Args: { p_date: string; p_project_id: string }
        Returns: {
          agents_working: number
          distribution_percent: number
          earliest_shift: string
          hour: string
          latest_shift: string
          total_agents: number
        }[]
      }
      get_agent_monthly_contract_status: {
        Args: { p_agent_id: string; p_end_date: string; p_start_date: string }
        Returns: {
          adjusted_contract_hours: number
          avg_hours_per_day: number
          delta_hours: number
          fulfillment_percent: number
          monthly_contract_hours: number
          sick_days_count: number
          total_net_hours: number
          vacation_days_count: number
          working_days_count: number
        }[]
      }
      get_agent_work_summary: {
        Args: {
          p_agent_id: string
          p_end_date: string
          p_project_id: string
          p_start_date: string
        }
        Returns: {
          actual_hours: number
          date: string
          delta_hours: number
          end_time: string
          is_sick: boolean
          is_vacation: boolean
          planned_hours: number
          shift_type: string
          start_time: string
          status: string
        }[]
      }
      get_agents_for_teamleader: {
        Args: never
        Returns: {
          agent_email: string
          agent_id: string
          agent_name: string
          plus_minus_hours: number
          remaining_vacation_days: number
        }[]
      }
      get_available_agents_for_shift: {
        Args: { p_shift_id: string }
        Returns: {
          agent_id: string
          agent_name: string
          conflict_reason: string
          priority_score: number
        }[]
      }
      get_current_user_id: { Args: never; Returns: string }
      get_current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      get_current_work_session: {
        Args: { agent_user_id: string }
        Returns: {
          agent_id: string
          current_pause_start: string
          date: string
          delta_hours: number
          end_time: string
          gross_hours: number
          id: string
          net_hours: number
          pause_large_end: string
          pause_large_start: string
          pause_large_total_minutes: number
          pause_small_end: string
          pause_small_start: string
          pause_small_total_minutes: number
          planned_hours: number
          project_id: string
          start_time: string
          status: string
        }[]
      }
      get_pause_history: {
        Args: { p_session_id: string }
        Returns: {
          duration_display: string
          duration_seconds: number
          end_time: string
          is_active: boolean
          pause_number: number
          pause_type: string
          start_time: string
        }[]
      }
      get_profile_name: {
        Args: { profile_id: string }
        Returns: {
          name: string
        }[]
      }
      get_shift_coverage: {
        Args: {
          p_date: string
          p_end_time: string
          p_project_id: string
          p_start_time: string
        }
        Returns: {
          active_agents: number
          coverage_percent: number
          required_agents: number
        }[]
      }
      get_shift_coverage_status: {
        Args: { p_date: string; p_project_id: string }
        Returns: {
          assigned_agents: number
          available_agents: number
          coverage_percent: number
          end_time: string
          required_agents: number
          shift_id: string
          start_time: string
          status: string
        }[]
      }
      get_shift_times: {
        Args: { shift_type: string }
        Returns: {
          end_time: string
          start_time: string
        }[]
      }
      get_team_monthly_contract_status: {
        Args: { p_end_date: string; p_project_id: string; p_start_date: string }
        Returns: {
          adjusted_contract_hours: number
          agent_id: string
          agent_name: string
          delta_hours: number
          fulfillment_percent: number
          monthly_contract_hours: number
          sick_days_count: number
          total_net_hours: number
          vacation_days_count: number
        }[]
      }
      get_team_sessions_today: {
        Args: never
        Returns: {
          agent_id: string
          agent_name: string
          current_pause_start: string
          delta_hours: number
          end_time: string
          gross_hours: number
          large_pauses: Json
          net_hours: number
          pause_large_total_minutes: number
          pause_small_total_minutes: number
          planned_hours: number
          session_id: string
          small_pauses: Json
          start_time: string
          status: string
        }[]
      }
      get_team_work_status: {
        Args: { p_date?: string }
        Returns: {
          actual_end_time: string
          actual_hours: number
          actual_start_time: string
          agent_id: string
          agent_name: string
          is_day_off: boolean
          is_sick: boolean
          planned_hours: number
          shift_end: string
          shift_start: string
          shift_type: string
          sick_reason: string
          status: string
        }[]
      }
      get_team_work_summary: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: {
          agent_id: string
          agent_name: string
          sessions_count: number
          total_actual_hours: number
          total_delta_hours: number
          total_planned_hours: number
        }[]
      }
      get_teamleader_agents_summary: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: {
          agent_id: string
          agent_name: string
          fulfillment_rate: number
          sessions_count: number
          total_actual_hours: number
          total_delta_hours: number
          total_planned_hours: number
        }[]
      }
      get_teamleader_live_status: {
        Args: { p_date?: string }
        Returns: {
          agent_id: string
          agent_name: string
          current_pause_start: string
          delta_hours: number
          end_time: string
          gross_hours: number
          is_sick: boolean
          net_hours: number
          pause_large_total_minutes: number
          pause_small_total_minutes: number
          planned_hours: number
          project_id: string
          project_name: string
          shift_end: string
          shift_start: string
          shift_type: string
          start_time: string
          status: string
        }[]
      }
      get_teamleader_plan_vs_actual: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: {
          agent_id: string
          agent_name: string
          planned_work_days: number
          sessions_count: number
          sick_days: number
          total_actual_hours: number
          total_delta_hours: number
          total_planned_hours: number
          total_productive_hours: number
          vacation_days: number
        }[]
      }
      get_user_role: {
        Args: { user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_weekly_schedule_coverage_status: {
        Args: { p_date: string; p_project_id: string }
        Returns: {
          assigned_agents: number
          available_agents: number
          coverage_percent: number
          end_time: string
          required_agents: number
          shift_id: string
          start_time: string
          status: string
        }[]
      }
      get_wmf_live_status: {
        Args: { p_date?: string; p_project_id: string }
        Returns: {
          agent_id: string
          agent_name: string
          current_pause_start: string
          delta_hours: number
          end_time: string
          gross_hours: number
          is_sick: boolean
          large_pauses: Json
          net_hours: number
          pause_large_total_minutes: number
          pause_small_total_minutes: number
          planned_hours: number
          session_id: string
          shift_end: string
          shift_start: string
          shift_type: string
          small_pauses: Json
          start_time: string
          status: string
        }[]
      }
      get_work_corrections_for_project: {
        Args: { p_days_back?: number; p_project_id: string }
        Returns: {
          action_type: string
          agent_id: string
          agent_name: string
          created_at: string
          id: string
          modified_by_id: string
          modified_by_name: string
          new_values: Json
          old_values: Json
          reason: string
          session_date: string
        }[]
      }
      get_work_summary: {
        Args: { p_agent_id: string; p_end_date: string; p_start_date: string }
        Returns: {
          avg_actual_hours: number
          avg_planned_hours: number
          total_actual_hours: number
          total_delta_hours: number
          total_planned_hours: number
          total_sessions: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_agent_for_project: { Args: { project_uuid: string }; Returns: boolean }
      is_agent_in_teamleader_projects: {
        Args: { agent_user_id: string }
        Returns: boolean
      }
      is_agent_in_wmf_projects: {
        Args: { agent_user_id: string }
        Returns: boolean
      }
      is_hr: { Args: never; Returns: boolean }
      is_teamleader_for_project: {
        Args: { project_uuid: string }
        Returns: boolean
      }
      is_wmf: { Args: never; Returns: boolean }
      is_wmf_for_project: { Args: { project_uuid: string }; Returns: boolean }
      log_work_correction: {
        Args: {
          p_action_type?: string
          p_new_values: Json
          p_old_values: Json
          p_session_id: string
          p_teamleader_id: string
        }
        Returns: string
      }
      mark_agent_sick: {
        Args: { p_agent_id: string; p_date: string; p_reason?: string }
        Returns: string
      }
      unmark_agent_sick: {
        Args: { p_agent_id: string; p_date: string }
        Returns: boolean
      }
      update_all_vacation_accruals: { Args: never; Returns: undefined }
      update_work_session_with_audit:
        | {
            Args: {
              p_end_time?: string
              p_pause_large_end?: string
              p_pause_large_start?: string
              p_pause_small_end?: string
              p_pause_small_start?: string
              p_session_id: string
              p_start_time?: string
              p_status?: string
              p_teamleader_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              p_end_time?: string
              p_pause_large_total_minutes?: number
              p_pause_small_total_minutes?: number
              p_reason?: string
              p_session_id: string
              p_start_time?: string
              p_teamleader_id: string
            }
            Returns: boolean
          }
    }
    Enums: {
      app_role: "hr" | "teamleader" | "agent"
      shift_swap_status:
        | "pending"
        | "approved_by_target"
        | "approved_by_wmf"
        | "rejected"
        | "cancelled"
      user_role: "HR" | "TEAMLEADER" | "AGENT" | "WMF"
      vacation_status: "requested" | "approved" | "rejected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["hr", "teamleader", "agent"],
      shift_swap_status: [
        "pending",
        "approved_by_target",
        "approved_by_wmf",
        "rejected",
        "cancelled",
      ],
      user_role: ["HR", "TEAMLEADER", "AGENT", "WMF"],
      vacation_status: ["requested", "approved", "rejected"],
    },
  },
} as const
