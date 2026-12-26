// NEXUSWAVE-SDK - the e-mail and Telegram channels of the server: its types. Both are off from the factory. They were not
// tried against a real mail server or Telegram.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export type MailSecurity = "tls" | "starttls" | "none";
export type NoticeChannel = "email" | "telegram";
export type NoticeResult = "off" | "sent" | "unreachable" | "tls" | "auth" | "refused" | "timeout";

export interface EmailChannel {
  enabled: boolean;
  host: string;
  port: number;
  security: MailSecurity;
  user: string;
  from: string;
  to: string[];
  /** The password itself is never answered. */
  password_set: boolean;
}

export interface TelegramChannel {
  enabled: boolean;
  chats: string[];
  /** The bot token itself is never answered. */
  token_set: boolean;
}

export interface NoticeChannels {
  /** False without a data folder: a restart forgets the settings. */
  kept: boolean;
  email: EmailChannel;
  telegram: TelegramChannel;
}

/** What to change; `password` and `token` are only written, and "" removes them. */
export interface NoticeChange {
  email?: Partial<Omit<EmailChannel, "password_set">> & { password?: string };
  telegram?: Partial<Omit<TelegramChannel, "token_set">> & { token?: string };
}

export interface NoticeReport {
  subject: string;
  text: string;
  /** `data` is the file in Base64; the name ends in .pdf, .csv or .json. */
  files?: { name: string; data: string }[];
}

export type NoticeDelivery = Record<NoticeChannel, NoticeResult>;
