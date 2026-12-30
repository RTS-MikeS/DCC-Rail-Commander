// ==== DCC-Rail-Commander TrackManager ====
// This TrackManager block is managed by DCC-Rail-Commander.
// Do not edit inside this block manually.
AUTOSTART
SET_TRACK(A,MAIN)
SET_TRACK(B,MAIN_AUTO)
SET_TRACK(C,MAIN)
SET_TRACK(D,MAIN)
POWERON
DONE
// ==== DCC-Rail-Commander TrackManager ====

// ==== DCC-Rail-Commander Turnout Defaults ====
// This turnout-defaults block is managed by DCC-Rail-Commander.
// Do not edit inside this block manually.
AUTOSTART
  THROW(WY_1)
  THROW(Reverse_Loop_Entry)
  THROW(Reverse_Loop_Entry_Instant)
  THROW(WY_1_Instant)
DONE
// ==== DCC-Rail-Commander Turnout Defaults ====

// ==== DCC-Rail-Commander Signal Defaults ====
// This signal-defaults block is managed by DCC-Rail-Commander.
// Do not edit inside this block manually. Set initial aspects in the Signals editor.
AUTOSTART
  GREEN(station_crossover)
  GREEN(rear_yard_crossover_status)
DONE
// ==== DCC-Rail-Commander Signal Defaults ====