export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      command_log: {
        Row: {
          command_id: string;
          command_type: string;
          created_at: string;
          result: NonNullable<Json>;
          session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          command_id: string;
          command_type: string;
          created_at?: string;
          result: NonNullable<Json>;
          session_id: string;
          user_id: string;
        };
        Update: {
          command_id?: string;
          command_type?: string;
          created_at?: string;
          result?: NonNullable<Json>;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "command_log_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      karaoke_sessions: {
        Row: {
          allow_duplicate_songs: boolean;
          channel_epoch: number;
          created_at: string;
          created_by: string;
          ended_at: string | null;
          expires_at: string;
          id: string;
          joining_locked: boolean;
          last_activity_at: string;
          max_active_per_guest: number;
          name: string;
          reservations_locked: boolean;
          revision: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          allow_duplicate_songs?: boolean;
          channel_epoch?: number;
          created_at?: string;
          created_by: string;
          ended_at?: string | null;
          expires_at?: string;
          id?: string;
          joining_locked?: boolean;
          last_activity_at?: string;
          max_active_per_guest?: number;
          name: string;
          reservations_locked?: boolean;
          revision?: number;
          status?: string;
        };
        Update: {
          allow_duplicate_songs?: boolean;
          channel_epoch?: number;
          created_at?: string;
          created_by?: string;
          ended_at?: string | null;
          expires_at?: string;
          id?: string;
          joining_locked?: boolean;
          last_activity_at?: string;
          max_active_per_guest?: number;
          name?: string;
          reservations_locked?: boolean;
          revision?: number;
          status?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          bucket: string;
          count: number;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          count?: number;
          window_start?: string;
        };
        Update: {
          bucket?: string;
          count?: number;
          window_start?: string;
        };
        Relationships: [];
      };
      session_members: {
        Row: {
          display_name: string;
          id: string;
          joined_at: string;
          last_seen_at: string;
          left_at: string | null;
          removed_at: string | null;
          role: string;
          session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          display_name: string;
          id?: string;
          joined_at?: string;
          last_seen_at?: string;
          left_at?: string | null;
          removed_at?: string | null;
          role: string;
          session_id: string;
          user_id: string;
        };
        Update: {
          display_name?: string;
          id?: string;
          joined_at?: string;
          last_seen_at?: string;
          left_at?: string | null;
          removed_at?: string | null;
          role?: string;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_members_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_pairings: {
        Row: {
          code_version: number;
          host_claim_expires_at: string;
          host_claim_version: number;
          pin: string;
          pin_expires_at: string;
          room_version: number;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_version?: number;
          host_claim_expires_at?: string;
          host_claim_version?: number;
          pin: string;
          pin_expires_at?: string;
          room_version?: number;
          session_id: string;
        };
        Update: {
          code_version?: number;
          host_claim_expires_at?: string;
          host_claim_version?: number;
          pin?: string;
          pin_expires_at?: string;
          room_version?: number;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_pairings_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      cmd_claim_host: {
        Args: {
          p_command: string;
          p_display_name: string;
          p_session: string;
          p_user: string;
          p_version: number;
        };
        Returns: Json;
      };
      cmd_create_session: {
        Args: {
          p_command: string;
          p_ip: string;
          p_name: string;
          p_user: string;
        };
        Returns: Json;
      };
      cmd_end_session: {
        Args: { p_command: string; p_session: string; p_user: string };
        Returns: Json;
      };
      cmd_join_session: {
        Args: {
          p_command: string;
          p_display_name: string;
          p_ip: string;
          p_pin?: string;
          p_session?: string;
          p_user: string;
          p_version?: number;
        };
        Returns: Json;
      };
      cmd_leave_session: {
        Args: { p_command: string; p_session: string; p_user: string };
        Returns: Json;
      };
      cmd_new_host_code: {
        Args: { p_command: string; p_session: string; p_user: string };
        Returns: Json;
      };
      cmd_remove_member: {
        Args: {
          p_command: string;
          p_member: string;
          p_session: string;
          p_user: string;
        };
        Returns: Json;
      };
      cmd_rename_member: {
        Args: {
          p_command: string;
          p_display_name: string;
          p_member: string;
          p_session: string;
          p_user: string;
        };
        Returns: Json;
      };
      cmd_rotate_code: {
        Args: { p_command: string; p_session: string; p_user: string };
        Returns: Json;
      };
      cmd_update_session: {
        Args: {
          p_changes: Json;
          p_command: string;
          p_session: string;
          p_user: string;
        };
        Returns: Json;
      };
      get_session_pairing: {
        Args: { p_session: string; p_user: string };
        Returns: Json;
      };
      get_session_snapshot: {
        Args: { p_as_display: boolean; p_session: string; p_user: string };
        Returns: Json;
      };
      touch_session_member: {
        Args: { p_as_display: boolean; p_session: string; p_user: string };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
