
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "business_hours": {
                  Row: {
                    "closes_at": string,"opens_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_at": string,"opens_at": string,"weekday": number
                  }
                  Update: {
                    "closes_at"?: string,"opens_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    
                  ]
                },"companies": {
                  Row: {
                    "contact_person": string | null,"created_at": string,"email": string | null,"id": number,"is_active": boolean,"name": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: never,"is_active"?: boolean,"name": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: never,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"data": NonNullable<Json>,"id": number,"last_error": string | null,"retry_at": string,"sent_at": string | null,"template": string,"to_email": string,"to_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"last_error"?: string | null,"retry_at"?: string,"sent_at"?: string | null,"template": string,"to_email": string,"to_name"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"last_error"?: string | null,"retry_at"?: string,"sent_at"?: string | null,"template"?: string,"to_email"?: string,"to_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"holidays": {
                  Row: {
                    "date": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"name": string
                  }
                  Update: {
                    "date"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "company_id": number | null,"completed_tours": NonNullable<Json>,"created_at": string,"email": string,"font_size": string,"id": string,"is_active": boolean,"is_client_admin": boolean,"muted_emails": (string)[],"name": string,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: number | null,"completed_tours"?: NonNullable<Json>,"created_at"?: string,"email": string,"font_size"?: string,"id": string,"is_active"?: boolean,"is_client_admin"?: boolean,"muted_emails"?: (string)[],"name": string,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: number | null,"completed_tours"?: NonNullable<Json>,"created_at"?: string,"email"?: string,"font_size"?: string,"id"?: string,"is_active"?: boolean,"is_client_admin"?: boolean,"muted_emails"?: (string)[],"name"?: string,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "code": string | null,"company_id": number,"created_at": string,"description": string | null,"id": number,"is_active": boolean,"name": string,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"company_id": number,"created_at"?: string,"description"?: string | null,"id"?: never,"is_active"?: boolean,"name": string,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "code"?: string | null,"company_id"?: number,"created_at"?: string,"description"?: string | null,"id"?: never,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_views": {
                  Row: {
                    "created_at": string,"filters": NonNullable<Json>,"id": number,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filters": NonNullable<Json>,"id"?: never,"name": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"filters"?: NonNullable<Json>,"id"?: never,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_views_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sla_policies": {
                  Row: {
                    "business_hours": boolean,"priority": Database["public"]['Enums']["ticket_priority"],"resolution_minutes": number,"response_minutes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_hours"?: boolean,"priority": Database["public"]['Enums']["ticket_priority"],"resolution_minutes": number,"response_minutes": number,"updated_at"?: string
                  }
                  Update: {
                    "business_hours"?: boolean,"priority"?: Database["public"]['Enums']["ticket_priority"],"resolution_minutes"?: number,"response_minutes"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sla_settings": {
                  Row: {
                    "at_risk_threshold": number,"auto_close_days": number,"id": boolean,"reminder_times": (string)[],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_risk_threshold"?: number,"auto_close_days"?: number,"id"?: boolean,"reminder_times"?: (string)[],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "at_risk_threshold"?: number,"auto_close_days"?: number,"id"?: boolean,"reminder_times"?: (string)[],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ticket_activities": {
                  Row: {
                    "created_at": string,"id": number,"properties": Json | null,"ticket_id": number,"type": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"properties"?: Json | null,"ticket_id": number,"type": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"properties"?: Json | null,"ticket_id"?: number,"type"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_activities_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_activities_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_attachments": {
                  Row: {
                    "comment_id": number | null,"created_at": string,"display_name": string,"extension": string,"id": number,"mime_type": string,"path": string,"sequence": number,"size": number,"ticket_id": number,"user_id": string,"work_log_id": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id"?: number | null,"created_at"?: string,"display_name": string,"extension": string,"id"?: never,"mime_type": string,"path": string,"sequence": number,"size": number,"ticket_id": number,"user_id"?: string,"work_log_id"?: number | null
                  }
                  Update: {
                    "comment_id"?: number | null,"created_at"?: string,"display_name"?: string,"extension"?: string,"id"?: never,"mime_type"?: string,"path"?: string,"sequence"?: number,"size"?: number,"ticket_id"?: number,"user_id"?: string,"work_log_id"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_attachments_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "ticket_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_attachments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_attachments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_attachments_work_log_id_fkey"
      columns: ["work_log_id"]
isOneToOne: false
      referencedRelation: "ticket_work_logs"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_comments": {
                  Row: {
                    "body": string,"created_at": string,"id": number,"is_internal": boolean,"ticket_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: never,"is_internal"?: boolean,"ticket_id": number,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: never,"is_internal"?: boolean,"ticket_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_comments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_entry_views": {
                  Row: {
                    "entry_id": number,"entry_type": string,"id": number,"seen_at": string,"ticket_id": number,"ticket_status": Database["public"]['Enums']["ticket_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "entry_id": number,"entry_type": string,"id"?: never,"seen_at"?: string,"ticket_id": number,"ticket_status": Database["public"]['Enums']["ticket_status"],"user_id": string
                  }
                  Update: {
                    "entry_id"?: number,"entry_type"?: string,"id"?: never,"seen_at"?: string,"ticket_id"?: number,"ticket_status"?: Database["public"]['Enums']["ticket_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_entry_views_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_entry_views_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_work_log_reads": {
                  Row: {
                    "last_read_at": string,"ticket_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_read_at"?: string,"ticket_id": number,"user_id": string
                  }
                  Update: {
                    "last_read_at"?: string,"ticket_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_work_log_reads_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_work_log_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_work_logs": {
                  Row: {
                    "body": string,"created_at": string,"id": number,"ticket_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: never,"ticket_id": number,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: never,"ticket_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_work_logs_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_work_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "assignee_id": string | null,"at_risk_notified_at": string | null,"category": Database["public"]['Enums']["ticket_category"],"client_reminded_at": string | null,"client_reminded_status": Database["public"]['Enums']["ticket_status"] | null,"closed_at": string | null,"company_id": number,"created_at": string,"description": string,"environment": Database["public"]['Enums']["ticket_environment"],"first_responded_at": string | null,"id": number,"last_attachment_sequence": number,"merged_into_id": number | null,"paused_at": string | null,"paused_business_minutes": number,"paused_minutes": number,"priority": Database["public"]['Enums']["ticket_priority"],"project_id": number,"reference": string,"reporter_id": string,"resolution_breached_at": string | null,"resolution_due_at": string,"resolution_type": Database["public"]['Enums']["ticket_resolution_type"] | null,"resolved_at": string | null,"response_breached_at": string | null,"response_due_at": string,"status": Database["public"]['Enums']["ticket_status"],"steps_to_reproduce": string | null,"title": string,"updated_at": string,"resolution_progress": number | null,"sla_state": string | null
                  }
                  ComputedFields: "resolution_progress" | "sla_state"
                  Insert: {
                    "assignee_id"?: string | null,"at_risk_notified_at"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"],"client_reminded_at"?: string | null,"client_reminded_status"?: Database["public"]['Enums']["ticket_status"] | null,"closed_at"?: string | null,"company_id": number,"created_at"?: string,"description": string,"environment"?: Database["public"]['Enums']["ticket_environment"],"first_responded_at"?: string | null,"id"?: never,"last_attachment_sequence"?: number,"merged_into_id"?: number | null,"paused_at"?: string | null,"paused_business_minutes"?: number,"paused_minutes"?: number,"priority": Database["public"]['Enums']["ticket_priority"],"project_id": number,"reference": string,"reporter_id"?: string,"resolution_breached_at"?: string | null,"resolution_due_at": string,"resolution_type"?: Database["public"]['Enums']["ticket_resolution_type"] | null,"resolved_at"?: string | null,"response_breached_at"?: string | null,"response_due_at": string,"status"?: Database["public"]['Enums']["ticket_status"],"steps_to_reproduce"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_id"?: string | null,"at_risk_notified_at"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"],"client_reminded_at"?: string | null,"client_reminded_status"?: Database["public"]['Enums']["ticket_status"] | null,"closed_at"?: string | null,"company_id"?: number,"created_at"?: string,"description"?: string,"environment"?: Database["public"]['Enums']["ticket_environment"],"first_responded_at"?: string | null,"id"?: never,"last_attachment_sequence"?: number,"merged_into_id"?: number | null,"paused_at"?: string | null,"paused_business_minutes"?: number,"paused_minutes"?: number,"priority"?: Database["public"]['Enums']["ticket_priority"],"project_id"?: number,"reference"?: string,"reporter_id"?: string,"resolution_breached_at"?: string | null,"resolution_due_at"?: string,"resolution_type"?: Database["public"]['Enums']["ticket_resolution_type"] | null,"resolved_at"?: string | null,"response_breached_at"?: string | null,"response_due_at"?: string,"status"?: Database["public"]['Enums']["ticket_status"],"steps_to_reproduce"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_merged_into_id_fkey"
      columns: ["merged_into_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "claim_emails":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"created_at": string,
"data": NonNullable<Json>,
"id": number,
"last_error": string | null,
"retry_at": string,
"sent_at": string | null,
"template": string,
"to_email": string,
"to_name": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "email_outbox"
        isOneToOne: false
        isSetofReturn: true
      } },
"complete_tour":
{ Args: { "p_tour": string }; Returns: undefined
                           },
"finish_email":
{ Args: { "p_error"?: string,"p_id": number }; Returns: undefined
                           },
"mark_entries_seen":
{ Args: { "p_keys": (string)[],"p_ticket_id": number }; Returns: number
                           },
"mark_work_logs_read":
{ Args: { "p_ticket_id": number }; Returns: undefined
                           },
"merge_ticket":
{ Args: { "p_into_id": number,"p_ticket_id": number }; Returns: undefined
                           },
"resolution_progress":
{ Args: { "t": Omit<Database["public"]['Tables']["tickets"]['Row'], Database["public"]['Tables']["tickets"]['ComputedFields']> }; Returns: number
                           },
"respond_to_resolution":
{ Args: { "p_accept": boolean,"p_message"?: string,"p_ticket_id": number }; Returns: undefined
                           },
"scheduled_job_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"sla_state":
{ Args: { "t": Omit<Database["public"]['Tables']["tickets"]['Row'], Database["public"]['Tables']["tickets"]['ComputedFields']> }; Returns: string
                           },
"unmerge_ticket":
{ Args: { "p_ticket_id": number }; Returns: undefined
                           }
          }
          Enums: {
            "ticket_category": "bug"|"error"|"performance"|"data_issue"|"access"|"other","ticket_environment": "production"|"staging"|"development","ticket_priority": "critical"|"high"|"medium"|"low","ticket_resolution_type": "code_change"|"data_fix"|"not_related","ticket_status": "open"|"acknowledged"|"in_progress"|"pending_client"|"resolved"|"closed"|"reopened","user_role": "admin"|"internal"|"client"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "ticket_category": ["bug", "error", "performance", "data_issue", "access", "other"],"ticket_environment": ["production", "staging", "development"],"ticket_priority": ["critical", "high", "medium", "low"],"ticket_resolution_type": ["code_change", "data_fix", "not_related"],"ticket_status": ["open", "acknowledged", "in_progress", "pending_client", "resolved", "closed", "reopened"],"user_role": ["admin", "internal", "client"]
          }
        }
} as const
