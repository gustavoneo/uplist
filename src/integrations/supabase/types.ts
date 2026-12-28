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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activation_history_dismissals: {
        Row: {
          created_at: string
          entry_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          user_id?: string
        }
        Relationships: []
      }
      activation_sale_orders: {
        Row: {
          amount_cents: number
          app_name: string
          app_slug: string
          created_at: string
          customer_name: string
          customer_phone: string
          device_key: string
          expires_at: string
          external_id: string | null
          hidden_at: string | null
          id: string
          mac: string
          owner_id: string
          owner_notified_at: string | null
          owner_notify_claimed_at: string | null
          pix_code: string | null
          request_id: string
          status: string
          supplier_order_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          app_name: string
          app_slug: string
          created_at?: string
          customer_name?: string
          customer_phone?: string
          device_key?: string
          expires_at?: string
          external_id?: string | null
          hidden_at?: string | null
          id?: string
          mac: string
          owner_id: string
          owner_notified_at?: string | null
          owner_notify_claimed_at?: string | null
          pix_code?: string | null
          request_id: string
          status?: string
          supplier_order_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          app_name?: string
          app_slug?: string
          created_at?: string
          customer_name?: string
          customer_phone?: string
          device_key?: string
          expires_at?: string
          external_id?: string | null
          hidden_at?: string | null
          id?: string
          mac?: string
          owner_id?: string
          owner_notified_at?: string | null
          owner_notify_claimed_at?: string | null
          pix_code?: string | null
          request_id?: string
          status?: string
          supplier_order_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activation_sale_orders_supplier_order_id_fkey"
            columns: ["supplier_order_id"]
            isOneToOne: false
            referencedRelation: "activation_supplier_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      activation_supplier_orders: {
        Row: {
          activated_at: string | null
          activation_expires_at: string | null
          activation_status: string
          amount: number | null
          app_name: string
          app_slug: string
          created_at: string
          customer_name: string
          customer_phone: string
          hidden_at: string | null
          id: string
          mac: string
          payment_expires_at: string | null
          payment_status: string
          payment_url: string | null
          pix_code: string | null
          pix_qr_code: string | null
          request_id: string
          sale_price: number
          supplier_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activation_expires_at?: string | null
          activation_status?: string
          amount?: number | null
          app_name: string
          app_slug: string
          created_at?: string
          customer_name?: string
          customer_phone?: string
          hidden_at?: string | null
          id?: string
          mac: string
          payment_expires_at?: string | null
          payment_status?: string
          payment_url?: string | null
          pix_code?: string | null
          pix_qr_code?: string | null
          request_id: string
          sale_price: number
          supplier_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          activation_expires_at?: string | null
          activation_status?: string
          amount?: number | null
          app_name?: string
          app_slug?: string
          created_at?: string
          customer_name?: string
          customer_phone?: string
          hidden_at?: string | null
          id?: string
          mac?: string
          payment_expires_at?: string | null
          payment_status?: string
          payment_url?: string | null
          pix_code?: string | null
          pix_qr_code?: string | null
          request_id?: string
          sale_price?: number
          supplier_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          image_url: string | null
          published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string
          id?: string
          image_url?: string | null
          published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          image_url?: string | null
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_area_settings: {
        Row: {
          area: string
          enabled: boolean
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          area: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string
        }
        Update: {
          area?: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      admin_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          resource: string
          resource_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          resource: string
          resource_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          resource?: string
          resource_id?: string
        }
        Relationships: []
      }
      admin_system_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string
          value?: string
        }
        Relationships: []
      }
      admin_user_features: {
        Row: {
          area: string
          enabled: boolean
          updated_at: string
          updated_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          enabled: boolean
          updated_at?: string
          updated_by?: string
          user_id: string
        }
        Update: {
          area?: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_user_features_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      central_renewal_state: {
        Row: {
          created_at: string
          id: boolean
          observed_at: string
          renewals_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          observed_at?: string
          renewals_enabled?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: boolean
          observed_at?: string
          renewals_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          id: string
          name: string
          notes: string | null
          person_key: string | null
          reseller_id: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          person_key?: string | null
          reseller_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          person_key?: string | null
          reseller_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      devices: {
        Row: {
          app_id: string
          created_at: string
          customer_id: string
          device_key: string | null
          id: string
          last_access: string | null
          legacy_id: string | null
          mac: string
          notes: string | null
          reseller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          created_at?: string
          customer_id: string
          device_key?: string | null
          id?: string
          last_access?: string | null
          legacy_id?: string | null
          mac: string
          notes?: string | null
          reseller_id?: string
          updated_at?: string
        }
        Update: {
          app_id?: string
          created_at?: string
          customer_id?: string
          device_key?: string | null
          id?: string
          last_access?: string | null
          legacy_id?: string | null
          mac?: string
          notes?: string | null
          reseller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_usage_daily: {
        Row: {
          area: string
          day: string
          last_used_at: string
          user_id: string
          visits: number
        }
        ComputedFields: never
        Insert: {
          area: string
          day?: string
          last_used_at?: string
          user_id: string
          visits?: number
        }
        Update: {
          area?: string
          day?: string
          last_used_at?: string
          user_id?: string
          visits?: number
        }
        Relationships: [
          {
            foreignKeyName: "feature_usage_daily_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      own_dns: {
        Row: {
          created_at: string
          id: string
          legacy_id: string | null
          name: string
          reseller_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          legacy_id?: string | null
          name: string
          reseller_id?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          legacy_id?: string | null
          name?: string
          reseller_id?: string
          url?: string
        }
        Relationships: []
      }
      owner_integration_secrets: {
        Row: {
          provider: string
          token_ciphertext: string
          token_hint: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          provider: string
          token_ciphertext: string
          token_hint: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          provider?: string
          token_ciphertext?: string
          token_hint?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      panel_connections: {
        Row: {
          connected_at: string
          id: string
          panel_id: string
          session_ciphertext: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string
          id?: string
          panel_id: string
          session_ciphertext: string
          user_id: string
        }
        Update: {
          connected_at?: string
          id?: string
          panel_id?: string
          session_ciphertext?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "panel_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      panel_credentials: {
        Row: {
          connection_id: string
          password_ciphertext: string
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          password_ciphertext: string
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          connection_id?: string
          password_ciphertext?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "panel_credentials_connection_id_user_id_fkey"
            columns: ["connection_id", "user_id"]
            isOneToOne: false
            referencedRelation: "panel_servers"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      panel_servers: {
        Row: {
          connected_at: string | null
          created_at: string
          engine: string
          id: string
          name: string
          panel_url: string
          session_binding: string | null
          session_ciphertext: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          created_at?: string
          engine: string
          id?: string
          name: string
          panel_url: string
          session_binding?: string | null
          session_ciphertext?: string | null
          user_id: string
        }
        Update: {
          connected_at?: string | null
          created_at?: string
          engine?: string
          id?: string
          name?: string
          panel_url?: string
          session_binding?: string | null
          session_ciphertext?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "panel_servers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      panel_sync_state: {
        Row: {
          claim_id: string | null
          connection_id: string
          health: Json | null
          next_sync_at: string | null
          recovery_after: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_id?: string | null
          connection_id: string
          health?: Json | null
          next_sync_at?: string | null
          recovery_after?: string | null
          user_id: string
        }
        Update: {
          claim_id?: string | null
          connection_id?: string
          health?: Json | null
          next_sync_at?: string | null
          recovery_after?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "panel_sync_state_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "panel_servers"
            referencedColumns: ["id"]
          },
        ]
      }
      playlists: {
        Row: {
          created_at: string
          device_id: string
          id: string
          legacy_id: string | null
          locked: boolean
          name: string
          pin: string | null
          reseller_id: string
          status: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          legacy_id?: string | null
          locked?: boolean
          name?: string
          pin?: string | null
          reseller_id?: string
          status?: string
          updated_at?: string
          url?: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          legacy_id?: string | null
          locked?: boolean
          name?: string
          pin?: string | null
          reseller_id?: string
          status?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "playlists_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          license_cache: Json | null
          license_checked_at: string | null
          license_token: string | null
          migrated_to_relational: boolean
          paid_until: string | null
          phone: string | null
          phone_code_sent_at: string | null
          phone_verification_id: string | null
          phone_verified_at: string | null
          plan_status: string
          trial_ends_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          license_cache?: Json | null
          license_checked_at?: string | null
          license_token?: string | null
          migrated_to_relational?: boolean
          paid_until?: string | null
          phone?: string | null
          phone_code_sent_at?: string | null
          phone_verification_id?: string | null
          phone_verified_at?: string | null
          plan_status?: string
          trial_ends_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          license_cache?: Json | null
          license_checked_at?: string | null
          license_token?: string | null
          migrated_to_relational?: boolean
          paid_until?: string | null
          phone?: string | null
          phone_code_sent_at?: string | null
          phone_verification_id?: string | null
          phone_verified_at?: string | null
          plan_status?: string
          trial_ends_at?: string
        }
        Relationships: []
      }
      reseller_accounts: {
        Row: {
          archived_at: string | null
          contact_phone: string | null
          created_at: string
          display_name: string | null
          id: string
          master_id: string
          notes: string | null
          plan: string
          reseller_id: string
          status: string
          trial_until: string | null
          updated_at: string
          valid_until: string | null
          reseller_in_trial: boolean | null
        }
        ComputedFields: "reseller_in_trial"
        Insert: {
          archived_at?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          master_id: string
          notes?: string | null
          plan?: string
          reseller_id: string
          status?: string
          trial_until?: string | null
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          archived_at?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          master_id?: string
          notes?: string | null
          plan?: string
          reseller_id?: string
          status?: string
          trial_until?: string | null
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_accounts_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_client_pix_orders: {
        Row: {
          account_id: string
          amount_cents: number
          client_id: string
          created_at: string
          external_id: string | null
          id: string
          master_id: string
          paid_at: string | null
          pix_code: string | null
          pix_expires_at: string
          plan: string
          request_id: string
          result: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_cents: number
          client_id: string
          created_at?: string
          external_id?: string | null
          id?: string
          master_id: string
          paid_at?: string | null
          pix_code?: string | null
          pix_expires_at: string
          plan: string
          request_id: string
          result?: Json | null
          status?: string
        }
        Update: {
          account_id?: string
          amount_cents?: number
          client_id?: string
          created_at?: string
          external_id?: string | null
          id?: string
          master_id?: string
          paid_at?: string | null
          pix_code?: string | null
          pix_expires_at?: string
          plan?: string
          request_id?: string
          result?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_client_pix_orders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "reseller_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reseller_client_pix_orders_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_credit_orders: {
        Row: {
          amount_cents: number
          created_at: string
          credits_count: number
          external_id: string | null
          id: string
          master_id: string
          paid_at: string | null
          payment_provider: string | null
          pix_code: string | null
          pix_expires_at: string | null
          request_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          credits_count: number
          external_id?: string | null
          id?: string
          master_id: string
          paid_at?: string | null
          payment_provider?: string | null
          pix_code?: string | null
          pix_expires_at?: string | null
          request_id?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          credits_count?: number
          external_id?: string | null
          id?: string
          master_id?: string
          paid_at?: string | null
          payment_provider?: string | null
          pix_code?: string | null
          pix_expires_at?: string | null
          request_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_credit_orders_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_credit_pricing_settings: {
        Row: {
          discount_tiers: NonNullable<Json>
          id: boolean
          unit_price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          discount_tiers?: NonNullable<Json>
          id?: boolean
          unit_price_cents?: number
          updated_at?: string
        }
        Update: {
          discount_tiers?: NonNullable<Json>
          id?: boolean
          unit_price_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      reseller_credit_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          description: string | null
          id: string
          master_id: string
          operation: string
          reference_id: string | null
          request_id: string | null
          requested_plan: string | null
          resulting_valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          description?: string | null
          id?: string
          master_id: string
          operation: string
          reference_id?: string | null
          request_id?: string | null
          requested_plan?: string | null
          resulting_valid_until?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          description?: string | null
          id?: string
          master_id?: string
          operation?: string
          reference_id?: string | null
          request_id?: string | null
          requested_plan?: string | null
          resulting_valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_credit_transactions_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_credit_wallets: {
        Row: {
          balance: number
          created_at: string
          id: string
          master_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          master_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          master_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_credit_wallets_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: true
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_invites: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          invitee_id: string
          master_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          invitee_id: string
          master_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          invitee_id?: string
          master_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_invites_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_master_credit_prices: {
        Row: {
          master_id: string
          price_tiers: NonNullable<Json>
          unit_price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          master_id: string
          price_tiers?: NonNullable<Json>
          unit_price_cents: number
          updated_at?: string
        }
        Update: {
          master_id?: string
          price_tiers?: NonNullable<Json>
          unit_price_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_master_credit_prices_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: true
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_master_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by: string
          email: string
          expires_at: string
          hidden_at: string | null
          id: string
          invited_user_id: string | null
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by: string
          email: string
          expires_at?: string
          hidden_at?: string | null
          id?: string
          invited_user_id?: string | null
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          hidden_at?: string | null
          id?: string
          invited_user_id?: string | null
          status?: string
          token_hash?: string
        }
        Relationships: []
      }
      reseller_master_pix_settings: {
        Row: {
          enabled: boolean
          master_id: string
          plan_benefits: NonNullable<Json>
          price_master_cents: number | null
          price_pro_cents: number | null
          price_start_cents: number | null
          token_ciphertext: string | null
          token_hint: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          master_id: string
          plan_benefits?: NonNullable<Json>
          price_master_cents?: number | null
          price_pro_cents?: number | null
          price_start_cents?: number | null
          token_ciphertext?: string | null
          token_hint?: string | null
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          master_id?: string
          plan_benefits?: NonNullable<Json>
          price_master_cents?: number | null
          price_pro_cents?: number | null
          price_start_cents?: number | null
          token_ciphertext?: string | null
          token_hint?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_master_pix_settings_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: true
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_masters: {
        Row: {
          app_device_limit: number
          contact_phone: string | null
          created_at: string
          created_by: string
          display_name: string | null
          id: string
          parent_master_id: string | null
          referral_code: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_device_limit?: number
          contact_phone?: string | null
          created_at?: string
          created_by?: string
          display_name?: string | null
          id?: string
          parent_master_id?: string | null
          referral_code?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_device_limit?: number
          contact_phone?: string | null
          created_at?: string
          created_by?: string
          display_name?: string | null
          id?: string
          parent_master_id?: string | null
          referral_code?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_masters_parent_master_id_fkey"
            columns: ["parent_master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_referrals: {
        Row: {
          client_id: string
          created_at: string
          master_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          master_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          master_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_referrals_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_registration_links: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          hidden_at: string | null
          id: string
          invited_email: string | null
          invited_user_id: string | null
          kind: string
          master_id: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          hidden_at?: string | null
          id?: string
          invited_email?: string | null
          invited_user_id?: string | null
          kind?: string
          master_id: string
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          hidden_at?: string | null
          id?: string
          invited_email?: string | null
          invited_user_id?: string | null
          kind?: string
          master_id?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_registration_links_master_id_fkey"
            columns: ["master_id"]
            isOneToOne: false
            referencedRelation: "reseller_masters"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_removed_accounts: {
        Row: {
          archived_at: string
          former_master_id: string
          id: string
          plan: string
          record: NonNullable<Json>
          reseller_id: string
          status: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at: string
          former_master_id: string
          id: string
          plan: string
          record: NonNullable<Json>
          reseller_id: string
          status?: string
          valid_until?: string | null
        }
        Update: {
          archived_at?: string
          former_master_id?: string
          id?: string
          plan?: string
          record?: NonNullable<Json>
          reseller_id?: string
          status?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      user_store: {
        Row: {
          key: string
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          user_id: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activation_claim_sale_notice: {
        Args: { _order_id: string }
        Returns: boolean
      }
      activation_finish_sale_notice: {
        Args: { _order_id: string; _sent: boolean }
        Returns: undefined
      }
      activation_hide_order: {
        Args: { _id: string; _kind: string }
        Returns: undefined
      }
      activation_record_sale_payment: {
        Args: {
          _amount_cents: number
          _approved: boolean
          _cancelled: boolean
          _order_id: string
          _owner_id: string
          _payment_id: string
          _pix_code: string
          _request_id: string
        }
        Returns: undefined
      }
      apply_client_changes: { Args: { _changes: Json }; Returns: undefined }
      central_assert_renewals: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      central_set_renewals: {
        Args: { _enabled: boolean; _observed_at: string }
        Returns: undefined
      }
      customer_directory: {
        Args: {
          _app?: string
          _app_ids?: string[]
          _page?: number
          _query?: string
          _size?: number
        }
        Returns: Json
      }
      is_uplist_master: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_uplist_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      master_usage_report: { Args: Record<PropertyKey, never>; Returns: Json }
      record_feature_visit: { Args: { _area: string }; Returns: undefined }
      register_confirmed_activation_customer: {
        Args: { _app_id: string; _order_id: string }
        Returns: string
      }
      reseller_accept_master_invite: {
        Args: { _token: string }
        Returns: string
      }
      reseller_accept_registration_link: {
        Args: { _token: string }
        Returns: string
      }
      reseller_activate: {
        Args: { _account_id: string; _plan: string; _request_id: string }
        Returns: Json
      }
      reseller_activate_for_master: {
        Args: {
          _account_id: string
          _mid: string
          _plan: string
          _request_id: string
        }
        Returns: Json
      }
      reseller_active_master_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      reseller_adjust_credits: {
        Args: {
          _amount: number
          _description: string
          _master_id: string
          _request_id: string
        }
        Returns: number
      }
      reseller_cancel_invite: {
        Args: { _invite_id: string }
        Returns: undefined
      }
      reseller_cancel_master_invite: {
        Args: { _invite_id: string }
        Returns: undefined
      }
      reseller_cancel_registration_link: {
        Args: { _invite_id: string }
        Returns: undefined
      }
      reseller_claim_referral: { Args: { _code: string }; Returns: boolean }
      reseller_client_pix_options: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reseller_client_plan_benefits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reseller_client_record_payment: {
        Args: {
          _amount_cents: number
          _approved: boolean
          _cancelled: boolean
          _expires_at: string
          _order_id: string
          _payment_id: string
          _pix_code: string
        }
        Returns: string
      }
      reseller_client_request_pix: {
        Args: { _plan: string; _request_id: string }
        Returns: string
      }
      reseller_configured_credit_total: {
        Args: {
          _credits: number
          _discount_tiers: Json
          _unit_price_cents: number
        }
        Returns: number
      }
      reseller_confirm_order: { Args: { _order_id: string }; Returns: number }
      reseller_consume_registration_link: {
        Args: {
          _confirmed: string
          _email: string
          _name: string
          _phone: string
          _token: string
          _user_id: string
        }
        Returns: string
      }
      reseller_create_master_invite: {
        Args: { _email: string; _token_hash: string }
        Returns: string
      }
      reseller_create_registration_link:
        | { Args: { _token_hash: string }; Returns: string }
        | { Args: { _kind: string; _token_hash: string }; Returns: string }
      reseller_credit_price_cents: {
        Args: { _credits: number }
        Returns: number
      }
      reseller_credit_pricing: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reseller_delete_master: {
        Args: { _master_id: string }
        Returns: undefined
      }
      reseller_edit_transaction_description: {
        Args: { _description: string; _id: string }
        Returns: undefined
      }
      reseller_in_trial: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["reseller_accounts"]["Row"],
            Database["public"]["Tables"]["reseller_accounts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      reseller_link_referral: {
        Args: { _code: string; _user: string }
        Returns: boolean
      }
      reseller_list_invites: { Args: Record<PropertyKey, never>; Returns: Json }
      reseller_my_parent: { Args: Record<PropertyKey, never>; Returns: Json }
      reseller_my_submasters: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reseller_own_contact_missing: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      reseller_own_master_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      reseller_plan_charge: {
        Args: {
          _acc: Omit<
            Database["public"]["Tables"]["reseller_accounts"]["Row"],
            Database["public"]["Tables"]["reseller_accounts"]["ComputedFields"]
          >
          _plan: string
        }
        Returns: number
      }
      reseller_plan_cost: { Args: { _plan: string }; Returns: number }
      reseller_priced_credit_total: {
        Args: { _credits: number; _unit_price_cents: number }
        Returns: number
      }
      reseller_read_master_invite: { Args: { _token: string }; Returns: Json }
      reseller_read_registration_link: {
        Args: { _token: string }
        Returns: Json
      }
      reseller_record_mp_payment: {
        Args: {
          _amount_cents: number
          _approved: boolean
          _cancelled: boolean
          _expires_at: string
          _order_id: string
          _payment_id: string
          _pix_code: string
          _request_id: string
        }
        Returns: string
      }
      reseller_remove_client: {
        Args: { _account_id: string }
        Returns: undefined
      }
      reseller_remove_registration_invite: {
        Args: { _invite_id: string; _kind: string }
        Returns: undefined
      }
      reseller_request_credits: {
        Args: { _credits: number; _request_id: string }
        Returns: string
      }
      reseller_request_pix: {
        Args: { _credits: number; _request_id: string }
        Returns: string
      }
      reseller_reset_master_credit_price: {
        Args: { _master_id: string }
        Returns: undefined
      }
      reseller_respond_invite: {
        Args: { _accept: boolean; _invite_id: string }
        Returns: string
      }
      reseller_save_credit_pricing: {
        Args: { _discount_tiers: Json; _unit_price_cents: number }
        Returns: undefined
      }
      reseller_send_invite: { Args: { _email: string }; Returns: string }
      reseller_set_master_credit_price: {
        Args: { _master_id: string; _unit_price_cents: number }
        Returns: undefined
      }
      reseller_set_master_credit_tiers: {
        Args: { _master_id: string; _tiers: Json }
        Returns: undefined
      }
      reseller_set_own_contact_phone: {
        Args: { _phone: string }
        Returns: boolean
      }
      reseller_sub_client_directory: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reseller_tier_unit_price: {
        Args: { _credits: number; _tiers: Json }
        Returns: number
      }
      reseller_transfer_credits: {
        Args: { _amount: number; _request_id: string; _sub_id: string }
        Returns: number
      }
      reseller_valid_plan_benefits: {
        Args: { _benefits: Json }
        Returns: boolean
      }
      reserve_panel_sync: {
        Args: { _connection: string; _owner: string; _recovery?: boolean }
        Returns: Json
      }
      uplist_commercial_app_allowed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      uplist_commercial_license: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      uplist_commercial_store_allowed: {
        Args: { _key: string }
        Returns: boolean
      }
      uplist_feature_enabled: { Args: { _area: string }; Returns: boolean }
      uplist_store_write_allowed: { Args: { _key: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
