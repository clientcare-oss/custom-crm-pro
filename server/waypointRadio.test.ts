import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { createClient } from "@libsql/client";
import { queryCloudflareD1 } from "./_core/d1Client";
import { saveRadioAudioToD1, deleteRadioAudioFromD1, RADIO_AUDIO_CHUNK_BYTES } from "./radioUpload";
import {
  WAYPOINT_RADIO_STATIONS,
  WAYPOINT_AMBIENT_CATEGORIES,
  WAYPOINT_AMBIENT_PRESETS,
  ALL_WAYPOINT_RADIO_FOLDERS,
  DEFAULT_WAYPOINT_RADIO_SETTINGS,
  isOfficialRadioStationId,
  isValidRadioFolder,
  resolveFolderForTrack,
} from "../shared/waypointRadio";

describe("Waypoint Radio official station & audio library configuration", () => {
  it("defines the exact five official radio stations and FM frequencies in order", () => {
    expect(WAYPOINT_RADIO_STATIONS).toHaveLength(5);
    expect(WAYPOINT_RADIO_STATIONS.map((s) => `${s.name} — ${s.frequency}`)).toEqual([
      "The Lobby — 88.1 FM",
      "Smooth 92 — 92.5 FM",
      "Flow FM — 96.3 FM",
      "Midnight Lounge — 101.7 FM",
      "Easy Street — 106.5 FM",
    ]);
  });

  it("removes all retired incorrect station labels from active definitions", () => {
    const retired = ["Deep Focus", "Coffeehouse", "Midnight Jazz", "The Observatory", "Momentum"];
    for (const label of retired) {
      expect(WAYPOINT_RADIO_STATIONS.some((s) => s.name === label || s.dialLabel === label)).toBe(false);
      expect(ALL_WAYPOINT_RADIO_FOLDERS.some((f) => f.includes(label))).toBe(false);
    }
    expect(isOfficialRadioStationId("deep-focus")).toBe(false);
    expect(isOfficialRadioStationId("the-observatory")).toBe(false);
    expect(isOfficialRadioStationId("the-lobby")).toBe(true);
    expect(isOfficialRadioStationId("easy-street")).toBe(true);
  });

  it("includes all 18 official organized audio folders and verifies physical directories exist", () => {
    expect(ALL_WAYPOINT_RADIO_FOLDERS).toEqual([
      "Waypoint Radio/01 - The Lobby/Music",
      "Waypoint Radio/01 - The Lobby/Announcements",
      "Waypoint Radio/02 - Smooth 92/Music",
      "Waypoint Radio/02 - Smooth 92/Announcements",
      "Waypoint Radio/03 - Flow FM/Music",
      "Waypoint Radio/03 - Flow FM/Announcements",
      "Waypoint Radio/04 - Midnight Lounge/Music",
      "Waypoint Radio/04 - Midnight Lounge/Announcements",
      "Waypoint Radio/05 - Easy Street/Music",
      "Waypoint Radio/05 - Easy Street/Announcements",
      "Waypoint Radio/Commercials",
      "Waypoint Radio/General Announcements",
      "Waypoint Radio/Ambient Sounds/Fan",
      "Waypoint Radio/Ambient Sounds/Rain Shower",
      "Waypoint Radio/Ambient Sounds/Ocean",
      "Waypoint Radio/Ambient Sounds/Train",
      "Waypoint Radio/Ambient Sounds/Coffee Shop",
      "Waypoint Radio/Ambient Sounds/Thunder",
    ]);

    for (const relFolder of ALL_WAYPOINT_RADIO_FOLDERS) {
      expect(isValidRadioFolder(relFolder)).toBe(true);
      const absPath = path.resolve(process.cwd(), relFolder);
      expect(fs.existsSync(absPath)).toBe(true);
    }
  });

  it("resolves official station music, announcements, shared folders, and all 6 ambient sounds", () => {
    expect(resolveFolderForTrack({ kind: "music", stationId: "the-lobby" })).toBe(
      "Waypoint Radio/01 - The Lobby/Music"
    );
    expect(resolveFolderForTrack({ kind: "announcement", stationId: "midnight-lounge" })).toBe(
      "Waypoint Radio/04 - Midnight Lounge/Announcements"
    );
    expect(resolveFolderForTrack({ kind: "commercial" })).toBe("Waypoint Radio/Commercials");
    expect(resolveFolderForTrack({ kind: "general_announcement" })).toBe(
      "Waypoint Radio/General Announcements"
    );
    expect(resolveFolderForTrack({ kind: "ambience", ambientCategory: "coffee-shop" })).toBe(
      "Waypoint Radio/Ambient Sounds/Coffee Shop"
    );
    expect(resolveFolderForTrack({ kind: "ambience", ambientCategory: "thunder" })).toBe(
      "Waypoint Radio/Ambient Sounds/Thunder"
    );
    expect(resolveFolderForTrack({ kind: "music", stationId: "deep-focus" })).toBeNull();
  });

  it("configures 3s music fade-in, 5s music fade-out, repeat ON by default, ambiance volume boost, and all 6 ambient sounds", () => {
    expect(DEFAULT_WAYPOINT_RADIO_SETTINGS.fadeInSec).toBe(3);
    expect(DEFAULT_WAYPOINT_RADIO_SETTINGS.fadeOutSec).toBe(5);
    expect(DEFAULT_WAYPOINT_RADIO_SETTINGS.defaultRepeat).toBe(true);
    expect(DEFAULT_WAYPOINT_RADIO_SETTINGS.ambianceVolume).toBeGreaterThanOrEqual(1);
    expect(DEFAULT_WAYPOINT_RADIO_SETTINGS.ambianceVolume).toBeLessThanOrEqual(2.5);
    expect(WAYPOINT_AMBIENT_CATEGORIES.map((c) => c.name)).toEqual([
      "Fan",
      "Rain",
      "Ocean",
      "Train (No Horn)",
      "Coffee Shop",
      "Thunder",
    ]);
    for (const cat of WAYPOINT_AMBIENT_CATEGORIES) {
      expect(WAYPOINT_AMBIENT_PRESETS[cat.id]).toHaveLength(5);
      expect(
        WAYPOINT_AMBIENT_PRESETS[cat.id].some(
          (p) => p.id === DEFAULT_WAYPOINT_RADIO_SETTINGS.ambientPresetByCategory[cat.id]
        )
      ).toBe(true);
    }
  });

  it("persists and streams chunked Waypoint Radio audio & metadata through Cloudflare Worker env.DB", async () => {
    const memClient = createClient({ url: ":memory:" });
    (globalThis as any).__CF_ENV_DB__ = {
      prepare(sqlStr: string) {
        let boundArgs: any[] = [];
        return {
          bind(...params: any[]) {
            boundArgs = params;
            return this;
          },
          async all() {
            const res = await memClient.execute({ sql: sqlStr, args: boundArgs });
            return { results: [...res.rows] };
          },
          async run() {
            const res = await memClient.execute({ sql: sqlStr, args: boundArgs });
            return {
              meta: {
                last_row_id: Number(res.lastInsertRowid || 0),
                changes: res.rowsAffected,
              },
            };
          },
        };
      },
    };

    try {
      const sampleKey = "Waypoint Radio/03 - Flow FM/Announcements/test_announcement.mp3";
      // Create a payload spanning 2 chunks so multi-chunk reassembly is verified
      const payload = Buffer.alloc(RADIO_AUDIO_CHUNK_BYTES + 1024, 0x42);
      await saveRadioAudioToD1(sampleKey, payload, "audio/mpeg");

      const chunkRows = await queryCloudflareD1(
        "SELECT chunk_index, total_chunks, mime_type, total_bytes, data_b64 FROM radio_audio_chunks WHERE file_key = ? ORDER BY chunk_index ASC",
        [sampleKey]
      );
      expect(chunkRows).toHaveLength(2);
      expect(Number(chunkRows[0].total_chunks)).toBe(2);
      expect(String(chunkRows[0].mime_type)).toBe("audio/mpeg");
      const reassembled = Buffer.concat(
        chunkRows.map((r: any) => Buffer.from(String(r.data_b64), "base64"))
      );
      expect(reassembled.equals(payload)).toBe(true);

      await deleteRadioAudioFromD1(sampleKey);
      const afterDelete = await queryCloudflareD1(
        "SELECT chunk_index FROM radio_audio_chunks WHERE file_key = ?",
        [sampleKey]
      );
      expect(afterDelete).toHaveLength(0);
    } finally {
      delete (globalThis as any).__CF_ENV_DB__;
      memClient.close();
    }
  });
});
