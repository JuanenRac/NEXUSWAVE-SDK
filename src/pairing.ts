// NEXUSWAVE-SDK - pairing a phone by QR and discovery on the local network: the types of NEXUSWAVE-SERVER. Both are off from
// the factory.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export interface PairingSwitches {
  pairing?: boolean;
  discovery?: boolean;
}

export interface PairingSettings {
  pairing: boolean;
  discovery: boolean;
  /** True: the switches survive a restart. */
  kept: boolean;
  /** SHA-256 of the certificate of the HTTPS port; null when the server does not have it. */
  cert_fingerprint: string | null;
  discovery_port: number;
  public_port: number;
}

export interface PairingCode {
  code: string;
  expiresAtMs: number;
  origin: string;
  certFingerprint: string | null;
}

export interface PairingFacts {
  origin: string;
  certFingerprint: string | null;
}
