import type { Snowflake } from 'discord-api-types/v10';
import type { DefaultMessageNotificationLevel, ExplicitContentFilterLevel, VerificationLevel } from './index';
/** Aligné sur `ChannelTypes` (clé API Discord). */
export type BackupChannelTypeName =
  | 'GUILD_TEXT'
  | 'GUILD_VOICE'
  | 'GUILD_CATEGORY'
  | 'GUILD_NEWS'
  | 'GUILD_STAGE_VOICE'
  | 'GUILD_FORUM'
  | 'GUILD_MEDIA';

export interface BackupChannelPermissionData {
  roleName: string;
  /** Bitfield décimal ou noms de permissions (formats legend / Everyone). */
  allow: string | string[];
  deny: string | string[];
}

export interface BackupBaseChannelData {
  oldId?: string;
  type: BackupChannelTypeName | number | string;
  name: string;
  parent?: string | null;
  position?: number;
  permissions: BackupChannelPermissionData[];
  rulesChannel?: boolean;
  publicUpdatesChannel?: boolean;
  safetyAlertsChannel?: boolean;
}

export interface BackupTextChannelData extends BackupBaseChannelData {
  nsfw?: boolean;
  topic?: string | null;
  rateLimitPerUser?: number;
  isNews?: boolean;
  messages?: BackupMessageData[];
  threads?: BackupThreadChannelData[];
}

export interface BackupVoiceChannelData extends BackupBaseChannelData {
  bitrate?: number;
  userLimit?: number;
}

export type BackupLeafChannelData = BackupTextChannelData | BackupVoiceChannelData;

export interface BackupCategoryData {
  name: string;
  position?: number;
  permissions: BackupChannelPermissionData[];
  children: BackupLeafChannelData[];
}

export interface BackupChannelsData {
  categories: BackupCategoryData[];
  others: BackupLeafChannelData[];
}

export interface BackupCommunityData {
  enabled: boolean;
  systemChannelFlags?: number | null;
  systemChannelId?: Snowflake | null;
  rulesChannelId?: Snowflake | null;
  publicUpdatesChannelId?: Snowflake | null;
  safetyAlertsChannelId?: Snowflake | null;
}

export interface BackupAfkData {
  name: string;
  timeout: number;
}

export interface BackupWidgetData {
  enabled: boolean;
  channel?: string | null;
}

export interface BackupRoleData {
  oldId?: string;
  name: string;
  color?: string;
  colors?: {
    primaryColor?: number;
    secondaryColor?: number | null;
    tertiaryColor?: number | null;
    style?: 'solid' | 'gradient' | 'holographic';
  };
  icon?: string | null;
  hoist: boolean;
  permissions: string;
  mentionable: boolean;
  position: number;
  isEveryone?: boolean;
  channelPermissions?: Record<string, { allow?: string; deny?: string }>;
}

export interface BackupBanData {
  id: Snowflake;
  reason: string | null;
}

export interface BackupEmojiData {
  name: string;
  url?: string;
  base64?: string;
}

export interface BackupMemberData {
  userId: Snowflake;
  username: string;
  discriminator: string;
  avatarUrl: string | null;
  joinedTimestamp: number | null;
  roles: Snowflake[];
  bot: boolean;
}

export interface BackupMessageData {
  oldId?: Snowflake;
  userId?: Snowflake;
  username: string;
  avatar?: string;
  content?: string;
  embeds?: unknown[];
  components?: unknown[];
  files?: Record<string, unknown>;
  pinned?: boolean;
  sentAt: string;
}

export interface BackupThreadChannelData {
  id?: Snowflake;
  type: BackupChannelTypeName | number | string;
  name: string;
  archived: boolean;
  autoArchiveDuration: number;
  locked: boolean;
  rateLimitPerUser: number;
  messages: BackupMessageData[];
}

/** Schéma JSON produit par `BackupManager` / `client.backups.cache.create`. */
export interface BackupData {
  name: string;
  id: Snowflake | string;
  guildID: Snowflake;
  createdTimestamp: number;
  verificationLevel?: VerificationLevel | number | string;
  explicitContentFilter?: ExplicitContentFilterLevel | number | string;
  defaultMessageNotifications?: DefaultMessageNotificationLevel | number | string;
  afk?: BackupAfkData | null;
  widget?: BackupWidgetData;
  community?: BackupCommunityData;
  iconURL?: string;
  iconBase64?: string;
  splashURL?: string;
  splashBase64?: string;
  bannerURL?: string;
  bannerBase64?: string;
  channels: BackupChannelsData;
  roles: BackupRoleData[];
  bans?: BackupBanData[];
  emojis?: BackupEmojiData[];
  members?: BackupMemberData[];
  /** Interne : Communauté restaurée via catégorie temporaire. */
  _communityRestoredViaHold?: boolean;
}

export interface BackupInfo {
  id: string;
  size: number;
  data: BackupData;
}

export interface BackupCreateOptions {
  /** Overrides `client.options.backups.channels` when fetching channels/emojis. */
  channels?: number;
  /** Overrides `client.options.backups.interval` when fetching channels/emojis (ms between batches). */
  interval?: number;
  backupId?: string;
  backupID?: string;
  maxMessagesPerChannel?: number;
  jsonSave?: boolean;
  jsonBeautify?: boolean;
  doNotBackup?: Array<'bans' | 'emojis' | 'members' | string>;
  backupMembers?: boolean;
  saveImages?: '' | 'base64' | string;
}

export interface BackupLoadOptions {
  clearGuildBeforeRestore?: boolean;
  maxMessagesPerChannel?: number;
  allowedMentions?: unknown;
  doNotBackup?: string[];
  /** Overrides `client.options.backups.channels` for this load only. */
  channels?: number;
  /** Overrides `client.options.backups.interval` for this load only (ms between channel batches). */
  interval?: number;
  /** @deprecated Use `channels` */
  channelBatchSize?: number;
  /** @deprecated Use `interval` */
  channelBatchDelay?: number;
}
