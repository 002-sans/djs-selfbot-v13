import type { Snowflake } from 'discord-api-types/v10';

export type QuestTaskType =
  | 'WATCH_VIDEO'
  | 'WATCH_VIDEO_ON_MOBILE'
  | 'PLAY_ON_DESKTOP'
  | 'PLAY_ON_XBOX'
  | 'PLAY_ON_PLAYSTATION'
  | 'STREAM_ON_DESKTOP'
  | 'PLAY_ACTIVITY'
  | 'ACHIEVEMENT_IN_ACTIVITY';

export type QuestDetectableType = 'VIDEO' | 'GAME' | 'STREAM' | 'ACTIVITY' | 'UNKNOWN';

export interface QuestTaskTarget {
  target: number;
  type?: QuestTaskType;
  event_name?: string;
}

export interface QuestTaskConfig {
  tasks?: Partial<Record<QuestTaskType, QuestTaskTarget>>;
}

export interface QuestTaskProgress {
  value: number;
  event_name?: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface QuestUserStatus {
  enrolled_at?: string | null;
  completed_at?: string | null;
  claimed_at?: string | null;
  progress?: Partial<Record<QuestTaskType, QuestTaskProgress>>;
}

export interface QuestConfig {
  expires_at?: string | null;
  messages?: {
    quest_name?: string;
    quest_description?: string;
    completion_summary?: string;
  };
  application?: {
    id: Snowflake;
    name: string;
    icon?: string | null;
  };
  task_config?: QuestTaskConfig;
  task_config_v2?: QuestTaskConfig;
  rewards_config?: {
    platforms?: string[];
    assignment_method?: number;
    reward?: {
      type?: number;
      orb_quantity?: number;
    };
  };
}

export interface QuestRawData {
  id: Snowflake;
  config: QuestConfig;
  user_status?: QuestUserStatus | null;
  traffic_metadata_raw?: string | null;
  traffic_metadata_sealed?: string | null;
}

export interface QuestData {
  quests?: QuestRawData[];
}

export interface QuestEnrollOptions {
  location?: number;
  isTargeted?: boolean;
  isAndroid?: boolean;
}

export interface QuestHeartbeatOptions {
  applicationId?: string;
  streamKey?: string;
  terminal?: boolean;
}

export interface QuestVideoProgressOptions {
  isAndroid?: boolean;
}

export interface QuestAutoCompleteOptions {
  redeem?: boolean;
  fetchExcludedQuests?: boolean;
}

export interface OrbsData {
  balance?: number;
}

export interface ApplicationData {
  id: Snowflake;
  name: string;
  icon: string;
  description: string;
  executables: {
    os: string;
    name: string;
    is_launcher: boolean;
  }[];
}
