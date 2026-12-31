export interface HostConfig {
  shortcuts: ShortcutAction[];
  restoreClipboard: boolean;
  clientLog: string | null;
  gameConfig: string | null;
  stashScroll: boolean;
  overlayKey: string;
  logKeys: boolean;
  windowTitle: string;
  language: string;
  readClientLog: boolean;
  libraryAlpha: boolean;
  libraryOutputPath: string | null;
  initialDelay: number;
  hideOverlayOnBlur: boolean;
  startWithWindows: boolean;
}

export interface ShortcutAction {
  shortcut: string;
  keepModKeys?: true;
  action:
    | {
        type: "copy-item";
        focusOverlay?: boolean;
        target: string;
      }
    | {
        type: "ocr-text";
        target: "heist-gems";
      }
    | {
        type: "trigger-event";
        target: string;
      }
    | {
        type: "stash-search";
        text: string;
      }
    | {
        type: "toggle-overlay";
      }
    | {
        type: "paste-in-chat";
        text: string;
        send: boolean;
      }
    | {
        type: "panel-scan";
      }
    | {
        type: "test-only";
      };
}

export type UpdateInfo =
  | {
      state: "initial" | "checking-for-update";
    }
  | {
      state: "update-available";
      version: string;
      noDownloadReason: "not-supported" | null;
    }
  | {
      state: "update-downloading";
      version: string;
      percent: number;
    }
  | {
      state: "update-downloaded";
      version: string;
    }
  | {
      state: "update-not-available" | "error";
      checkedAt: number;
    };

export interface HostState {
  contents: string | null;
  version: string;
  updater: UpdateInfo;
}

export type IpcEvent =
  // events that have meaning only in Overlay mode:
  | IpcOverlayAttached
  | IpcFocusChange
  | IpcVisibility
  | IpcFocusGame
  | IpcOverlayRenderState
  | IpcHideExclusiveWidget
  | IpcTrackArea
  // events used by any type of Client:
  | IpcSaveConfig
  | IpcUpdaterState
  | IpcGameLog
  | IpcClientIsActive
  | IpcLogEntry
  | IpcHostConfig
  | IpcWidgetAction
  | IpcItemText
  | IpcOcrText
  | IpcConfigChanged
  | IpcUserAction
  | IpcWriteToFile
  | IpcReparseLog
  | IpcPanelEvent
  | IpcRitualEvent;

export type IpcEventPayload<
  Name extends IpcEvent["name"],
  T extends IpcEvent = IpcEvent,
> = T extends { name: Name; payload: infer P } ? P : never;

type IpcOverlayAttached = Event<"MAIN->OVERLAY::overlay-attached">;

type IpcFocusChange = Event<
  "MAIN->OVERLAY::focus-change",
  {
    game: boolean;
    overlay: boolean;
    usingHotkey: boolean;
  }
>;

type IpcVisibility = Event<
  "MAIN->OVERLAY::visibility",
  {
    isVisible: boolean;
  }
>;

type IpcFocusGame = Event<"OVERLAY->MAIN::focus-game">;

type IpcOverlayRenderState = Event<
  "OVERLAY->MAIN::render-state",
  {
    shouldShow: boolean;
  }
>;

type IpcHideExclusiveWidget = Event<"MAIN->OVERLAY::hide-exclusive-widget">;

type IpcTrackArea = Event<
  "OVERLAY->MAIN::track-area",
  {
    holdKey: string;
    closeThreshold: number;
    from: { x: number; y: number };
    area: { x: number; y: number; width: number; height: number };
    dpr: number;
  }
>;

type IpcHostConfig = Event<"CLIENT->MAIN::update-host-config", HostConfig>;

type IpcClientIsActive = Event<
  "CLIENT->MAIN::used-recently",
  {
    isOverlay: boolean;
  }
>;

type IpcSaveConfig = Event<
  "CLIENT->MAIN::save-config",
  {
    contents: string;
    isTemporary: boolean;
  }
>;

type IpcConfigChanged = Event<
  "MAIN->CLIENT::config-changed",
  {
    contents: string;
  }
>;

type IpcLogEntry = Event<
  "MAIN->CLIENT::log-entry",
  {
    message: string;
  }
>;

type IpcWidgetAction = Event<
  "MAIN->CLIENT::widget-action",
  {
    target: string;
  }
>;

type IpcItemText = Event<
  "MAIN->CLIENT::item-text",
  {
    target: string;
    clipboard: string;
    item?: unknown;
    /** A reward read from the screen, when it is not one certain item. */
    reward?: unknown;
    /** Part of the overlay to stay clear of, in CSS pixels. */
    beside?: PanelRect;
    position: { x: number; y: number };
    focusOverlay: boolean;
  }
>;

type IpcOcrText = Event<
  "MAIN->CLIENT::ocr-text",
  {
    target: string;
    pressTime: number;
    ocrTime: number;
    paragraphs: string[];
  }
>;

export interface PanelLine {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PanelErrorCode = "timeout" | "missing" | "no-english" | "failed";

/** Reading rewards from the screen. Every scan has an id so late answers can be told apart. */
type IpcPanelEvent =
  | Event<"CLIENT->MAIN::panel-capture", { scanId: number }>
  | Event<
      "CLIENT->MAIN::panel-reread",
      { scanId: number; rect: PanelRect; scale: number }
    >
  | Event<"CLIENT->MAIN::panel-watch", { active: boolean }>
  | Event<"CLIENT->MAIN::panel-market-load">
  | Event<"CLIENT->MAIN::panel-market-save", { contents: string }>
  | Event<
      "MAIN->CLIENT::panel-lines",
      { scanId: number; width: number; height: number; lines: PanelLine[] }
    >
  | Event<
      "MAIN->CLIENT::panel-error",
      { scanId: number; code: PanelErrorCode }
    >
  | Event<"MAIN->CLIENT::panel-dismiss">
  | Event<
      "MAIN->CLIENT::row-lines",
      {
        width: number;
        height: number;
        region: PanelRect;
        lines: PanelLine[];
        /** In pixels of the game window */
        cursor: { x: number; y: number };
        position: { x: number; y: number };
        focusOverlay: boolean;
      }
    >
  | Event<"MAIN->CLIENT::row-error", { code: PanelErrorCode }>
  | Event<"CLIENT->MAIN::focus-overlay">
  | Event<"MAIN->CLIENT::panel-market", { contents: string | null }>;

/** A picture for the reader, 28 pixels to an inventory cell. */
export interface RitualPicture {
  /** In inventory cells */
  w: number;
  h: number;
  /** Pictures of look-alikes are only there to be compared with. */
  watched: boolean;
  /** Items that may be mistaken for each other share a number. */
  family: number;
  /** Base64 */
  rgba: string;
}

export interface RitualFind {
  /** Index of the picture */
  item: number;
  column: number;
  row: number;
  /** False when a look-alike fits nearly as well */
  sure: boolean;
}

/** The window of ritual rewards, in pixels of the game window. */
export interface RitualFavours {
  /** Top left of its grid */
  x: number;
  y: number;
  /** Size of a cell */
  cell: number;
  finds: RitualFind[];
}

type IpcRitualEvent =
  /** No pictures switches the watch off. */
  | Event<
      "CLIENT->MAIN::ritual-watch",
      { listId: number; pictures: RitualPicture[] }
    >
  | Event<
      "MAIN->CLIENT::ritual-seen",
      {
        listId: number;
        width: number;
        height: number;
        /** `null` once the window is closed */
        favours: RitualFavours | null;
      }
    >
  | Event<"MAIN->CLIENT::ritual-stopped", { code: PanelErrorCode }>;

type IpcGameLog = Event<
  "MAIN->CLIENT::game-log",
  {
    lines: string[];
  }
>;

type IpcReparseLog = Event<"CLIENT->MAIN::re-parse-log">;

type IpcUpdaterState = Event<"MAIN->CLIENT::updater-state", UpdateInfo>;

// Hotkeyable actions are defined in `ShortcutAction`.
// Actions below are triggered by user interaction with the UI.
type IpcUserAction = Event<
  "CLIENT->MAIN::user-action",
  | {
      action:
        | "check-for-update"
        | "download-update"
        | "update-and-restart"
        | "quit";
    }
  | {
      action: "stash-search";
      text: string;
    }
>;

type IpcWriteToFile = Event<
  "CLIENT->MAIN::write-data",
  | {
      action: "log-item";
      text: string;
    }
  | {
      action: "session";
      start: boolean;
      name?: string;
      header?: string;
    }
  | {
      action: "client-log-event";
      data: ClientLogEvent;
      close: boolean;
    }
>;

export type ClientLogEvent =
  | GeneralLogEvent
  | LoadZoneEvent
  | LevelUpEvent
  | GameVersionEvent
  | AltTabEvent
  | NpcEvent
  | PlayerDeathEvent
  | PassiveTreeEvent
  | PermanentBonusEvent
  | SkillPointEvent
  | MapNavEvent
  | AfkEvent;

type BaseLogEvent = {
  ts: number;
  ms: number;
};

export type GeneralLogEvent = BaseLogEvent & {
  type: "log" | "game-start" | "login";
};

export type LoadZoneEvent = BaseLogEvent & {
  type: "load-zone";
  zone: string;
  areaLevel: number;
  seed: number;
};

export type LevelUpEvent = BaseLogEvent & {
  type: "level-up";
  charName: string;
  charClass: string;
  level: number;
};

export type GameVersionEvent = BaseLogEvent & {
  type: "game-version";
  version: string;
};

export type AltTabEvent = BaseLogEvent & {
  type: "alt-tab";
  gameFocused: boolean;
};

export type NpcEvent = BaseLogEvent & {
  type: "npc";
  npcName: string;
  message: string;
};

export type PlayerDeathEvent = BaseLogEvent & {
  type: "player-death";
  charName: string;
};

export type PassiveTreeEvent = BaseLogEvent & {
  type: "passive-tree";
  allocate: boolean;
  nodeId: string;
  nodeName: string;
};

export type PermanentBonusEvent = BaseLogEvent & {
  type: "permanent-bonus";
  permanentBonus: string;
  charName: string;
};

export type SkillPointEvent = BaseLogEvent & {
  type: "skill-point";
  points: number;
  pointType:
    | "passive"
    | "weapon-set"
    | "atlas"
    // all atlas sub trees
    | "map-boss"
    | "arbiter-boss"
    | "abyss"
    | "ritual"
    | "delirium"
    | "expedition"
    | "breach";
};

export type MapNavEvent = BaseLogEvent & {
  type: "map-nav";
  mapName: string;
};

export type AfkEvent = BaseLogEvent & {
  type: "afk";
  isAfk: boolean;
};

interface Event<TName extends string, TPayload = undefined> {
  name: TName;
  payload: TPayload;
}
