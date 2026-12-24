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
      app_admins: {
        Row: {
          created_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          detail: NonNullable<Json>;
          entity: string;
          entity_id: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          detail?: NonNullable<Json>;
          entity: string;
          entity_id?: string | null;
          id?: never;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          detail?: NonNullable<Json>;
          entity?: string;
          entity_id?: string | null;
          id?: never;
        };
        Relationships: [];
      };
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
      favorites: {
        Row: {
          created_at: string;
          song_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          song_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          song_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      genres: {
        Row: {
          id: number;
          name: string;
          slug: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          name: string;
          slug: string;
          sort_order?: number;
        };
        Update: {
          id?: never;
          name?: string;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      import_jobs: {
        Row: {
          committed_at: string | null;
          created_at: string;
          created_by: string;
          created_songs: number | null;
          id: string;
          rows: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          committed_at?: string | null;
          created_at?: string;
          created_by: string;
          created_songs?: number | null;
          id?: string;
          rows: NonNullable<Json>;
        };
        Update: {
          committed_at?: string | null;
          created_at?: string;
          created_by?: string;
          created_songs?: number | null;
          id?: string;
          rows?: NonNullable<Json>;
        };
        Relationships: [];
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
      lyrics_tracks: {
        Row: {
          created_at: string;
          document: NonNullable<Json>;
          granularity: string;
          id: string;
          is_active: boolean;
          media_source_id: string;
          offset_ms: number;
          source_format: string;
          source_text: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document: NonNullable<Json>;
          granularity: string;
          id?: string;
          is_active?: boolean;
          media_source_id: string;
          offset_ms?: number;
          source_format: string;
          source_text: string;
          version: number;
        };
        Update: {
          created_at?: string;
          document?: NonNullable<Json>;
          granularity?: string;
          id?: string;
          is_active?: boolean;
          media_source_id?: string;
          offset_ms?: number;
          source_format?: string;
          source_text?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "lyrics_tracks_media_source_id_fkey";
            columns: ["media_source_id"];
            isOneToOne: false;
            referencedRelation: "media_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      media_assets: {
        Row: {
          bucket: string;
          bytes: number;
          created_at: string;
          id: string;
          kind: string;
          media_source_id: string;
          mime_type: string;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          bucket?: string;
          bytes: number;
          created_at?: string;
          id?: string;
          kind: string;
          media_source_id: string;
          mime_type: string;
          path: string;
        };
        Update: {
          bucket?: string;
          bytes?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          media_source_id?: string;
          mime_type?: string;
          path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "media_assets_media_source_id_fkey";
            columns: ["media_source_id"];
            isOneToOne: false;
            referencedRelation: "media_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      media_sources: {
        Row: {
          created_at: string;
          duration_ms: number | null;
          external_ref: string | null;
          id: string;
          mode: string;
          priority: number;
          provider: string;
          rights_record_id: string;
          song_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          duration_ms?: number | null;
          external_ref?: string | null;
          id?: string;
          mode: string;
          priority?: number;
          provider?: string;
          rights_record_id: string;
          song_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          duration_ms?: number | null;
          external_ref?: string | null;
          id?: string;
          mode?: string;
          priority?: number;
          provider?: string;
          rights_record_id?: string;
          song_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "media_sources_rights_record_id_fkey";
            columns: ["rights_record_id"];
            isOneToOne: false;
            referencedRelation: "rights_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_sources_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      media_uploads: {
        Row: {
          completed_at: string | null;
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          media_source_id: string;
          mime_type: string;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          kind: string;
          media_source_id: string;
          mime_type: string;
          path: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          media_source_id?: string;
          mime_type?: string;
          path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "media_uploads_media_source_id_fkey";
            columns: ["media_source_id"];
            isOneToOne: false;
            referencedRelation: "media_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      playbacks: {
        Row: {
          ended_at: string | null;
          id: string;
          media_source_id: string | null;
          played_ms: number | null;
          queue_item_id: string | null;
          session_id: string | null;
          singer_name: string;
          song_id: string;
          started_at: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          ended_at?: string | null;
          id?: string;
          media_source_id?: string | null;
          played_ms?: number | null;
          queue_item_id?: string | null;
          session_id?: string | null;
          singer_name: string;
          song_id: string;
          started_at?: string;
          status?: string;
        };
        Update: {
          ended_at?: string | null;
          id?: string;
          media_source_id?: string | null;
          played_ms?: number | null;
          queue_item_id?: string | null;
          session_id?: string | null;
          singer_name?: string;
          song_id?: string;
          started_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "playbacks_media_source_id_fkey";
            columns: ["media_source_id"];
            isOneToOne: false;
            referencedRelation: "media_sources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playbacks_queue_item_id_fkey";
            columns: ["queue_item_id"];
            isOneToOne: false;
            referencedRelation: "queue_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playbacks_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playbacks_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      queue_items: {
        Row: {
          created_at: string;
          fail_reason: string | null;
          id: string;
          member_id: string;
          position: number | null;
          session_id: string;
          song_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          fail_reason?: string | null;
          id?: string;
          member_id: string;
          position?: number | null;
          session_id: string;
          song_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          fail_reason?: string | null;
          id?: string;
          member_id?: string;
          position?: number | null;
          session_id?: string;
          song_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "queue_items_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "session_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_items_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_items_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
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
      rights_records: {
        Row: {
          basis: string;
          covers: string[];
          created_at: string;
          id: string;
          licensor: string;
          notes: string;
          reference: string;
          territories: string[];
          valid_from: string;
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          basis: string;
          covers?: string[];
          created_at?: string;
          id?: string;
          licensor: string;
          notes?: string;
          reference: string;
          territories?: string[];
          valid_from: string;
          valid_until?: string | null;
        };
        Update: {
          basis?: string;
          covers?: string[];
          created_at?: string;
          id?: string;
          licensor?: string;
          notes?: string;
          reference?: string;
          territories?: string[];
          valid_from?: string;
          valid_until?: string | null;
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
      session_playback: {
        Row: {
          consecutive_failures: number;
          desired_status: string;
          muted: boolean;
          playback_id: string | null;
          player_epoch: number;
          player_last_seen_at: string | null;
          player_lease_id: string | null;
          position_ms: number;
          position_reported_at: string;
          problem_item_id: string | null;
          reported_status: string;
          seek_seq: number;
          seek_to_ms: number;
          session_id: string;
          volume: number;
        };
        ComputedFields: never;
        Insert: {
          consecutive_failures?: number;
          desired_status?: string;
          muted?: boolean;
          playback_id?: string | null;
          player_epoch?: number;
          player_last_seen_at?: string | null;
          player_lease_id?: string | null;
          position_ms?: number;
          position_reported_at?: string;
          problem_item_id?: string | null;
          reported_status?: string;
          seek_seq?: number;
          seek_to_ms?: number;
          session_id: string;
          volume?: number;
        };
        Update: {
          consecutive_failures?: number;
          desired_status?: string;
          muted?: boolean;
          playback_id?: string | null;
          player_epoch?: number;
          player_last_seen_at?: string | null;
          player_lease_id?: string | null;
          position_ms?: number;
          position_reported_at?: string;
          problem_item_id?: string | null;
          reported_status?: string;
          seek_seq?: number;
          seek_to_ms?: number;
          session_id?: string;
          volume?: number;
        };
        Relationships: [
          {
            foreignKeyName: "session_playback_playback_id_fkey";
            columns: ["playback_id"];
            isOneToOne: false;
            referencedRelation: "playbacks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_playback_problem_item_id_fkey";
            columns: ["problem_item_id"];
            isOneToOne: false;
            referencedRelation: "queue_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_playback_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "karaoke_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      songs: {
        Row: {
          artist: string;
          created_at: string;
          genre_id: number | null;
          id: string;
          is_explicit: boolean;
          language: string;
          release_year: number | null;
          search_text: string | null;
          song_number: number;
          status: string;
          title: string;
          title_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artist: string;
          created_at?: string;
          genre_id?: number | null;
          id?: string;
          is_explicit?: boolean;
          language: string;
          release_year?: number | null;
          search_text?: never;
          song_number?: number;
          status?: string;
          title: string;
          title_key?: never;
          updated_at?: string;
        };
        Update: {
          artist?: string;
          created_at?: string;
          genre_id?: number | null;
          id?: string;
          is_explicit?: boolean;
          language?: string;
          release_year?: number | null;
          search_text?: never;
          song_number?: number;
          status?: string;
          title?: string;
          title_key?: never;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "songs_genre_id_fkey";
            columns: ["genre_id"];
            isOneToOne: false;
            referencedRelation: "genres";
            referencedColumns: ["id"];
          },
        ];
      };
      system_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      youtube_searches: {
        Row: {
          key: string;
          searched_at: string;
          video_ids: string[];
        };
        ComputedFields: never;
        Insert: {
          key: string;
          searched_at?: string;
          video_ids: string[];
        };
        Update: {
          key?: string;
          searched_at?: string;
          video_ids?: string[];
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_youtube_song: {
        Args: { p_channel: string; p_title: string; p_video: string };
        Returns: Json;
      };
      admin_add_lyrics: {
        Args: {
          p_actor: string;
          p_document: Json;
          p_format: string;
          p_source: string;
          p_text: string;
        };
        Returns: Json;
      };
      admin_add_source: {
        Args: { p_actor: string; p_data: Json; p_song: string };
        Returns: Json;
      };
      admin_begin_upload: {
        Args: {
          p_actor: string;
          p_extension: string;
          p_kind: string;
          p_mime: string;
          p_source: string;
        };
        Returns: Json;
      };
      admin_commit_import: {
        Args: { p_actor: string; p_import: string; p_publish: boolean };
        Returns: Json;
      };
      admin_end_room: {
        Args: { p_actor: string; p_session: string };
        Returns: Json;
      };
      admin_finish_upload: {
        Args: {
          p_actor: string;
          p_bytes: number;
          p_duration_ms: number;
          p_upload: string;
        };
        Returns: Json;
      };
      admin_get_settings: { Args: { p_actor: string }; Returns: Json };
      admin_get_song: {
        Args: { p_actor: string; p_song: string };
        Returns: Json;
      };
      admin_get_source: {
        Args: { p_actor: string; p_source: string };
        Returns: Json;
      };
      admin_get_upload: {
        Args: { p_actor: string; p_upload: string };
        Returns: Json;
      };
      admin_history: {
        Args: {
          p_actor: string;
          p_after: Json;
          p_from: string;
          p_limit: number;
          p_to: string;
        };
        Returns: Json;
      };
      admin_list_rights: { Args: { p_actor: string }; Returns: Json };
      admin_list_rooms: { Args: { p_actor: string }; Returns: Json };
      admin_list_songs: {
        Args: {
          p_actor: string;
          p_after: Json;
          p_limit: number;
          p_query: string;
          p_status: string;
        };
        Returns: Json;
      };
      admin_me: { Args: { p_actor: string }; Returns: Json };
      admin_report: {
        Args: { p_actor: string; p_from: string; p_to: string };
        Returns: Json;
      };
      admin_save_rights: {
        Args: { p_actor: string; p_data: Json; p_rights: string };
        Returns: Json;
      };
      admin_save_settings: {
        Args: { p_actor: string; p_changes: Json };
        Returns: Json;
      };
      admin_save_song: {
        Args: { p_actor: string; p_data: Json; p_song: string };
        Returns: Json;
      };
      admin_set_song_status: {
        Args: { p_actor: string; p_song: string; p_status: string };
        Returns: Json;
      };
      admin_start_import: {
        Args: { p_actor: string; p_rows: Json };
        Returns: Json;
      };
      admin_take_stale_uploads: { Args: { p_actor: string }; Returns: Json };
      admin_update_lyrics: {
        Args: {
          p_activate: boolean;
          p_actor: string;
          p_offset_ms: number;
          p_track: string;
        };
        Returns: Json;
      };
      admin_update_source: {
        Args: { p_actor: string; p_data: Json; p_source: string };
        Returns: Json;
      };
      admin_usage: {
        Args: { p_actor: string; p_from: string; p_to: string };
        Returns: Json;
      };
      begin_youtube_search: {
        Args: { p_query: string; p_session: string; p_user: string };
        Returns: Json;
      };
      cmd_advance: {
        Args: {
          p_command: string;
          p_expected: string;
          p_lease: string;
          p_played_ms: number;
          p_reason: string;
          p_session: string;
          p_user: string;
        };
        Returns: Json;
      };
      cmd_cancel_item: {
        Args: {
          p_command: string;
          p_item: string;
          p_session: string;
          p_user: string;
        };
        Returns: Json;
      };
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
      cmd_claim_player: {
        Args: {
          p_command: string;
          p_lease: string;
          p_session: string;
          p_takeover: boolean;
          p_user: string;
        };
        Returns: Json;
      };
      cmd_control_playback: {
        Args: {
          p_action: string;
          p_command: string;
          p_playback: string;
          p_session: string;
          p_user: string;
          p_value: number;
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
      cmd_move_item: {
        Args: {
          p_after: string;
          p_command: string;
          p_item: string;
          p_session: string;
          p_user: string;
        };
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
      cmd_reserve_song: {
        Args: {
          p_command: string;
          p_session: string;
          p_song: string;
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
      end_youtube_search_day: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      find_youtube_song: {
        Args: { p_session: string; p_user: string; p_video: string };
        Returns: Json;
      };
      get_catalog_filters: { Args: Record<PropertyKey, never>; Returns: Json };
      get_player_media: {
        Args: {
          p_lease: string;
          p_playback: string;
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
      list_favorites: { Args: { p_user: string }; Returns: Json };
      list_recent_songs: { Args: { p_user: string }; Returns: Json };
      report_playback: {
        Args: {
          p_lease: string;
          p_playback: string;
          p_position_ms: number;
          p_session: string;
          p_status: string;
          p_user: string;
        };
        Returns: Json;
      };
      save_youtube_search: {
        Args: { p_query: string; p_videos: Json };
        Returns: Json;
      };
      search_songs: {
        Args: {
          p_after: Json;
          p_genre: string;
          p_ip: string;
          p_language: string;
          p_limit: number;
          p_query: string;
        };
        Returns: Json;
      };
      set_favorite: {
        Args: { p_saved: boolean; p_song: string; p_user: string };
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
