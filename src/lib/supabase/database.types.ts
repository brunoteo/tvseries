export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      episodes: {
        Row: {
          air_date: string | null
          episode_number: number
          id: string
          name: string | null
          overview: string | null
          runtime: number | null
          season_number: number
          show_id: string
          still_path: string | null
          tmdb_episode_id: number
          user_id: string
          vote_average: number | null
          vote_count: number | null
        }
        Insert: {
          air_date?: string | null
          episode_number: number
          id?: string
          name?: string | null
          overview?: string | null
          runtime?: number | null
          season_number: number
          show_id: string
          still_path?: string | null
          tmdb_episode_id: number
          user_id?: string
          vote_average?: number | null
          vote_count?: number | null
        }
        Update: {
          air_date?: string | null
          episode_number?: number
          id?: string
          name?: string | null
          overview?: string | null
          runtime?: number | null
          season_number?: number
          show_id?: string
          still_path?: string | null
          tmdb_episode_id?: number
          user_id?: string
          vote_average?: number | null
          vote_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "episodes_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "show_progress"
            referencedColumns: ["show_id"]
          },
          {
            foreignKeyName: "episodes_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "shows"
            referencedColumns: ["id"]
          },
        ]
      }
      shows: {
        Row: {
          added_at: string
          backdrop_path: string | null
          first_air_date: string | null
          genres: string[]
          id: string
          is_favourite: boolean
          last_refreshed_at: string
          name: string
          overview: string | null
          poster_path: string | null
          status: string | null
          tmdb_id: number
          user_id: string
          vote_average: number | null
          vote_count: number | null
          watch_status: Database["public"]["Enums"]["watch_status"]
        }
        Insert: {
          added_at?: string
          backdrop_path?: string | null
          first_air_date?: string | null
          genres?: string[]
          id?: string
          is_favourite?: boolean
          last_refreshed_at?: string
          name: string
          overview?: string | null
          poster_path?: string | null
          status?: string | null
          tmdb_id: number
          user_id?: string
          vote_average?: number | null
          vote_count?: number | null
          watch_status?: Database["public"]["Enums"]["watch_status"]
        }
        Update: {
          added_at?: string
          backdrop_path?: string | null
          first_air_date?: string | null
          genres?: string[]
          id?: string
          is_favourite?: boolean
          last_refreshed_at?: string
          name?: string
          overview?: string | null
          poster_path?: string | null
          status?: string | null
          tmdb_id?: number
          user_id?: string
          vote_average?: number | null
          vote_count?: number | null
          watch_status?: Database["public"]["Enums"]["watch_status"]
        }
        Relationships: []
      }
      watched_episodes: {
        Row: {
          episode_id: string
          user_id: string
          watched_at: string
        }
        Insert: {
          episode_id: string
          user_id?: string
          watched_at?: string
        }
        Update: {
          episode_id?: string
          user_id?: string
          watched_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "watched_episodes_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      show_progress: {
        Row: {
          show_id: string | null
          total_episodes: number | null
          user_id: string | null
          watched_episodes: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_show_with_episodes: {
        Args: {
          p_backdrop_path: string
          p_episodes: Json
          p_first_air_date: string
          p_genres: string[]
          p_name: string
          p_overview: string
          p_poster_path: string
          p_status: string
          p_tmdb_id: number
          p_vote_average: number
          p_vote_count: number
        }
        Returns: string
      }
      continue_watching: { Args: { p_today?: string }; Returns: Json }
      get_library_stats: { Args: { p_time_zone?: string }; Returns: Json }
      next_unseen_episode: {
        Args: { p_limit?: number; p_show_id: string; p_today?: string }
        Returns: {
          air_date: string | null
          episode_number: number
          id: string
          name: string | null
          overview: string | null
          runtime: number | null
          season_number: number
          show_id: string
          still_path: string | null
          tmdb_episode_id: number
          user_id: string
          vote_average: number | null
          vote_count: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "episodes"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      refresh_show_with_episodes: {
        Args: {
          p_backdrop_path: string
          p_episodes: Json
          p_first_air_date: string
          p_genres: string[]
          p_name: string
          p_overview: string
          p_poster_path: string
          p_show_id: string
          p_status: string
          p_vote_average: number
          p_vote_count: number
        }
        Returns: string
      }
    }
    Enums: {
      watch_status: "watching" | "plan_to_watch" | "completed" | "dropped"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      watch_status: ["watching", "plan_to_watch", "completed", "dropped"],
    },
  },
} as const

