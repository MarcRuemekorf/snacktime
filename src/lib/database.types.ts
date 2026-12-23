export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json }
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
      diary_entries: {
        Row: {
          base_unit: string
          carbs: number
          created_at: string
          day: string
          fat: number
          food_id: string | null
          food_name: string
          grams: number
          id: string
          kcal: number
          meal: Database['public']['Enums']['meal_type']
          protein: number
          unit_count: number | null
          unit_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_unit?: string
          carbs: number
          created_at?: string
          day: string
          fat: number
          food_id?: string | null
          food_name: string
          grams: number
          id?: string
          kcal: number
          meal: Database['public']['Enums']['meal_type']
          protein: number
          unit_count?: number | null
          unit_name?: string | null
          user_id?: string
        }
        Update: {
          base_unit?: string
          carbs?: number
          created_at?: string
          day?: string
          fat?: number
          food_id?: string | null
          food_name?: string
          grams?: number
          id?: string
          kcal?: number
          meal?: Database['public']['Enums']['meal_type']
          protein?: number
          unit_count?: number | null
          unit_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'diary_entries_food_id_fkey'
            columns: ['food_id']
            isOneToOne: false
            referencedRelation: 'foods'
            referencedColumns: ['id']
          },
        ]
      }
      foods: {
        Row: {
          barcode: string | null
          base_unit: string
          brand: string | null
          carbs_100g: number
          created_at: string
          created_by: string
          fat_100g: number
          id: string
          kcal_100g: number
          name: string
          protein_100g: number
          serving_g: number | null
          units: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          base_unit?: string
          brand?: string | null
          carbs_100g: number
          created_at?: string
          created_by?: string
          fat_100g: number
          id?: string
          kcal_100g: number
          name: string
          protein_100g: number
          serving_g?: number | null
          units?: NonNullable<Json>
        }
        Update: {
          barcode?: string | null
          base_unit?: string
          brand?: string | null
          carbs_100g?: number
          created_at?: string
          created_by?: string
          fat_100g?: number
          id?: string
          kcal_100g?: number
          name?: string
          protein_100g?: number
          serving_g?: number | null
          units?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          calc_at: string | null
          calc_birth_year: number | null
          calc_daily_life: string | null
          calc_goal: string | null
          calc_height_cm: number | null
          calc_pace: string | null
          calc_sex: string | null
          calc_target_kg: number | null
          calc_weight_kg: number | null
          calc_workouts: string | null
          display_name: string | null
          id: string
          target_carbs: number
          target_fat: number
          target_kcal: number
          target_protein: number
        }
        ComputedFields: never
        Insert: {
          calc_at?: string | null
          calc_birth_year?: number | null
          calc_daily_life?: string | null
          calc_goal?: string | null
          calc_height_cm?: number | null
          calc_pace?: string | null
          calc_sex?: string | null
          calc_target_kg?: number | null
          calc_weight_kg?: number | null
          calc_workouts?: string | null
          display_name?: string | null
          id: string
          target_carbs?: number
          target_fat?: number
          target_kcal?: number
          target_protein?: number
        }
        Update: {
          calc_at?: string | null
          calc_birth_year?: number | null
          calc_daily_life?: string | null
          calc_goal?: string | null
          calc_height_cm?: number | null
          calc_pace?: string | null
          calc_sex?: string | null
          calc_target_kg?: number | null
          calc_weight_kg?: number | null
          calc_workouts?: string | null
          display_name?: string | null
          id?: string
          target_carbs?: number
          target_fat?: number
          target_kcal?: number
          target_protein?: number
        }
        Relationships: []
      }
      saved_meal_items: {
        Row: {
          food_id: string
          grams: number
          id: string
          saved_meal_id: string
        }
        ComputedFields: never
        Insert: {
          food_id: string
          grams: number
          id?: string
          saved_meal_id: string
        }
        Update: {
          food_id?: string
          grams?: number
          id?: string
          saved_meal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'saved_meal_items_food_id_fkey'
            columns: ['food_id']
            isOneToOne: false
            referencedRelation: 'foods'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'saved_meal_items_saved_meal_id_fkey'
            columns: ['saved_meal_id']
            isOneToOne: false
            referencedRelation: 'saved_meals'
            referencedColumns: ['id']
          },
        ]
      }
      saved_meals: {
        Row: {
          created_at: string
          id: string
          last_logged_at: string | null
          meal: Database['public']['Enums']['meal_type'] | null
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_logged_at?: string | null
          meal?: Database['public']['Enums']['meal_type'] | null
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_logged_at?: string | null
          meal?: Database['public']['Enums']['meal_type'] | null
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      weights: {
        Row: {
          created_at: string
          day: string
          id: string
          kg: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          kg: number
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          kg?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      logging_streak: {
        Args: { p_today: string }
        Returns: {
          best_days: number
          current_days: number
        }[]
      }
    }
    Enums: {
      meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      meal_type: ['breakfast', 'lunch', 'dinner', 'snack'],
    },
  },
} as const
